"use server";

import { db } from "@/db";
import { planTasks, plans } from "@/db/schema";
import {
  updateTaskProgressSchema,
  toggleTaskCompleteSchema,
  createTaskSchema,
  updateTaskSchema,
  moveTaskDateSchema,
} from "@/features/plans/schemas";
import { generateId } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { addDays, format, subDays } from "date-fns";

async function verifyTaskOwnership(taskId: string, userId: string) {
  const task = await db
    .select()
    .from(planTasks)
    .innerJoin(plans, eq(planTasks.planId, plans.id))
    .where(and(eq(planTasks.id, taskId), eq(plans.userId, userId)))
    .limit(1);

  if (task.length === 0) {
    throw new Error("任务不存在或无权操作");
  }

  return task[0];
}

export async function createTask(formData: FormData) {
  const user = await requireUser();

  const rawData = {
    planId: formData.get("planId") as string,
    title: formData.get("title") as string,
    note: formData.get("note") as string || undefined,
    planDate: formData.get("planDate") as string,
    sortOrder: Number(formData.get("sortOrder")) || 0,
  };

  const validated = createTaskSchema.parse(rawData);

  // Verify plan ownership
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, validated.planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { success: false, error: "计划不存在" };
  }

  await db.insert(planTasks).values({
    id: generateId(),
    planId: validated.planId,
    title: validated.title,
    note: validated.note || null,
    planDate: validated.planDate,
    sortOrder: validated.sortOrder,
  });

  revalidatePath("/");
  revalidatePath(`/plans/${validated.planId}`);
  return { success: true };
}

export async function updateTaskProgress(input: { taskId: string; progress: number }) {
  const user = await requireUser();
  const validated = updateTaskProgressSchema.parse(input);

  await verifyTaskOwnership(validated.taskId, user.id);

  const isCompleted = validated.progress === 100;
  const completedAt = isCompleted ? new Date() : null;

  await db
    .update(planTasks)
    .set({
      progress: validated.progress,
      isCompleted,
      completedAt,
      updatedAt: new Date(),
    })
    .where(eq(planTasks.id, validated.taskId));

  revalidatePath("/");
  return { success: true };
}

export async function toggleTaskComplete(input: { taskId: string; isCompleted: boolean }) {
  const user = await requireUser();
  const validated = toggleTaskCompleteSchema.parse(input);

  await verifyTaskOwnership(validated.taskId, user.id);

  await db
    .update(planTasks)
    .set({
      isCompleted: validated.isCompleted,
      progress: validated.isCompleted ? 100 : 0,
      completedAt: validated.isCompleted ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(planTasks.id, validated.taskId));

  revalidatePath("/");
  return { success: true };
}

export async function updateTask(taskId: string, input: { title: string; note?: string; planDate: string }) {
  const user = await requireUser();
  const validated = updateTaskSchema.parse(input);

  await verifyTaskOwnership(taskId, user.id);

  await db
    .update(planTasks)
    .set({
      title: validated.title,
      note: validated.note || null,
      planDate: validated.planDate,
      updatedAt: new Date(),
    })
    .where(eq(planTasks.id, taskId));

  revalidatePath("/");
  return { success: true };
}

export async function moveTaskDate(taskId: string, direction: "forward" | "backward") {
  const user = await requireUser();
  const validated = moveTaskDateSchema.parse({ taskId, direction });

  const taskData = await verifyTaskOwnership(validated.taskId, user.id);
  const task = taskData.plan_tasks;

  const currentDate = new Date(task.planDate);
  const newDate = validated.direction === "forward"
    ? addDays(currentDate, 1)
    : subDays(currentDate, 1);

  const newDateStr = format(newDate, "yyyy-MM-dd");

  // Find max sortOrder in the target date for this plan
  const tasksInTargetDate = await db
    .select()
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, task.planId),
        eq(planTasks.planDate, newDateStr)
      )
    );

  const maxSortOrder = tasksInTargetDate.length > 0
    ? Math.max(...tasksInTargetDate.map((t) => t.sortOrder))
    : -1;

  await db
    .update(planTasks)
    .set({
      planDate: newDateStr,
      sortOrder: maxSortOrder + 1,
      updatedAt: new Date(),
    })
    .where(eq(planTasks.id, validated.taskId));

  revalidatePath("/");
  return { success: true, newDate: newDateStr };
}

export async function deleteTask(taskId: string) {
  const user = await requireUser();

  await verifyTaskOwnership(taskId, user.id);

  await db.delete(planTasks).where(eq(planTasks.id, taskId));
  revalidatePath("/");
  return { success: true };
}

export async function bulkImportTasks(planId: string, tasks: Array<{ title: string; note?: string; planDate: string; sortOrder: number }>) {
  const user = await requireUser();

  // Verify plan ownership
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { success: false, error: "计划不存在" };
  }

  if (tasks.length === 0) {
    return { success: false, error: "没有要导入的任务" };
  }

  // Get existing tasks to calculate sort order offset per date
  const existingTasks = await db
    .select()
    .from(planTasks)
    .where(eq(planTasks.planId, planId));

  const maxSortByDate = new Map<string, number>();
  for (const t of existingTasks) {
    const current = maxSortByDate.get(t.planDate) ?? -1;
    if (t.sortOrder > current) {
      maxSortByDate.set(t.planDate, t.sortOrder);
    }
  }

  const values = tasks.map((t) => {
    const offset = (maxSortByDate.get(t.planDate) ?? -1) + 1;
    return {
      id: generateId(),
      planId,
      title: t.title,
      note: t.note || null,
      planDate: t.planDate,
      sortOrder: offset + t.sortOrder,
    };
  });

  await db.insert(planTasks).values(values);
  revalidatePath("/");
  return { success: true, count: values.length };
}
