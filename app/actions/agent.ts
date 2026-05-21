"use server";

import { db } from "@/db";
import { longtermCompletions, plans, planTasks, agentConversations, agentMessages } from "@/db/schema";
import { buildPlanAgentContext } from "@/features/agent/lib/context-builder";
import { getAgentModel } from "@/features/agent/lib/model";
import { buildAgentPrompt, getAgentSystemPrompt } from "@/features/agent/prompts";
import {
  AGENT_MAX_ACTIONS,
  agentAdviceSchema,
  applyAgentActionsSchema,
  applyAgentTaskDraftsSchema,
  generateAgentAdviceSchema,
  type AgentAction,
  type AgentAdvice,
  type AgentTaskDraft,
} from "@/features/agent/schemas";
import { requireUser } from "@/lib/auth";
import { generateId } from "@/lib/utils";
import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

const DEFAULT_AGENT_MAX_OUTPUT_TOKENS = 12000;

function getAgentMaxOutputTokens() {
  const value = Number(process.env.PLANFLOW_AGENT_MAX_OUTPUT_TOKENS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_AGENT_MAX_OUTPUT_TOKENS;
}

export async function getPlanTaskMap(planId: string) {
  const user = await requireUser();
  const plan = await db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return {};

  const tasks = await db
    .select({ id: planTasks.id, title: planTasks.title, planDate: planTasks.planDate })
    .from(planTasks)
    .where(eq(planTasks.planId, planId));

  const map: Record<string, { title: string; planDate: string }> = {};
  for (const t of tasks) map[t.id] = { title: t.title, planDate: t.planDate };
  return map;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function normalizeAgentAdvice(value: unknown, defaultDate: string): AgentAdvice | null {
  if (!isRecord(value)) {
    const parsedValue = agentAdviceSchema.safeParse(value);
    return parsedValue.success ? parsedValue.data : null;
  }

  const rawFocusItems = Array.isArray(value.focusItems) ? value.focusItems : [];
  const rawSuggestedTasks = Array.isArray(value.suggestedTasks) ? value.suggestedTasks : [];
  const rawSuggestedActions = Array.isArray(value.suggestedActions) ? value.suggestedActions : [];

  const normalized = {
    summary: typeof value.summary === "string" ? truncate(value.summary, 500) : "",
    focusItems: rawFocusItems.slice(0, 3).map((item) => {
      if (typeof item === "string") {
        return {
          title: truncate(item, 120),
          reason: truncate(item, 240),
        };
      }

      if (isRecord(item)) {
        const title = typeof item.title === "string" ? item.title : "";
        const reason = typeof item.reason === "string" ? item.reason : title;
        return {
          title: truncate(title, 120),
          reason: truncate(reason, 240),
          taskId: typeof item.taskId === "string" ? item.taskId : undefined,
        };
      }

      return {
        title: "",
        reason: "",
      };
    }).filter((item) => item.title && item.reason),
    insights: (Array.isArray(value.insights) ? value.insights : [])
      .filter((item): item is string => typeof item === "string")
      .slice(0, 4)
      .map((item) => truncate(item, 240)),
    suggestedTasks: rawSuggestedTasks.slice(0, 6).map((task) => {
      if (typeof task === "string") {
        return {
          title: truncate(task, 200),
          note: undefined,
          planDate: defaultDate,
          taskType: "daily" as const,
          reason: truncate(task, 240),
        };
      }

      if (isRecord(task)) {
        const title = typeof task.title === "string" ? task.title : "";
        const reason = typeof task.reason === "string" ? task.reason : title;
        const planDate = typeof task.planDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(task.planDate)
          ? task.planDate
          : defaultDate;
        const taskType = task.taskType === "longterm" ? "longterm" : "daily";

        return {
          title: truncate(title, 200),
          note: typeof task.note === "string" ? truncate(task.note, 500) : undefined,
          planDate,
          taskType,
          startDate: typeof task.startDate === "string" ? task.startDate : undefined,
          endDate: typeof task.endDate === "string" ? task.endDate : undefined,
          reason: truncate(reason, 240),
        };
      }

      return {
        title: "",
        planDate: defaultDate,
        taskType: "daily" as const,
        reason: "",
      };
    }).filter((task) => task.title && task.reason),
    suggestedActions: [
      ...rawSuggestedActions.slice(0, AGENT_MAX_ACTIONS).map((action) => normalizeAgentAction(action, defaultDate)),
      ...rawSuggestedTasks.slice(0, 6).map((task) => {
        const normalizedTask = normalizeCreateTaskAction(task, defaultDate);
        return normalizedTask ? { ...normalizedTask, type: "createTask" as const } : null;
      }),
    ].filter((action): action is AgentAction => !!action).slice(0, AGENT_MAX_ACTIONS),
    rescheduleNote: typeof value.rescheduleNote === "string" ? truncate(value.rescheduleNote, 300) : undefined,
  };

  const parsed = agentAdviceSchema.safeParse(normalized);
  return parsed.success ? parsed.data : null;
}

function normalizeCreateTaskAction(value: unknown, defaultDate: string) {
  if (typeof value === "string") {
    return {
      title: truncate(value, 200),
      note: undefined,
      planDate: defaultDate,
      taskType: "daily" as const,
      reason: truncate(value, 240),
    };
  }

  if (!isRecord(value)) return null;

  const title = typeof value.title === "string" ? value.title : "";
  const reason = typeof value.reason === "string" ? value.reason : title;
  const planDate = typeof value.planDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.planDate)
    ? value.planDate
    : defaultDate;

  if (!title || !reason) return null;

  return {
    title: truncate(title, 200),
    note: typeof value.note === "string" ? truncate(value.note, 500) : undefined,
    planDate,
    taskType: value.taskType === "longterm" ? "longterm" as const : "daily" as const,
    startDate: typeof value.startDate === "string" ? value.startDate : undefined,
    endDate: typeof value.endDate === "string" ? value.endDate : undefined,
    reason: truncate(reason, 240),
  };
}

function normalizeAgentAction(value: unknown, defaultDate: string): AgentAction | null {
  if (!isRecord(value)) return null;

  if (value.type === "createTask") {
    const task = normalizeCreateTaskAction(value, defaultDate);
    return task ? { ...task, type: "createTask" } : null;
  }

  const reason = typeof value.reason === "string" ? truncate(value.reason, 240) : "";
  const taskId = typeof value.taskId === "string" ? value.taskId : "";
  if (!reason || !taskId) return null;

  if (value.type === "updateTask") {
    const title = typeof value.title === "string" ? truncate(value.title, 200) : undefined;
    const note = typeof value.note === "string" ? truncate(value.note, 500) : undefined;
    if (!title && note === undefined) return null;
    return { type: "updateTask", taskId, title, note, reason };
  }

  if (value.type === "moveTaskDate") {
    const targetDate = typeof value.targetDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.targetDate)
      ? value.targetDate
      : "";
    return targetDate ? { type: "moveTaskDate", taskId, targetDate, reason } : null;
  }

  if (value.type === "deleteTask") {
    return { type: "deleteTask", taskId, reason };
  }

  return null;
}

