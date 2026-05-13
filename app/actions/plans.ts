"use server";

import { db } from "@/db";
import { plans, planTasks, longtermCompletions } from "@/db/schema";
import { createPlanSchema, bulkCreateTasksSchema, updatePlanSchema } from "@/features/plans/schemas";
import { generateId } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { eq, and, sql, gte, lte } from "drizzle-orm";
import { subDays } from "date-fns";
import { revalidatePath } from "next/cache";
import { format } from "date-fns";

export async function createPlan(formData: FormData) {
  const user = await requireUser();

  const rawData = {
    title: formData.get("title") as string,
    description: formData.get("description") as string || undefined,
    startDate: formData.get("startDate") as string,
  };

  const validated = createPlanSchema.parse(rawData);

  const planId = generateId();
  await db.insert(plans).values({
    id: planId,
    userId: user.id,
    title: validated.title,
    description: validated.description || null,
    startDate: validated.startDate,
  });

  revalidatePath("/");
  return { success: true, planId };
}

export async function createPlanWithTasks(formData: FormData) {
  const user = await requireUser();

  const title = formData.get("title") as string;
  const description = formData.get("description") as string || undefined;
  const startDate = formData.get("startDate") as string;
  const tasksJson = formData.get("tasks") as string;

  const validatedPlan = createPlanSchema.parse({ title, description, startDate });
  const tasks = JSON.parse(tasksJson) as Array<{
    title: string;
    note?: string;
    planDate: string;
    sortOrder: number;
  }>;

  const validatedTasks = bulkCreateTasksSchema.parse({
    planId: "temp",
    tasks,
  });

  const planId = generateId();
  await db.insert(plans).values({
    id: planId,
    userId: user.id,
    title: validatedPlan.title,
    description: validatedPlan.description || null,
    startDate: validatedPlan.startDate,
  });

  if (validatedTasks.tasks.length > 0) {
    await db.insert(planTasks).values(
      validatedTasks.tasks.map((task) => ({
        id: generateId(),
        planId,
        title: task.title,
        note: task.note || null,
        planDate: task.planDate,
        sortOrder: task.sortOrder,
      }))
    );
  }

  revalidatePath("/");
  return { success: true, planId };
}

export async function getPlans() {
  const user = await requireUser();
  const allPlans = await db.select().from(plans).where(eq(plans.userId, user.id));

  // Sort plans by sortOrder, then by createdAt
  allPlans.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  const plansWithStats = await Promise.all(
    allPlans.map(async (plan) => {
      const tasks = await db
        .select()
        .from(planTasks)
        .where(eq(planTasks.planId, plan.id));

      const dailyTasksOnly = tasks.filter((t) => t.taskType !== "longterm");
      const totalTasks = dailyTasksOnly.length;
      const completedTasks = dailyTasksOnly.filter((t) => t.isCompleted).length;
      const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      return {
        ...plan,
        totalTasks,
        completedTasks,
        completionRate,
      };
    })
  );

  return plansWithStats;
}

export async function getPlanById(planId: string) {
  const user = await requireUser();

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  const tasks = await db
    .select()
    .from(planTasks)
    .where(eq(planTasks.planId, planId));

  // Get all longterm completions for this plan's longterm tasks
  const longtermTaskIds = tasks.filter((t) => t.taskType === "longterm").map((t) => t.id);

  // taskId -> date -> { dailyNote }
  let longtermCompletionsMap: Record<string, Record<string, { dailyNote: string | null }>> = {};

  if (longtermTaskIds.length > 0) {
    // Only fetch completions for the visible date range (past 7 days to 30 days ahead)
    const today = new Date();
    const rangeStart = format(subDays(today, 7), "yyyy-MM-dd");
    const rangeEnd = format(new Date(today.getTime() + 30 * 86400000), "yyyy-MM-dd");

    const completions = await db
      .select()
      .from(longtermCompletions)
      .where(
        and(
          sql`${longtermCompletions.taskId} IN (${sql.join(
            longtermTaskIds.map((id) => sql`${id}`),
            sql`, `
          )})`,
          gte(longtermCompletions.completedDate, rangeStart),
          lte(longtermCompletions.completedDate, rangeEnd)
        )
      );

    for (const c of completions) {
      if (!longtermCompletionsMap[c.taskId]) {
        longtermCompletionsMap[c.taskId] = {};
      }
      longtermCompletionsMap[c.taskId][c.completedDate] = { dailyNote: c.dailyNote };
    }
  }

  return {
    ...plan[0],
    tasks,
    longtermCompletionsMap,
  };
}

