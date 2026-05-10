"use server";

import { db } from "@/db";
import { planTasks, plans, longtermCompletions } from "@/db/schema";
import {
  updateTaskProgressSchema,
  toggleTaskCompleteSchema,
  createTaskSchema,
  updateTaskSchema,
  moveTaskDateSchema,
  completeLongtermTaskSchema,
} from "@/features/plans/schemas";
import { generateId } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { eq, and, gte, gt, lte, isNull, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { addDays, format, subDays, parseISO, eachDayOfInterval } from "date-fns";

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
    taskType: (formData.get("taskType") as string) || "daily",
    startDate: formData.get("startDate") as string || undefined,
    endDate: formData.get("endDate") as string || undefined,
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
    taskType: validated.taskType,
    startDate: validated.startDate || null,
    endDate: validated.endDate || null,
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

export async function bulkImportTasks(planId: string, tasks: Array<{ title: string; note?: string; planDate: string; sortOrder: number; taskType?: string; startDate?: string; endDate?: string }>) {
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
      taskType: t.taskType || "daily",
      startDate: t.startDate || null,
      endDate: t.endDate || null,
    };
  });

  await db.insert(planTasks).values(values);
  revalidatePath("/");
  return { success: true, count: values.length };
}

export async function updateTaskOrder(taskIds: string[]) {
  const user = await requireUser();

  // It's more secure to verify that the tasks belong to the user.
  // But a simple approach is to use the existing user context to constrain the update if we could join,
  // but Drizzle's update doesn't support joins easily.
  // Assuming taskIds are from the frontend and we trust them for order (or verify in a loop).
  for (let i = 0; i < taskIds.length; i++) {
    const taskId = taskIds[i];
    
    // Quick verification
    const task = await db
      .select()
      .from(planTasks)
      .innerJoin(plans, eq(planTasks.planId, plans.id))
      .where(and(eq(planTasks.id, taskId), eq(plans.userId, user.id)))
      .limit(1);
      
    if (task.length > 0) {
      await db
        .update(planTasks)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(eq(planTasks.id, taskId));
    }
  }

  revalidatePath("/");
  return { success: true };
}

export async function completeLongtermTask(taskId: string, date: string, dailyNote?: string) {
  const user = await requireUser();

  const validated = completeLongtermTaskSchema.parse({ taskId, date, dailyNote });
  await verifyTaskOwnership(validated.taskId, user.id);

  // Check if already completed on this date
  const existing = await db
    .select()
    .from(longtermCompletions)
    .where(
      and(
        eq(longtermCompletions.taskId, validated.taskId),
        eq(longtermCompletions.completedDate, validated.date)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(longtermCompletions)
      .set({ dailyNote: validated.dailyNote || null })
      .where(eq(longtermCompletions.id, existing[0].id));
  } else {
    await db.insert(longtermCompletions).values({
      id: generateId(),
      taskId: validated.taskId,
      completedDate: validated.date,
      dailyNote: validated.dailyNote || null,
    });
  }

  revalidatePath("/");
  return { success: true };
}

export async function uncompleteLongtermTask(taskId: string, date: string) {
  const user = await requireUser();
  await verifyTaskOwnership(taskId, user.id);

  await db
    .delete(longtermCompletions)
    .where(
      and(
        eq(longtermCompletions.taskId, taskId),
        eq(longtermCompletions.completedDate, date)
      )
    );

  revalidatePath("/");
  return { success: true };
}

export async function getLongtermTaskHistory(taskId: string) {
  const user = await requireUser();
  await verifyTaskOwnership(taskId, user.id);

  const history = await db
    .select()
    .from(longtermCompletions)
    .where(eq(longtermCompletions.taskId, taskId))
    .orderBy(longtermCompletions.completedDate);

  return history;
}

export async function getLongtermCompletionsForDate(taskId: string, date: string) {
  const completions = await db
    .select()
    .from(longtermCompletions)
    .where(
      and(
        eq(longtermCompletions.taskId, taskId),
        eq(longtermCompletions.completedDate, date)
      )
    )
    .limit(1);

  return completions[0] || null;
}

export async function postponeTasks(planId: string) {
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

  const todayStr = format(new Date(), "yyyy-MM-dd");

  // Find all incomplete daily tasks from today onwards
  const tasks = await db
    .select()
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, planId),
        eq(planTasks.taskType, "daily"),
        eq(planTasks.isCompleted, false),
        gte(planTasks.planDate, todayStr)
      )
    );

  if (tasks.length === 0) {
    return { success: true, count: 0 };
  }

  // Shift each task forward by 1 day
  for (const task of tasks) {
    const newDate = format(addDays(parseISO(task.planDate), 1), "yyyy-MM-dd");
    await db
      .update(planTasks)
      .set({ planDate: newDate, updatedAt: new Date() })
      .where(eq(planTasks.id, task.id));
  }

  revalidatePath("/");
  return { success: true, count: tasks.length };
}

