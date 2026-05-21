import { requireUser } from "@/lib/auth";
import { generateText } from "ai";
import { getAgentModel } from "@/features/agent/lib/model";
import { getAgentSystemPrompt, buildAgentPrompt } from "@/features/agent/prompts";
import { AGENT_MAX_ACTIONS, agentAdviceSchema, type AgentAdvice } from "@/features/agent/schemas";
import { buildPlanAgentContext } from "@/features/agent/lib/context-builder";

import { db } from "@/db";
import { agentConversations, agentMessages } from "@/db/schema";
import { generateId } from "@/lib/utils";
import { eq } from "drizzle-orm";
import { after } from "next/server";

const DEFAULT_AGENT_MAX_OUTPUT_TOKENS = 12000;

function getAgentMaxOutputTokens() {
  const value = Number(process.env.PLANFLOW_AGENT_MAX_OUTPUT_TOKENS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_AGENT_MAX_OUTPUT_TOKENS;
}

function buildJsonOnlyInstruction(locale: "zh" | "en") {
  if (locale === "en") {
    return [
      "Return ONLY a valid JSON object.",
      "Do not use Markdown code fences, comments, or extra text outside JSON.",
      'The root object must be: { "message": string, "suggestedActions": array }.',
      `suggestedActions can contain up to ${AGENT_MAX_ACTIONS} actions when the user asks for a complete multi-day plan.`,
      "Do not put serialized JSON inside message. message must be natural-language Markdown text, and suggestedActions must be a real JSON array.",
      "If there is no executable action, return an empty suggestedActions array.",
    ].join("\n");
  }

  return [
    "只返回一个合法 JSON 对象。",
    "不要使用 Markdown 代码块，不要在 JSON 外输出解释、注释或多余文本。",
    '根对象必须是：{ "message": string, "suggestedActions": array }。',
    `当用户要求完整多日计划时，suggestedActions 最多可以包含 ${AGENT_MAX_ACTIONS} 个操作。`,
    "不要把序列化后的 JSON 放进 message；message 必须是自然语言 Markdown 文本，suggestedActions 必须是真正的 JSON 数组。",
    "如果没有可执行操作，suggestedActions 返回空数组。",
  ].join("\n");
}

function extractJsonValue(text: string) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const objectStart = candidate.indexOf("{");
    const objectEnd = candidate.lastIndexOf("}");
    if (objectStart >= 0 && objectEnd > objectStart) {
      return JSON.parse(candidate.slice(objectStart, objectEnd + 1));
    }

    throw new Error("No JSON object found in model response");
  }
}

function fallbackAdviceFromText(text: string): AgentAdvice {
  const cleaned = text
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  if (
    !cleaned ||
    cleaned.includes("系统提示词") ||
    cleaned.includes("开发者指令") ||
    cleaned.includes("schema") ||
    cleaned.includes("JSON Schema") ||
    cleaned.includes("system prompt")
  ) {
    return {
      message: "这次生成的结果格式不太稳定，我没有直接应用任何计划操作。你可以换个更具体的说法再试一次。",
      suggestedActions: [],
    };
  }

  return {
    message: cleaned,
    suggestedActions: [],
  };
}

function fallbackAdviceFromBrokenJson(text: string): AgentAdvice {
  const messageMatch = text.match(/"message"\s*:\s*"((?:\\.|[^"\\])*)"/);
  if (messageMatch) {
    try {
      return {
        message: JSON.parse(`"${messageMatch[1]}"`),
        suggestedActions: [],
      };
    } catch {
      return {
        message: messageMatch[1],
        suggestedActions: [],
      };
    }
  }

  return {
    message: "这次生成的任务操作太长，模型输出被截断了，所以我没有展示不完整的 JSON。请让助理按城市或按 3-4 天一组继续生成。",
    suggestedActions: [],
  };
}