export async function updatePlan(planId: string, input: { title: string; description?: string }) {
  const user = await requireUser();
  const validated = updatePlanSchema.parse(input);

  // Verify ownership
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { success: false, error: "计划不存在" };
  }

  await db
    .update(plans)
    .set({
      title: validated.title,
      description: validated.description || null,
      updatedAt: new Date(),
    })
    .where(eq(plans.id, planId));

  revalidatePath("/");
  revalidatePath(`/plans/${planId}`);
  return { success: true };
}

export async function updatePlanOrder(planIds: string[]) {
  const user = await requireUser();

  // We could verify ownership of all plans here, but simpler is to just update them
  // with a WHERE condition that includes the user id.
  for (let i = 0; i < planIds.length; i++) {
    const planId = planIds[i];
    await db
      .update(plans)
      .set({ sortOrder: i })
      .where(and(eq(plans.id, planId), eq(plans.userId, user.id)));
  }

  revalidatePath("/");
  return { success: true };
}

export async function deletePlan(planId: string) {
  const user = await requireUser();

  // Verify ownership
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) {
    return { success: false, error: "计划不存在" };
  }

  await db.delete(planTasks).where(eq(planTasks.planId, planId));
  await db.delete(plans).where(eq(plans.id, planId));
  revalidatePath("/");
  return { success: true };
}