export async function advanceTasks(planId: string) {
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

  const todayStr = format(new Date(), "yyyy-MM-dd");

  // Find all incomplete daily tasks from tomorrow onwards
  const tasks = await db
    .select()
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, planId),
        eq(planTasks.taskType, "daily"),
        eq(planTasks.isCompleted, false),
        gt(planTasks.planDate, todayStr)
      )
    );

  if (tasks.length === 0) {
    return { success: true, count: 0 };
  }

  // Shift each task backward by 1 day
  for (const task of tasks) {
    const newDate = format(subDays(parseISO(task.planDate), 1), "yyyy-MM-dd");
    await db
      .update(planTasks)
      .set({ planDate: newDate, updatedAt: new Date() })
      .where(eq(planTasks.id, task.id));
  }

  revalidatePath("/");
  return { success: true, count: tasks.length };
}

export async function getStreak(planId: string) {
  const user = await requireUser();

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { streak: 0, lastCompletedDate: null };
  }

  // Only count daily tasks for streak (long-term tasks have separate tracking)
  const dailyTasks = await db
    .select()
    .from(planTasks)
    .where(and(eq(planTasks.planId, planId), eq(planTasks.taskType, "daily")));

  if (dailyTasks.length === 0) {
    return { streak: 0, lastCompletedDate: null };
  }

  // Group daily tasks by date
  const tasksByDate = new Map<string, typeof dailyTasks>();
  let oldestDateStr = format(new Date(), "yyyy-MM-dd");
  for (const task of dailyTasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
    if (task.planDate < oldestDateStr) {
      oldestDateStr = task.planDate;
    }
  }

  // Calculate streak: start from today, go backwards
  let streak = 0;
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const todayTasks = tasksByDate.get(todayStr);

  // Determine if today is "pending" (has tasks but not all done)
  const todayPending = !!todayTasks && !todayTasks.every((t) => t.isCompleted);

  // Determine starting date:
  // - today fully completed → start from today
  // - today has tasks but not done (pending) → start from yesterday to compute base streak
  // - today has no tasks → start from yesterday (rest day, no break)
  let currentDate = new Date();
  if (!todayTasks || todayPending) {
    currentDate = subDays(currentDate, 1);
  }

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const dateStr = format(currentDate, "yyyy-MM-dd");

    if (dateStr < oldestDateStr) {
      break;
    }

    const dayTasks = tasksByDate.get(dateStr);

    // No daily tasks on this date — skip without breaking streak (rest day)
    if (!dayTasks) {
      currentDate = subDays(currentDate, 1);
      // Safety guard: stop looking back more than 365 days
      if (streak === 0 && format(currentDate, "yyyy-MM-dd") < format(subDays(new Date(), 365), "yyyy-MM-dd")) {
        break;
      }
      continue;
    }

    // Check if all daily tasks on this date are completed
    if (dayTasks.every((t) => t.isCompleted)) {
      streak++;
      currentDate = subDays(currentDate, 1);
    } else {
      // Incomplete day in the past → streak ends here
      break;
    }

    if (streak > 365) break;
  }

  return {
    streak,
    streakPending: todayPending,
    lastCompletedDate: streak > 0 ? format(subDays(new Date(), streak > 0 ? streak - 1 : 0), "yyyy-MM-dd") : null,
  };
}
