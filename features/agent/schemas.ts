import { z } from "zod";

export const AGENT_MAX_ACTIONS = 80;

export const agentTaskDraftSchema = z.object({
  title: z.string().min(1).max(200),
  note: z.string().max(500).optional(),
  planDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  taskType: z.enum(["daily", "longterm"]).default("daily"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().min(1).max(240),
});

export const agentCreateTaskActionSchema = agentTaskDraftSchema.extend({
  type: z.literal("createTask"),
});

export const agentUpdateTaskActionSchema = z.object({
  type: z.literal("updateTask"),
  taskId: z.string().min(1),
  taskTitle: z.string().optional(),
  title: z.string().min(1).max(200).optional(),
  note: z.string().max(500).optional(),
  reason: z.string().min(1).max(240),
});

export const agentMoveTaskActionSchema = z.object({
  type: z.literal("moveTaskDate"),
  taskId: z.string().min(1),
  taskTitle: z.string().optional(),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(1).max(240),
});

export const agentDeleteTaskActionSchema = z.object({
  type: z.literal("deleteTask"),
  taskId: z.string().min(1),
  taskTitle: z.string().optional(),
  reason: z.string().min(1).max(240),
});

export const agentActionSchema = z.discriminatedUnion("type", [
  agentCreateTaskActionSchema,
  agentUpdateTaskActionSchema,
  agentMoveTaskActionSchema,
  agentDeleteTaskActionSchema,
]);

const agentAdviceObjectSchema = z.object({
  message: z.string().describe("给用户的回复文本，支持 Markdown 格式。不需要强行分模块，请根据上下文自然地输出分析、建议或复盘内容。"),
  suggestedActions: z.array(agentActionSchema).max(AGENT_MAX_ACTIONS).default([]).describe("（可选）需要对计划任务进行系统级操作的动作数组"),
});

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function truncate(value: string, maxLength: number) {
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

function fallbackReason(action: Record<string, unknown>) {
  if (typeof action.reason === "string" && action.reason.trim()) {
    return truncate(action.reason.trim(), 240);
  }

  if (action.type === "createTask" && typeof action.title === "string" && action.title.trim()) {
    return truncate(`根据用户要求创建任务：${action.title.trim()}`, 240);
  }

  if (action.type === "updateTask") {
    const title = typeof action.title === "string" && action.title.trim() ? action.title.trim() : "已有任务";
    return truncate(`根据用户要求修改${title}`, 240);
  }

  if (action.type === "moveTaskDate" && typeof action.targetDate === "string") {
    return truncate(`根据用户要求调整到 ${action.targetDate}`, 240);
  }

  if (action.type === "deleteTask") {
    return "根据用户要求删除重复或不再需要的任务";
  }

  return "根据用户要求调整计划";
}

function normalizeAction(value: unknown) {
  if (!isPlainObject(value)) return value;

  return {
    ...value,
    reason: fallbackReason(value),
  };
}

function normalizeActions(value: unknown) {
  return Array.isArray(value)
    ? value.slice(0, AGENT_MAX_ACTIONS).map(normalizeAction)
    : [];
}

function normalizeLegacyAdvice(value: unknown) {
  if (typeof value === "string") {
    return {
      message: value,
      suggestedActions: [],
    };
  }

  if (Array.isArray(value)) {
    return {
      message: "这次没有找到适合直接执行的操作。你可以补充更多偏好后再试一次。",
      suggestedActions: [],
    };
  }

  if (!isPlainObject(value)) {
    return value;
  }

  if (typeof value.message === "string") {
    return {
      ...value,
      suggestedActions: normalizeActions(value.suggestedActions),
    };
  }

  const messageParts: string[] = [];
  if (typeof value.summary === "string") {
    messageParts.push(value.summary);
  }
  if (Array.isArray(value.focusItems) && value.focusItems.length > 0) {
    const focusText = value.focusItems
      .map((item) => {
        if (typeof item === "string") return `- ${item}`;
        if (isPlainObject(item) && typeof item.title === "string") return `- ${item.title}`;
        return null;
      })
      .filter(Boolean)
      .join("\n");
    if (focusText) messageParts.push(`**重点**\n${focusText}`);
  }
  if (Array.isArray(value.insights) && value.insights.length > 0) {
    const insightText = value.insights
      .filter((item): item is string => typeof item === "string")
      .map((item) => `- ${item}`)
      .join("\n");
    if (insightText) messageParts.push(`**观察**\n${insightText}`);
  }
  if (typeof value.rescheduleNote === "string") {
    messageParts.push(value.rescheduleNote);
  }

  const legacyTasks = Array.isArray(value.suggestedTasks) ? value.suggestedTasks : [];
  const taskActions = legacyTasks
    .map((task) => {
      if (!isPlainObject(task)) return null;
      return {
        ...task,
        type: "createTask",
      };
    })
    .filter(Boolean);

  return {
    message: messageParts.join("\n\n") || "我已经看过当前计划，但这次没有生成明确建议。你可以补充偏好后再试一次。",
    suggestedActions: normalizeActions(Array.isArray(value.suggestedActions) ? value.suggestedActions : taskActions),
  };
}

export const agentAdviceSchema = z.preprocess(normalizeLegacyAdvice, agentAdviceObjectSchema);

export const generateAgentAdviceSchema = z.object({
  planId: z.string().min(1),
  locale: z.enum(["zh", "en"]).default("zh"),
  mode: z.enum(["plan", "breakdown", "procrastination", "review"]).default("plan"),
  preference: z.string().max(500).optional(),
});

export const applyAgentTaskDraftsSchema = z.object({
  planId: z.string().min(1),
  tasks: z.array(agentTaskDraftSchema).min(1).max(AGENT_MAX_ACTIONS),
});

export const applyAgentActionsSchema = z.object({
  planId: z.string().min(1),
  actions: z.array(agentActionSchema).min(1).max(AGENT_MAX_ACTIONS),
});

export type AgentTaskDraft = z.infer<typeof agentTaskDraftSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type AgentAdvice = z.infer<typeof agentAdviceSchema>;
