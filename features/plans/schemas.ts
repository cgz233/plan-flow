import { z } from "zod";

export const createPlanSchema = z.object({
  title: z.string().min(1, "请输入计划名称").max(100),
  description: z.string().max(500).optional(),
  startDate: z.string().min(1, "请选择开始日期"),
});

export const updatePlanSchema = z.object({
  title: z.string().min(1, "请输入计划名称").max(100),
  description: z.string().max(500).optional(),
});

export const createTaskSchema = z.object({
  planId: z.string().min(1),
  title: z.string().min(1, "请输入任务标题").max(200),
  note: z.string().max(500).optional(),
  planDate: z.string().min(1, "请选择日期"),
  sortOrder: z.number().int().min(0).default(0),
  taskType: z.enum(["daily", "longterm"]).default("daily"),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().min(1, "请输入任务标题").max(200),
  note: z.string().max(500).optional(),
  planDate: z.string().min(1, "请选择日期"),
});

export const updateTaskProgressSchema = z.object({
  taskId: z.string().min(1),
  progress: z.number().int().min(0).max(100),
});

export const toggleTaskCompleteSchema = z.object({
  taskId: z.string().min(1),
  isCompleted: z.boolean(),
});

export const moveTaskDateSchema = z.object({
  taskId: z.string().min(1),
  direction: z.enum(["forward", "backward"]),
});

export const moveTaskToDateSchema = z.object({
  taskId: z.string().min(1),
  targetDate: z.string().min(1),
  targetTaskIds: z.array(z.string().min(1)),
  sourceTaskIds: z.array(z.string().min(1)).optional(),
});

export const completeLongtermTaskSchema = z.object({
  taskId: z.string().min(1),
  date: z.string().min(1),
  dailyNote: z.string().max(500).optional(),
});

export const bulkCreateTasksSchema = z.object({
  planId: z.string().min(1),
  tasks: z.array(
    z.object({
      title: z.string().min(1),
      note: z.string().max(500).optional(),
      planDate: z.string().min(1),
      sortOrder: z.number().int().min(0),
      taskType: z.enum(["daily", "longterm"]).default("daily"),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
    })
  ),
});

export const focusSessionInputSchema = z.object({
  planId: z.string().min(1),
  taskIds: z.array(z.string().min(1)).max(20).default([]),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
  durationMinutes: z.number().int().min(1).max(1440),
  plannedMinutes: z.number().int().min(1).max(240),
  mode: z.enum(["pomodoro", "stopwatch"]),
  status: z.enum(["completed", "interrupted"]).default("completed"),
  note: z.string().max(800).optional(),
});

export const updateFocusSessionInputSchema = focusSessionInputSchema.omit({ planId: true });

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskProgressInput = z.infer<typeof updateTaskProgressSchema>;
export type ToggleTaskCompleteInput = z.infer<typeof toggleTaskCompleteSchema>;
export type MoveTaskDateInput = z.infer<typeof moveTaskDateSchema>;
export type MoveTaskToDateInput = z.infer<typeof moveTaskToDateSchema>;
export type CompleteLongtermTaskInput = z.infer<typeof completeLongtermTaskSchema>;
export type BulkCreateTasksInput = z.infer<typeof bulkCreateTasksSchema>;
export type FocusSessionInput = z.infer<typeof focusSessionInputSchema>;
export type UpdateFocusSessionInput = z.infer<typeof updateFocusSessionInputSchema>;