export async function getPlanSummary(planId: string) {
  const user = await requireUser();

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  const allTasks = await db
    .select()
    .from(planTasks)
    .where(eq(planTasks.planId, planId));

  const todayStr = format(new Date(), "yyyy-MM-dd");

  // Separate daily and longterm tasks
  const dailyTasks = allTasks.filter((t) => t.taskType !== "longterm");
  const longtermTasks = allTasks.filter((t) => t.taskType === "longterm");

  // Group daily tasks by date
  const tasksByDate = new Map<string, typeof dailyTasks>();
  for (const task of dailyTasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
  }

  // Longterm tasks: only add to today's date (not expanded to all dates)
  for (const lt of longtermTasks) {
    const start = lt.startDate || lt.planDate;
    // Only show if today is within the task's date range
    if (start <= todayStr && (!lt.endDate || lt.endDate >= todayStr)) {
      const existing = tasksByDate.get(todayStr) || [];
      if (!existing.find((t) => t.id === lt.id)) {
        // Override planDate to today so it groups correctly downstream
        existing.push({ ...lt, planDate: todayStr });
        tasksByDate.set(todayStr, existing);
      }
    }
  }

  // Sort tasks within each date
  for (const [, dateTasks] of tasksByDate) {
    dateTasks.sort((a, b) => {
      if (a.taskType === "longterm" && b.taskType !== "longterm") return 1;
      if (a.taskType !== "longterm" && b.taskType === "longterm") return -1;
      return a.sortOrder - b.sortOrder;
    });
  }

  // Categorize dates
  const pastDates: string[] = [];
  const todayDates: string[] = [];
  const futureDates: string[] = [];

  for (const [date] of tasksByDate) {
    if (date < todayStr) pastDates.push(date);
    else if (date === todayStr) todayDates.push(date);
    else futureDates.push(date);
  }

  pastDates.sort();
  todayDates.sort();
  futureDates.sort();

  // Build past summaries (lightweight: just stats per date)
  const pastSummaries = pastDates.map((date) => {
    const dateTasks = tasksByDate.get(date) || [];
    const dailyOnly = dateTasks.filter((t) => t.taskType !== "longterm");
    return {
      date,
      totalTasks: dailyOnly.length,
      completedTasks: dailyOnly.filter((t) => t.isCompleted).length,
    };
  });

  // Today's tasks: full data
  const todayTasks = todayDates.flatMap((d) => tasksByDate.get(d) || []);

  // Future tasks: first 10 daily tasks across dates (no longterm)
  const FUTURE_BATCH_SIZE = 10;
  const futureTasksFull: typeof allTasks = [];
  const futureRemainingDates: string[] = [];
  let dailyCount = 0;
  let hasMore = false;

  for (const date of futureDates) {
    const dateTasks = tasksByDate.get(date) || [];
    const dailyInDate = dateTasks.filter((t) => t.taskType !== "longterm");

    if (dailyCount < FUTURE_BATCH_SIZE) {
      futureTasksFull.push(...dailyInDate);
      dailyCount += dailyInDate.length;
      if (dailyCount >= FUTURE_BATCH_SIZE) {
        hasMore = futureDates.indexOf(date) < futureDates.length - 1;
      }
    } else {
      futureRemainingDates.push(date);
    }
  }

  // Longterm completions for UI and streak calculation
  const longtermTaskIds = longtermTasks.map((t) => t.id);
  let longtermCompletionsMap: Record<string, Record<string, { dailyNote: string | null }>> = {};

  if (longtermTaskIds.length > 0) {
    const rangeStart = format(subDays(new Date(), 365), "yyyy-MM-dd");
    const rangeEnd = format(new Date(Date.now() + 30 * 86400000), "yyyy-MM-dd");

    const completions = await db
      .select()
      .from(longtermCompletions)
      .where(
        and(
          sql`${longtermCompletions.taskId} IN (${sql.join(
            longtermTaskIds.map((id) => sql`${id}`),
            sql`, `
          )})`,
          gte(longtermCompletions.completedDate, rangeStart),
          lte(longtermCompletions.completedDate, rangeEnd)
        )
      );

    for (const c of completions) {
      if (!longtermCompletionsMap[c.taskId]) {
        longtermCompletionsMap[c.taskId] = {};
      }
      longtermCompletionsMap[c.taskId][c.completedDate] = { dailyNote: c.dailyNote };
    }
  }

  const isLongtermActiveOnDate = (task: typeof longtermTasks[number], dateStr: string) => {
    const start = task.startDate || task.planDate;
    return start <= dateStr && (!task.endDate || task.endDate >= dateStr);
  };

  const isDateCompletedForStreak = (dateStr: string) => {
    const dailyTasksForDate = tasksByDate.get(dateStr)?.filter((t) => t.taskType === "daily") || [];
    const activeLongtermTasks = longtermTasks.filter((task) => isLongtermActiveOnDate(task, dateStr));

    if (dailyTasksForDate.length === 0 && activeLongtermTasks.length === 0) {
      return { hasTasks: false, isCompleted: false };
    }

    const dailyCompleted = dailyTasksForDate.every((task) => task.isCompleted);
    const longtermCompleted = activeLongtermTasks.every((task) => !!longtermCompletionsMap[task.id]?.[dateStr]);

    return {
      hasTasks: true,
      isCompleted: dailyCompleted && longtermCompleted,
    };
  };

  const todayStatus = isDateCompletedForStreak(todayStr);
  const todayPending = todayStatus.hasTasks && !todayStatus.isCompleted;

  let streak = 0;
  let currentDate = new Date();
  if (!todayStatus.hasTasks || todayPending) {
    currentDate = subDays(currentDate, 1);
  }

  let oldestRelevantDateStr = todayStr;
  for (const date of tasksByDate.keys()) {
    if (date < oldestRelevantDateStr) {
      oldestRelevantDateStr = date;
    }
  }
  for (const task of longtermTasks) {
    const start = task.startDate || task.planDate;
    if (start < oldestRelevantDateStr) {
      oldestRelevantDateStr = start;
    }
  }

  const safetyLimitDate = subDays(new Date(), 365);
  const safetyLimitStr = format(safetyLimitDate, "yyyy-MM-dd");

  while (true) {
    const dateStr = format(currentDate, "yyyy-MM-dd");

    if (dateStr < oldestRelevantDateStr || dateStr < safetyLimitStr) break;

    const dateStatus = isDateCompletedForStreak(dateStr);

    if (!dateStatus.hasTasks) {
      currentDate = subDays(currentDate, 1);
      continue;
    }

    if (dateStatus.isCompleted) {
      streak++;
      currentDate = subDays(currentDate, 1);
    } else {
      break;
    }

    if (streak > 365) break;
  }

  return {
    ...plan[0],
    pastSummaries,
    todayTasks,
    futureTasks: futureTasksFull,
    futureRemainingDates,
    hasMore,
    longtermCompletionsMap,
    streak,
    streakPending: todayPending,
  };
}

