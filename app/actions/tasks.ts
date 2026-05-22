"use server";

import { db } from "@/db";
import { focusSessionTasks, planTasks, plans, longtermCompletions } from "@/db/schema";
import {
  updateTaskProgressSchema,
  toggleTaskCompleteSchema,
  createTaskSchema,
  updateTaskSchema,
  moveTaskDateSchema,
  moveTaskToDateSchema,
  completeLongtermTaskSchema,
} from "@/features/plans/schemas";
import { generateId } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { getPlanSummary } from "@/app/actions/plans";
import { eq, and, gte, gt, lte, isNull, or, sql, inArray } from "drizzle-orm";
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

  const maxSortOrderResult = await db
    .select({
      maxSortOrder: sql<number | null>`max(${planTasks.sortOrder})`.as("maxSortOrder"),
    })
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, task.planId),
        eq(planTasks.planDate, newDateStr)
      )
    );

  const maxSortOrder = maxSortOrderResult[0]?.maxSortOrder ?? -1;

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

  await db.delete(focusSessionTasks).where(eq(focusSessionTasks.taskId, taskId));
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

  const importedDates = Array.from(new Set(tasks.map((task) => task.planDate)));
  const existingSortOrders = await db
    .select({
      planDate: planTasks.planDate,
      maxSortOrder: sql<number | null>`max(${planTasks.sortOrder})`.as("maxSortOrder"),
    })
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, planId),
        inArray(planTasks.planDate, importedDates)
      )
    )
    .groupBy(planTasks.planDate);

  const maxSortByDate = new Map(
    existingSortOrders.map((row) => [row.planDate, row.maxSortOrder ?? -1])
  );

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

  if (taskIds.length === 0) {
    return { success: true };
  }

  const ownedTasks = await db
    .select({ id: planTasks.id })
    .from(planTasks)
    .innerJoin(plans, eq(planTasks.planId, plans.id))
    .where(and(inArray(planTasks.id, taskIds), eq(plans.userId, user.id)));

  const ownedTaskIds = taskIds.filter((taskId) => ownedTasks.some((task) => task.id === taskId));
  if (ownedTaskIds.length === 0) {
    return { success: true };
  }

  const sortOrderCases = ownedTaskIds.map((taskId, index) =>
    sql`WHEN ${taskId} THEN ${index}`
  );

  await db.execute(sql`
    UPDATE plan_tasks
    SET sort_order = CASE id
      ${sql.join(sortOrderCases, sql` `)}
      ELSE sort_order
    END,
    updated_at = NOW()
    WHERE id IN (${sql.join(ownedTaskIds.map((taskId) => sql`${taskId}`), sql`, `)})
  `);

  revalidatePath("/");
  return { success: true };
}

export async function moveTaskToDate(input: {
  taskId: string;
  targetDate: string;
  targetTaskIds: string[];
  sourceTaskIds?: string[];
}) {
  const user = await requireUser();
  const validated = moveTaskToDateSchema.parse(input);

  const taskData = await verifyTaskOwnership(validated.taskId, user.id);
  const task = taskData.plan_tasks;

  if (task.taskType !== "daily") {
    throw new Error("只有每日任务支持拖拽移动日期");
  }

  const targetTaskIds = Array.from(new Set(validated.targetTaskIds));
  const sourceTaskIds = Array.from(new Set(validated.sourceTaskIds || []));
  const idsToVerify = Array.from(new Set([validated.taskId, ...targetTaskIds, ...sourceTaskIds]));

  const ownedTasks = await db
    .select({
      id: planTasks.id,
      planId: planTasks.planId,
      taskType: planTasks.taskType,
    })
    .from(planTasks)
    .innerJoin(plans, eq(planTasks.planId, plans.id))
    .where(and(inArray(planTasks.id, idsToVerify), eq(plans.userId, user.id)));

  const ownedTaskMap = new Map(ownedTasks.map((ownedTask) => [ownedTask.id, ownedTask]));
  const allIdsAreOwnedByPlan = idsToVerify.every((taskId) => {
    const ownedTask = ownedTaskMap.get(taskId);
    return ownedTask && ownedTask.planId === task.planId;
  });

  if (!allIdsAreOwnedByPlan) {
    throw new Error("任务不存在或无权操作");
  }

  const movedTargetIds = targetTaskIds.includes(validated.taskId)
    ? targetTaskIds
    : [...targetTaskIds, validated.taskId];

  const targetSortOrderCases = movedTargetIds.map((taskId, index) =>
    sql`WHEN ${taskId} THEN ${index}`
  );

  await db.execute(sql`
    UPDATE plan_tasks
    SET plan_date = CASE
        WHEN id = ${validated.taskId} THEN ${validated.targetDate}
        ELSE plan_date
      END,
      sort_order = CASE id
        ${sql.join(targetSortOrderCases, sql` `)}
        ELSE sort_order
      END,
      updated_at = NOW()
    WHERE id IN (${sql.join(movedTargetIds.map((taskId) => sql`${taskId}`), sql`, `)})
      AND plan_id = ${task.planId}
      AND task_type = 'daily'
  `);

  if (sourceTaskIds.length > 0) {
    const sourceSortOrderCases = sourceTaskIds.map((taskId, index) =>
      sql`WHEN ${taskId} THEN ${index}`
    );

    await db.execute(sql`
      UPDATE plan_tasks
      SET sort_order = CASE id
        ${sql.join(sourceSortOrderCases, sql` `)}
        ELSE sort_order
      END,
      updated_at = NOW()
      WHERE id IN (${sql.join(sourceTaskIds.map((taskId) => sql`${taskId}`), sql`, `)})
        AND plan_id = ${task.planId}
        AND task_type = 'daily'
    `);
  }

  revalidatePath("/");
  return { success: true, newDate: validated.targetDate };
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

  const result = await db.execute(sql`
    UPDATE plan_tasks
    SET plan_date = to_char(to_date(plan_date, 'YYYY-MM-DD') + interval '1 day', 'YYYY-MM-DD'),
        updated_at = NOW()
    WHERE plan_id = ${planId}
      AND task_type = 'daily'
      AND is_completed = false
      AND plan_date >= ${todayStr}
    RETURNING id
  `);

  revalidatePath("/");
  return { success: true, count: result.rows.length };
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

  const result = await db.execute(sql`
    UPDATE plan_tasks
    SET plan_date = to_char(to_date(plan_date, 'YYYY-MM-DD') - interval '1 day', 'YYYY-MM-DD'),
        updated_at = NOW()
    WHERE plan_id = ${planId}
      AND task_type = 'daily'
      AND is_completed = false
      AND plan_date > ${todayStr}
    RETURNING id
  `);

  revalidatePath("/");
  return { success: true, count: result.rows.length };
}

export async function getStreak(planId: string) {
  const summary = await getPlanSummary(planId);

  if (!summary) {
    return { streak: 0, lastCompletedDate: null };
  }

  return {
    streak: summary.streak,
    streakPending: summary.streakPending,
    lastCompletedDate: summary.lastCompletedDate ?? null,
  };
}
