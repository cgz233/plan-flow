import { z } from "zod";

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

export const agentAdviceSchema = z.object({
  message: z.string().describe("给用户的回复文本，支持 Markdown 格式。不需要强行分模块，请根据上下文自然地输出分析、建议或复盘内容。"),
  suggestedActions: z.array(agentActionSchema).max(8).default([]).describe("（可选）需要对计划任务进行系统级操作的动作数组"),
});

export const generateAgentAdviceSchema = z.object({
  planId: z.string().min(1),
  locale: z.enum(["zh", "en"]).default("zh"),
  mode: z.enum(["plan", "breakdown", "procrastination", "review"]).default("plan"),
  preference: z.string().max(500).optional(),
});

export const applyAgentTaskDraftsSchema = z.object({
  planId: z.string().min(1),
  tasks: z.array(agentTaskDraftSchema).min(1).max(12),
});

export const applyAgentActionsSchema = z.object({
  planId: z.string().min(1),
  actions: z.array(agentActionSchema).min(1).max(12),
});

export type AgentTaskDraft = z.infer<typeof agentTaskDraftSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type AgentAdvice = z.infer<typeof agentAdviceSchema>;