export async function getTasksByDateRange(planId: string, startDate: string, endDate: string) {
  const user = await requireUser();

  // Verify ownership
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  // Get daily tasks in range
  const tasks = await db
    .select()
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, planId),
        eq(planTasks.taskType, "daily"),
        gte(planTasks.planDate, startDate),
        lte(planTasks.planDate, endDate)
      )
    );

  // Get longterm tasks
  const longtermTasks = await db
    .select()
    .from(planTasks)
    .where(
      and(
        eq(planTasks.planId, planId),
        eq(planTasks.taskType, "longterm")
      )
    );

  // Get longterm completions for the range
  const longtermTaskIds = longtermTasks.map((t) => t.id);
  let longtermCompletionsMap: Record<string, Record<string, { dailyNote: string | null }>> = {};

  if (longtermTaskIds.length > 0) {
    const completions = await db
      .select()
      .from(longtermCompletions)
      .where(
        and(
          sql`${longtermCompletions.taskId} IN (${sql.join(
            longtermTaskIds.map((id) => sql`${id}`),
            sql`, `
          )})`,
          gte(longtermCompletions.completedDate, startDate),
          lte(longtermCompletions.completedDate, endDate)
        )
      );

    for (const c of completions) {
      if (!longtermCompletionsMap[c.taskId]) {
        longtermCompletionsMap[c.taskId] = {};
      }
      longtermCompletionsMap[c.taskId][c.completedDate] = { dailyNote: c.dailyNote };
    }
  }

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const tasksByDate = new Map<string, typeof tasks>();

  for (const task of tasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
  }

  // Add longterm tasks only to past dates where they were completed
  for (const lt of longtermTasks) {
    const start = lt.startDate || lt.planDate;
    // Check each date in the requested range
    const effectiveStart = start > startDate ? start : startDate;
    const effectiveEnd = lt.endDate && lt.endDate < endDate ? lt.endDate : endDate;

    if (effectiveStart <= effectiveEnd) {
      const current = new Date(effectiveStart + "T00:00:00");
      const endD = new Date(effectiveEnd + "T00:00:00");
      while (current <= endD) {
        const dateStr = format(current, "yyyy-MM-dd");
        // Only include longterm task on past dates where it was completed
        if (dateStr < todayStr && longtermCompletionsMap[lt.id]?.[dateStr]) {
          const existing = tasksByDate.get(dateStr) || [];
          if (!existing.find((t) => t.id === lt.id)) {
            existing.push({ ...lt, planDate: dateStr });
            tasksByDate.set(dateStr, existing);
          }
        }
        current.setDate(current.getDate() + 1);
      }
    }
  }

  // Sort tasks within each date
  for (const [, dateTasks] of tasksByDate) {
    dateTasks.sort((a, b) => {
      if (a.taskType === "longterm" && b.taskType !== "longterm") return 1;
      if (a.taskType !== "longterm" && b.taskType === "longterm") return -1;
      return a.sortOrder - b.sortOrder;
    });
  }

  // Convert map to array of { date, tasks }
  const result: Array<{ date: string; tasks: typeof tasks; longtermCompletionsMap: typeof longtermCompletionsMap }> = [];
  const sortedDates = Array.from(tasksByDate.keys()).sort();
  for (const date of sortedDates) {
    result.push({
      date,
      tasks: tasksByDate.get(date) || [],
      longtermCompletionsMap,
    });
  }

  return result;
}

export async function getAllTasksForExport(planId: string) {
  const user = await requireUser();

  // Verify ownership
  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  const tasks = await db
    .select()
    .from(planTasks)
    .where(eq(planTasks.planId, planId))
    .orderBy(planTasks.planDate, planTasks.sortOrder);

  return tasks;
}