function normalizeAdviceFromText(text: string): AgentAdvice {
  let rawValue: unknown;

  try {
    rawValue = extractJsonValue(text);
  } catch (error) {
    console.error("Agent response JSON parse failed:", error);
    if (/^\s*[{[]/.test(text)) {
      return fallbackAdviceFromBrokenJson(text);
    }
    return fallbackAdviceFromText(text);
  }

  const parsed = agentAdviceSchema.safeParse(rawValue);
  if (parsed.success) {
    return parsed.data;
  }

  console.error("Agent response validation failed:", parsed.error);
  return {
    message: "这次生成的结果格式不太稳定，我没有直接应用任何计划操作。你可以换个更具体的说法再试一次。",
    suggestedActions: [],
  };
}

async function generateAndSaveAssistantMessage(input: {
  agentLocale: "zh" | "en";
  allMessages: { role: string; content: string }[];
  conversationId: string;
  existingConversation: boolean;
  generatedTitle: string;
  preference?: string;
  messages: { role: string; content: string }[];
}) {
  const {
    agentLocale,
    allMessages,
    conversationId,
    existingConversation,
    generatedTitle,
    preference,
    messages,
  } = input;

  try {
    const response = await generateText({
      model: getAgentModel(),
      system: [getAgentSystemPrompt(agentLocale), buildJsonOnlyInstruction(agentLocale)].join("\n\n"),
      messages: [
        ...allMessages,
        { role: "user", content: buildJsonOnlyInstruction(agentLocale) },
      ] as any,
      maxOutputTokens: getAgentMaxOutputTokens(),
    });

    const advice = normalizeAdviceFromText(response.text);

    if (!existingConversation && (preference || messages.length > 0)) {
      const intentText = preference || messages[messages.length - 1]?.content || generatedTitle;
      try {
        const titleRes = await generateText({
          model: getAgentModel(),
          system: "你是专门起标题的AI。根据用户的意图，生成一个极简标题（最长8个中文字符），只输出纯文本标题，不要加标点、引号或其它多余内容。",
          prompt: `用户的核心意图是: "${intentText}"。请给这个对话起个短标题。`,
        });
        if (titleRes.text) {
          await db.update(agentConversations).set({ title: titleRes.text.trim() }).where(eq(agentConversations.id, conversationId));
        }
      } catch (e) {
        console.error("Failed to generate conversation title", e);
      }
    }

    await db.insert(agentMessages).values({
      id: generateId(),
      conversationId,
      role: "assistant",
      content: JSON.stringify(advice),
    });

    await db.update(agentConversations)
      .set({ updatedAt: new Date() })
      .where(eq(agentConversations.id, conversationId));
  } catch (error) {
    console.error("Agent background generation failed:", error);

    await db.insert(agentMessages).values({
      id: generateId(),
      conversationId,
      role: "assistant",
      content: JSON.stringify({
        message: "这次生成没有成功，可能是模型服务暂时不可用。你可以稍后重试。",
        suggestedActions: [],
      }),
    });

    await db.update(agentConversations)
      .set({ updatedAt: new Date() })
      .where(eq(agentConversations.id, conversationId));
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const body = await req.json();
    const { planId, locale, mode, preference, messages = [], conversationId } = body;
    const agentLocale = locale === "en" ? "en" : "zh";
    const agentMode = mode === "breakdown" || mode === "procrastination" || mode === "review" ? mode : "plan";

    if (!planId || !conversationId) {
      return new Response("Missing planId or conversationId", { status: 400 });
    }

    const context = await buildPlanAgentContext(planId, user.id, agentMode);
    if (!context) {
      return new Response("Plan not found or unauthorized", { status: 404 });
    }

    const baseUserPrompt = buildAgentPrompt(context, { mode: agentMode, preference });
    
    const sanitizedMessages = messages.map((message: { role: string; content: string }) => {
      if (message.role !== "assistant") return message;

      return {
        ...message,
        content: [
          "下面是你上一轮已经给用户展示过的结构化回复，仅用于保持对话连续性。",
          "不要复述其中的 schema、JSON 字段或内部格式；只根据用户的新问题继续给出自然回复和必要的 suggestedActions。",
          message.content,
        ].join("\n"),
      };
    });

    // Construct the full history
    const allMessages = [
      { role: "user", content: baseUserPrompt },
      ...sanitizedMessages
    ];

    // Save the user turn before generating the assistant response.
    const existingConv = await db.select({ id: agentConversations.id }).from(agentConversations).where(eq(agentConversations.id, conversationId)).limit(1);
    
    const generatedTitle = agentMode === "plan" ? "今日规划" : agentMode === "breakdown" ? "任务拆解" : agentMode === "procrastination" ? "克服拖延" : "复盘调整";
    
    if (existingConv.length === 0) {
      await db.insert(agentConversations).values({
        id: conversationId,
        userId: user.id,
        planId: planId,
        title: generatedTitle,
        mode: agentMode,
      });

      let contentToSave = allMessages[allMessages.length - 1].content;
      if (messages.length === 0) {
        const modeLabels: Record<string, string> = {
          plan: "帮我做一下今日规划吧",
          breakdown: "帮我拆解一下复杂任务",
          procrastination: "我现在有点拖延，有什么建议吗？",
          review: "帮我复盘一下最近的数据"
        };
        const defaultTitle = modeLabels[agentMode] || "想听听你的建议";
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

    after(async () => {
      await generateAndSaveAssistantMessage({
        agentLocale,
        allMessages,
        conversationId,
        existingConversation: existingConv.length > 0,
        generatedTitle,
        preference,
        messages,
      });
    });

    return Response.json({ queued: true, conversationId });
  } catch (error) {
    console.error("Agent API error:", error);
    return new Response(String(error), { status: 500 });
  }
}