function parseAdviceFromError(error: unknown, defaultDate: string) {
  const text = isRecord(error) && typeof error.text === "string" ? error.text : null;
  if (!text) return null;

  return parseAdviceFromText(text, defaultDate);
}

function parseAdviceFromText(text: string, defaultDate: string) {
  try {
    const trimmed = text.trim();
    const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    let parsedJson: unknown;

    try {
      parsedJson = JSON.parse(candidate);
    } catch {
      const objectStart = candidate.indexOf("{");
      const objectEnd = candidate.lastIndexOf("}");
      if (objectStart < 0 || objectEnd <= objectStart) return null;
      parsedJson = JSON.parse(candidate.slice(objectStart, objectEnd + 1));
    }

    return normalizeAgentAdvice(parsedJson, defaultDate);
  } catch {
    return null;
  }
}

function fallbackAdviceFromText(text: string): AgentAdvice | null {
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
    return null;
  }

  return {
    message: cleaned,
    suggestedActions: [],
  };
}

export async function generatePlanAgentAdvice(input: {
  planId: string;
  locale?: "zh" | "en";
  mode?: "plan" | "breakdown" | "procrastination" | "review";
  preference?: string;
}) {
  const user = await requireUser();
  const validated = generateAgentAdviceSchema.parse({
    planId: input.planId,
    locale: input.locale || "zh",
    mode: input.mode || "plan",
    preference: input.preference || undefined,
  });

  const context = await buildPlanAgentContext(validated.planId, user.id);
  if (!context) {
    return { success: false, error: "计划不存在" };
  }

  try {
    const result = await generateText({
      model: getAgentModel(),
      system: [
        getAgentSystemPrompt(validated.locale),
        "只返回一个合法 JSON 对象，不要使用 Markdown 代码块，不要在 JSON 外输出解释、注释或多余文本。",
        '根对象必须是：{ "message": string, "suggestedActions": array }。',
        `当用户要求完整多日计划时，suggestedActions 最多可以包含 ${AGENT_MAX_ACTIONS} 个操作。`,
        "不要把序列化后的 JSON 放进 message；message 必须是自然语言 Markdown 文本，suggestedActions 必须是真正的 JSON 数组。",
      ].join("\n\n"),
      prompt: [
        buildAgentPrompt(context, {
          mode: validated.mode,
          preference: validated.preference,
        }),
        "",
        "再次强调：只输出 JSON 对象。",
      ].join("\n"),
      maxOutputTokens: getAgentMaxOutputTokens(),
    });

    const advice = parseAdviceFromText(result.text, context.today);
    if (!advice) {
      const fallbackAdvice = fallbackAdviceFromText(result.text);
      if (fallbackAdvice) return { success: true, advice: fallbackAdvice };
      throw new Error("AGENT_JSON_PARSE_FAILED");
    }
    
    const taskMap = new Map<string, string>();
    context.todayTasks.forEach(t => taskMap.set(t.id, t.title));
    context.activeLongtermTasks.forEach(t => taskMap.set(t.id, t.title));
    context.upcomingTasks.forEach(t => taskMap.set(t.id, t.title));
    
    advice.suggestedActions = advice.suggestedActions.map(action => {
      if (action.type !== "createTask" && action.taskId) {
        const taskTitle = taskMap.get(action.taskId);
        if (taskTitle) {
          return { ...action, taskTitle } as any;
        }
      }
      return action;
    });

    return { success: true, advice };
  } catch (error) {
    const fallbackAdvice = parseAdviceFromError(error, context.today);
    if (fallbackAdvice) {
      return { success: true, advice: fallbackAdvice };
    }

    console.error("Failed to generate agent advice", error);
    return { success: false, error: "AGENT_GENERATION_FAILED" };
  }
}

