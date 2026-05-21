import { requireUser } from "@/lib/auth";
import { streamObject, generateText } from "ai";
import { getAgentModel } from "@/features/agent/lib/model";
import { getAgentSystemPrompt, buildAgentPrompt } from "@/features/agent/prompts";
import { agentAdviceSchema } from "@/features/agent/schemas";
import { buildPlanAgentContext } from "@/features/agent/lib/context-builder";

import { db } from "@/db";
import { agentConversations, agentMessages } from "@/db/schema";
import { generateId } from "@/lib/utils";
import { eq } from "drizzle-orm";

export async function POST(req: Request) {
  const user = await requireUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const body = await req.json();
    const { planId, locale, mode, preference, messages = [], conversationId } = body;

    if (!planId || !conversationId) {
      return new Response("Missing planId or conversationId", { status: 400 });
    }

    const context = await buildPlanAgentContext(planId, user.id, mode);
    if (!context) {
      return new Response("Plan not found or unauthorized", { status: 404 });
    }

    const baseUserPrompt = buildAgentPrompt(context, { mode, preference });
    
    // Construct the full history
    const allMessages = [
      { role: "user", content: baseUserPrompt },
      ...messages
    ];

    // Save to DB before streaming
    const existingConv = await db.select({ id: agentConversations.id }).from(agentConversations).where(eq(agentConversations.id, conversationId)).limit(1);
    
    let generatedTitle = mode === "plan" ? "今日规划" : mode === "breakdown" ? "任务拆解" : mode === "procrastination" ? "克服拖延" : "复盘调整";
    
    if (existingConv.length === 0) {
      await db.insert(agentConversations).values({
        id: conversationId,
        userId: user.id,
        planId: planId,
        title: generatedTitle,
        mode: mode,
      });

      let contentToSave = allMessages[allMessages.length - 1].content;
      if (messages.length === 0) {
        const modeLabels: Record<string, string> = {
          plan: "帮我做一下今日规划吧",
          breakdown: "帮我拆解一下复杂任务",
          procrastination: "我现在有点拖延，有什么建议吗？",
          review: "帮我复盘一下最近的数据"
        };
        const defaultTitle = modeLabels[mode] || "想听听你的建议";
        contentToSave = preference ? `【${defaultTitle}】${preference}` : defaultTitle;
      }

      await db.insert(agentMessages).values({
        id: generateId(),
        conversationId: conversationId,
        role: "user",
        content: contentToSave,
      });
    } else {
      await db.insert(agentMessages).values({
        id: generateId(),
        conversationId: conversationId,
        role: "user",
        content: allMessages[allMessages.length - 1].content,
      });
    }

    const result = await streamObject({
      model: getAgentModel(),
      system: getAgentSystemPrompt(locale),
      messages: allMessages as any,
      schema: agentAdviceSchema,
      onFinish: async (event) => {
        try {
          if (existingConv.length === 0) {
            if (preference || (messages && messages.length > 0)) {
               const intentText = preference || messages[messages.length - 1]?.content || generatedTitle;
               try {
                 const titleRes = await generateText({
                   model: getAgentModel(),
                   system: "你是专门起标题的AI。根据用户的意图，生成一个极简标题（最长8个中文字符），只输出纯文本标题，不要加标点、引号或其它多余内容。",
                   prompt: `用户的核心意图是: "${intentText}"。请给这个对话起个短标题。`
                 });
                 if (titleRes.text) {
                   await db.update(agentConversations).set({ title: titleRes.text.trim() }).where(eq(agentConversations.id, conversationId));
                 }
               } catch (e) {
                 console.error("Failed to generate conversation title", e);
               }
            }
          }

          if (event.object) {
            await db.insert(agentMessages).values({
              id: generateId(),
              conversationId: conversationId,
              role: "assistant",
              content: JSON.stringify(event.object),
            });
          }
          
          await db.update(agentConversations)
            .set({ updatedAt: new Date() })
            .where(eq(agentConversations.id, conversationId));
            
        } catch (dbErr) {
          console.error("Failed to save agent conversation:", dbErr);
        }
      }
    });

    return result.toTextStreamResponse();
  } catch (error) {
    console.error("Agent API error:", error);
    return new Response(String(error), { status: 500 });
  }
}