export async function applyAgentTaskDrafts(input: { planId: string; tasks: AgentTaskDraft[] }) {
  const user = await requireUser();
  const validated = applyAgentTaskDraftsSchema.parse(input);

  const plan = await db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, validated.planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { success: false, error: "计划不存在" };
  }

  const dates = Array.from(new Set(validated.tasks.map((task) => task.planDate)));
  const sortRows = await db
    .select({
      planDate: planTasks.planDate,
      maxSortOrder: sql<number | null>`max(${planTasks.sortOrder})`,
    })
    .from(planTasks)
    .where(and(eq(planTasks.planId, validated.planId), inArray(planTasks.planDate, dates)))
    .groupBy(planTasks.planDate);

  const sortByDate = new Map(sortRows.map((row) => [row.planDate, row.maxSortOrder ?? -1]));
  const insertedByDate = new Map<string, number>();

  await db.insert(planTasks).values(
    validated.tasks.map((task) => {
      const insertedCount = insertedByDate.get(task.planDate) ?? 0;
      insertedByDate.set(task.planDate, insertedCount + 1);

      return {
        id: generateId(),
        planId: validated.planId,
        title: task.title,
        note: task.note || task.reason || null,
        planDate: task.planDate,
        sortOrder: (sortByDate.get(task.planDate) ?? -1) + insertedCount + 1,
        taskType: task.taskType,
        startDate: task.taskType === "longterm" ? task.startDate || task.planDate : null,
        endDate: task.taskType === "longterm" ? task.endDate || null : null,
      };
    })
  );

  revalidatePath("/");
  revalidatePath(`/plans/${validated.planId}`);

  return { success: true, count: validated.tasks.length };
}

export async function applyAgentActions(input: { planId: string; actions: AgentAction[] }) {
  const user = await requireUser();
  const validated = applyAgentActionsSchema.parse(input);

  const plan = await db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, validated.planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { success: false, error: "计划不存在" };
  }

  const taskIds = Array.from(new Set(
    validated.actions
      .filter((action) => action.type !== "createTask")
      .map((action) => action.taskId)
  ));

  const ownedTasks = taskIds.length > 0
    ? await db
        .select({
          id: planTasks.id,
          planId: planTasks.planId,
          taskType: planTasks.taskType,
        })
        .from(planTasks)
        .where(and(eq(planTasks.planId, validated.planId), inArray(planTasks.id, taskIds)))
    : [];

  const ownedTaskMap = new Map(ownedTasks.map((task) => [task.id, task]));
  if (taskIds.some((taskId) => !ownedTaskMap.has(taskId))) {
    return { success: false, error: "任务不存在或无权操作" };
  }

  const createActions = validated.actions.filter((action) => action.type === "createTask");
  const createDates = Array.from(new Set(createActions.map((action) => action.planDate)));
  const sortRows = createDates.length > 0
    ? await db
        .select({
          planDate: planTasks.planDate,
          maxSortOrder: sql<number | null>`max(${planTasks.sortOrder})`,
        })
        .from(planTasks)
        .where(and(eq(planTasks.planId, validated.planId), inArray(planTasks.planDate, createDates)))
        .groupBy(planTasks.planDate)
    : [];

  const sortByDate = new Map(sortRows.map((row) => [row.planDate, row.maxSortOrder ?? -1]));
  const insertedByDate = new Map<string, number>();
  let appliedCount = 0;

  for (const action of validated.actions) {
    if (action.type === "createTask") {
      const insertedCount = insertedByDate.get(action.planDate) ?? 0;
      insertedByDate.set(action.planDate, insertedCount + 1);

      await db.insert(planTasks).values({
        id: generateId(),
        planId: validated.planId,
        title: action.title,
        note: action.note || action.reason || null,
        planDate: action.planDate,
        sortOrder: (sortByDate.get(action.planDate) ?? -1) + insertedCount + 1,
        taskType: action.taskType,
        startDate: action.taskType === "longterm" ? action.startDate || action.planDate : null,
        endDate: action.taskType === "longterm" ? action.endDate || null : null,
      });
      appliedCount++;
      continue;
    }

    if (action.type === "updateTask") {
      const updateData: {
        title?: string;
        note?: string | null;
        updatedAt: Date;
      } = { updatedAt: new Date() };

      if (action.title) updateData.title = action.title;
      if (action.note !== undefined) updateData.note = action.note || null;

      await db
        .update(planTasks)
        .set(updateData)
        .where(and(eq(planTasks.id, action.taskId), eq(planTasks.planId, validated.planId)));
      appliedCount++;
      continue;
    }

    if (action.type === "moveTaskDate") {
      const maxSortOrderResult = await db
        .select({
          maxSortOrder: sql<number | null>`max(${planTasks.sortOrder})`,
        })
        .from(planTasks)
        .where(and(eq(planTasks.planId, validated.planId), eq(planTasks.planDate, action.targetDate)));

      await db
        .update(planTasks)
        .set({
          planDate: action.targetDate,
          sortOrder: (maxSortOrderResult[0]?.maxSortOrder ?? -1) + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(planTasks.id, action.taskId), eq(planTasks.planId, validated.planId)));
      appliedCount++;
      continue;
    }

    if (action.type === "deleteTask") {
      await db.delete(longtermCompletions).where(eq(longtermCompletions.taskId, action.taskId));
      await db
        .delete(planTasks)
        .where(and(eq(planTasks.id, action.taskId), eq(planTasks.planId, validated.planId)));
      appliedCount++;
    }
  }

  revalidatePath("/");
  revalidatePath(`/plans/${validated.planId}`);

  return { success: true, count: appliedCount };
}

export async function getAgentConversations(planId: string) {
  const user = await requireUser();
  const convs = await db
    .select()
    .from(agentConversations)
    .where(and(eq(agentConversations.planId, planId), eq(agentConversations.userId, user.id)))
    .orderBy(desc(agentConversations.updatedAt));
  return convs;
}

export async function getAgentMessages(conversationId: string) {
  const user = await requireUser();
  // Ensure the user owns the conversation
  const conv = await db
    .select({ id: agentConversations.id })
    .from(agentConversations)
    .where(and(eq(agentConversations.id, conversationId), eq(agentConversations.userId, user.id)))
    .limit(1);

  if (conv.length === 0) {
    return [];
  }

  const msgs = await db
    .select()
    .from(agentMessages)
    .where(eq(agentMessages.conversationId, conversationId))
    .orderBy(agentMessages.createdAt);
  return msgs;
}

export async function deleteAgentConversation(conversationId: string) {
  const user = await requireUser();
  const conv = await db
    .select({ id: agentConversations.id })
    .from(agentConversations)
    .where(and(eq(agentConversations.id, conversationId), eq(agentConversations.userId, user.id)))
    .limit(1);

  if (conv.length === 0) return { success: false, error: "会话不存在或无权删除" };

  await db.delete(agentMessages).where(eq(agentMessages.conversationId, conversationId));
  await db.delete(agentConversations).where(eq(agentConversations.id, conversationId));

  return { success: true };
}
