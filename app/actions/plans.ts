"use server";

import { db } from "@/db";
import { focusSessionTasks, focusSessions, plans, planTasks, longtermCompletions } from "@/db/schema";
import { createPlanSchema, bulkCreateTasksSchema, updatePlanSchema } from "@/features/plans/schemas";
import { generateId } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { eq, and, sql, gte, lte, gt, lt, or, isNull, inArray } from "drizzle-orm";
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

  const taskStats = db
    .select({
      planId: planTasks.planId,
      totalTasks: sql<number>`(count(*) filter (where ${planTasks.taskType} <> 'longterm'))::int`.as("totalTasks"),
      completedTasks: sql<number>`(count(*) filter (where ${planTasks.taskType} <> 'longterm' and ${planTasks.isCompleted} = true))::int`.as("completedTasks"),
      totalProgress: sql<number>`coalesce(sum(${planTasks.progress}) filter (where ${planTasks.taskType} <> 'longterm'), 0)::int`.as("totalProgress"),
    })
    .from(planTasks)
    .groupBy(planTasks.planId)
    .as("task_stats");

  const plansWithStats = await db
    .select({
      id: plans.id,
      userId: plans.userId,
      title: plans.title,
      description: plans.description,
      startDate: plans.startDate,
      sortOrder: plans.sortOrder,
      createdAt: plans.createdAt,
      updatedAt: plans.updatedAt,
      totalTasks: sql<number>`coalesce(${taskStats.totalTasks}, 0)`,
      completedTasks: sql<number>`coalesce(${taskStats.completedTasks}, 0)`,
      totalProgress: sql<number>`coalesce(${taskStats.totalProgress}, 0)`,
    })
    .from(plans)
    .leftJoin(taskStats, eq(plans.id, taskStats.planId))
    .where(eq(plans.userId, user.id))
    .orderBy(plans.sortOrder, plans.createdAt);

  return plansWithStats.map((plan) => ({
    ...plan,
    completionRate: plan.totalTasks > 0 ? Math.round(plan.totalProgress / plan.totalTasks) : 0,
  }));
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

  const sessionRows = await db
    .select({ id: focusSessions.id })
    .from(focusSessions)
    .where(eq(focusSessions.planId, planId));

  if (sessionRows.length > 0) {
    await db
      .delete(focusSessionTasks)
      .where(inArray(focusSessionTasks.sessionId, sessionRows.map((session) => session.id)));
  }
  await db.delete(focusSessions).where(eq(focusSessions.planId, planId));
  await db.delete(planTasks).where(eq(planTasks.planId, planId));
  await db.delete(plans).where(eq(plans.id, planId));
  revalidatePath("/");
  return { success: true };
}

function isLongtermActiveOnDate(
  task: { planDate: string; startDate: string | null; endDate: string | null },
  dateStr: string
) {
  const start = task.startDate || task.planDate;
  return start <= dateStr && (!task.endDate || task.endDate >= dateStr);
}

function sortTasksForDisplay<T extends { taskType: string; sortOrder: number }>(tasks: T[]) {
  return [...tasks].sort((a, b) => {
    if (a.taskType === "longterm" && b.taskType !== "longterm") return 1;
    if (a.taskType !== "longterm" && b.taskType === "longterm") return -1;
    return a.sortOrder - b.sortOrder;
  });
}

async function attachFocusMinutesToTasks<T extends { id: string; planDate: string }>(
  planId: string,
  userId: string,
  tasks: T[]
) {
  if (tasks.length === 0) return tasks;

  const taskIds = Array.from(new Set(tasks.map((task) => task.id)));
  const dates = Array.from(new Set(tasks.map((task) => task.planDate)));

  const rows = await db
    .select({
      taskId: focusSessionTasks.taskId,
      focusDate: focusSessions.focusDate,
      minutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}), 0)::int`,
    })
    .from(focusSessionTasks)
    .innerJoin(focusSessions, eq(focusSessionTasks.sessionId, focusSessions.id))
    .where(
      and(
        eq(focusSessions.planId, planId),
        eq(focusSessions.userId, userId),
        inArray(focusSessionTasks.taskId, taskIds),
        inArray(focusSessions.focusDate, dates)
      )
    )
    .groupBy(focusSessionTasks.taskId, focusSessions.focusDate);

  const minutesByTaskDate = new Map(
    rows.map((row) => [`${row.taskId}:${row.focusDate}`, row.minutes])
  );

  return tasks.map((task) => ({
    ...task,
    focusMinutes: minutesByTaskDate.get(`${task.id}:${task.planDate}`) || 0,
  }));
}

function buildLongtermCompletionsMap(
  completions: Array<{ taskId: string; completedDate: string; dailyNote: string | null }>
) {
  const map: Record<string, Record<string, { dailyNote: string | null }>> = {};

  for (const completion of completions) {
    if (!map[completion.taskId]) {
      map[completion.taskId] = {};
    }
    map[completion.taskId][completion.completedDate] = { dailyNote: completion.dailyNote };
  }

  return map;
}

async function getLongtermCompletionsForRange(taskIds: string[], startDate: string, endDate: string) {
  if (taskIds.length === 0) {
    return [] as Array<{ taskId: string; completedDate: string; dailyNote: string | null }>;
  }

  return db
    .select({
      taskId: longtermCompletions.taskId,
      completedDate: longtermCompletions.completedDate,
      dailyNote: longtermCompletions.dailyNote,
    })
    .from(longtermCompletions)
    .where(
      and(
        inArray(longtermCompletions.taskId, taskIds),
        gte(longtermCompletions.completedDate, startDate),
        lte(longtermCompletions.completedDate, endDate)
      )
    );
}

function calculateStreak(
  dailyRows: Array<{ planDate: string; totalTasks: number; completedTasks: number }>,
  longtermTasks: Array<{ id: string; planDate: string; startDate: string | null; endDate: string | null }>,
  longtermCompletionsMap: Record<string, Record<string, { dailyNote: string | null }>>,
  today: Date
) {
  const todayStr = format(today, "yyyy-MM-dd");
  const safetyLimitStr = format(subDays(today, 365), "yyyy-MM-dd");
  const dailyStatusByDate = new Map(dailyRows.map((row) => [row.planDate, row]));

  let oldestRelevantDateStr = todayStr;
  for (const row of dailyRows) {
    if (row.planDate < oldestRelevantDateStr) {
      oldestRelevantDateStr = row.planDate;
    }
  }
  for (const task of longtermTasks) {
    const start = task.startDate || task.planDate;
    if (start < oldestRelevantDateStr) {
      oldestRelevantDateStr = start;
    }
  }

  const getDateStatus = (dateStr: string) => {
    const dailyStatus = dailyStatusByDate.get(dateStr);
    const activeLongtermTasks = longtermTasks.filter((task) => isLongtermActiveOnDate(task, dateStr));

    if (!dailyStatus && activeLongtermTasks.length === 0) {
      return { hasTasks: false, isCompleted: false };
    }

    const dailyCompleted = !dailyStatus || dailyStatus.completedTasks === dailyStatus.totalTasks;
    const longtermCompleted = activeLongtermTasks.every((task) => !!longtermCompletionsMap[task.id]?.[dateStr]);

    return {
      hasTasks: true,
      isCompleted: dailyCompleted && longtermCompleted,
    };
  };

  const todayStatus = getDateStatus(todayStr);
  const todayPending = todayStatus.hasTasks && !todayStatus.isCompleted;

  let streak = 0;
  let lastCompletedDate: string | null = null;
  let currentDate = todayPending || !todayStatus.hasTasks ? subDays(today, 1) : new Date(today);

  while (true) {
    const dateStr = format(currentDate, "yyyy-MM-dd");

    if (dateStr < oldestRelevantDateStr || dateStr < safetyLimitStr) {
      break;
    }

    const dateStatus = getDateStatus(dateStr);
    if (!dateStatus.hasTasks || !dateStatus.isCompleted) {
      break;
    }

    streak++;
    if (!lastCompletedDate) {
      lastCompletedDate = dateStr;
    }
    currentDate = subDays(currentDate, 1);

    if (streak > 365) {
      break;
    }
  }

  return {
    streak,
    streakPending: todayPending,
    lastCompletedDate,
  };
}

export async function getPlanSummary(planId: string) {
  const user = await requireUser();

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  const safetyLimitStr = format(subDays(today, 365), "yyyy-MM-dd");
  const visibleRangeEnd = format(new Date(today.getTime() + 30 * 86400000), "yyyy-MM-dd");
  const FUTURE_BATCH_SIZE = 10;

  const [pastSummaryRows, todayDailyTasks, todayLongtermTasks, futureDateCounts, streakDailyRows, streakLongtermTasks] = await Promise.all([
    db
      .select({
        date: planTasks.planDate,
        totalTasks: sql<number>`count(*)::int`.as("totalTasks"),
        completedTasks: sql<number>`(count(*) filter (where ${planTasks.isCompleted} = true))::int`.as("completedTasks"),
        totalProgress: sql<number>`coalesce(sum(${planTasks.progress}), 0)::int`.as("totalProgress"),
      })
      .from(planTasks)
      .where(and(eq(planTasks.planId, planId), eq(planTasks.taskType, "daily"), lt(planTasks.planDate, todayStr)))
      .groupBy(planTasks.planDate)
      .orderBy(planTasks.planDate),
    db
      .select()
      .from(planTasks)
      .where(and(eq(planTasks.planId, planId), eq(planTasks.taskType, "daily"), eq(planTasks.planDate, todayStr)))
      .orderBy(planTasks.sortOrder),
    db
      .select()
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "longterm"),
          sql<boolean>`coalesce(${planTasks.startDate}, ${planTasks.planDate}) <= ${todayStr}`,
          or(isNull(planTasks.endDate), gte(planTasks.endDate, todayStr))
        )
      )
      .orderBy(planTasks.sortOrder),
    db
      .select({
        date: planTasks.planDate,
        taskCount: sql<number>`count(*)::int`.as("taskCount"),
      })
      .from(planTasks)
      .where(and(eq(planTasks.planId, planId), eq(planTasks.taskType, "daily"), gt(planTasks.planDate, todayStr)))
      .groupBy(planTasks.planDate)
      .orderBy(planTasks.planDate),
    db
      .select({
        planDate: planTasks.planDate,
        totalTasks: sql<number>`count(*)::int`.as("totalTasks"),
        completedTasks: sql<number>`(count(*) filter (where ${planTasks.isCompleted} = true))::int`.as("completedTasks"),
        totalProgress: sql<number>`coalesce(sum(${planTasks.progress}), 0)::int`.as("totalProgress"),
      })
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "daily"),
          gte(planTasks.planDate, safetyLimitStr),
          lte(planTasks.planDate, todayStr)
        )
      )
      .groupBy(planTasks.planDate),
    db
      .select({
        id: planTasks.id,
        planDate: planTasks.planDate,
        startDate: planTasks.startDate,
        endDate: planTasks.endDate,
      })
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "longterm"),
          sql<boolean>`coalesce(${planTasks.startDate}, ${planTasks.planDate}) <= ${todayStr}`,
          or(isNull(planTasks.endDate), gte(planTasks.endDate, safetyLimitStr))
        )
      ),
  ]);

  const initialFutureDates: string[] = [];
  const futureRemainingDates: string[] = [];
  let futureTaskCount = 0;

  for (const row of futureDateCounts) {
    if (futureTaskCount < FUTURE_BATCH_SIZE) {
      initialFutureDates.push(row.date);
      futureTaskCount += row.taskCount;
    } else {
      futureRemainingDates.push(row.date);
    }
  }

  const [futureTasks, longtermCompletions] = await Promise.all([
    initialFutureDates.length > 0
      ? db
          .select()
          .from(planTasks)
          .where(
            and(
              eq(planTasks.planId, planId),
              eq(planTasks.taskType, "daily"),
              inArray(planTasks.planDate, initialFutureDates)
            )
          )
          .orderBy(planTasks.planDate, planTasks.sortOrder)
      : Promise.resolve([]),
    getLongtermCompletionsForRange(
      Array.from(new Set([...todayLongtermTasks.map((task) => task.id), ...streakLongtermTasks.map((task) => task.id)])),
      safetyLimitStr,
      visibleRangeEnd
    ),
  ]);

  const longtermCompletionsMap = buildLongtermCompletionsMap(longtermCompletions);
  const todayTasks = await attachFocusMinutesToTasks(planId, user.id, sortTasksForDisplay([
    ...todayDailyTasks,
    ...todayLongtermTasks.map((task) => ({ ...task, planDate: todayStr })),
  ]));
  const futureTasksWithFocus = await attachFocusMinutesToTasks(planId, user.id, futureTasks);
  const streakData = calculateStreak(streakDailyRows, streakLongtermTasks, longtermCompletionsMap, today);

  return {
    ...plan[0],
    pastSummaries: pastSummaryRows,
    todayTasks,
    futureTasks: futureTasksWithFocus,
    futureRemainingDates,
    hasMore: futureRemainingDates.length > 0,
    longtermCompletionsMap,
    streak: streakData.streak,
    streakPending: streakData.streakPending,
    lastCompletedDate: streakData.lastCompletedDate,
  };
}

export async function getTasksByDateRange(planId: string, startDate: string, endDate: string) {
  const user = await requireUser();

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  const [dailyTasks, overlappingLongtermTasks] = await Promise.all([
    db
      .select()
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "daily"),
          gte(planTasks.planDate, startDate),
          lte(planTasks.planDate, endDate)
        )
      )
      .orderBy(planTasks.planDate, planTasks.sortOrder),
    db
      .select()
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "longterm"),
          sql<boolean>`coalesce(${planTasks.startDate}, ${planTasks.planDate}) <= ${endDate}`,
          or(isNull(planTasks.endDate), gte(planTasks.endDate, startDate))
        )
      ),
  ]);

  const completions = await getLongtermCompletionsForRange(
    overlappingLongtermTasks.map((task) => task.id),
    startDate,
    endDate
  );
  const longtermCompletionsMap = buildLongtermCompletionsMap(completions);
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const tasksByDate = new Map<string, typeof dailyTasks>();

  for (const task of dailyTasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
  }

  const longtermTasksById = new Map(overlappingLongtermTasks.map((task) => [task.id, task]));
  for (const completion of completions) {
    if (completion.completedDate >= todayStr) {
      continue;
    }

    const task = longtermTasksById.get(completion.taskId);
    if (!task || !isLongtermActiveOnDate(task, completion.completedDate)) {
      continue;
    }

    const existing = tasksByDate.get(completion.completedDate) || [];
    if (!existing.find((item) => item.id === task.id)) {
      existing.push({ ...task, planDate: completion.completedDate });
      tasksByDate.set(completion.completedDate, existing);
    }
  }

  const groups = await Promise.all(Array.from(tasksByDate.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(async ([date, tasks]) => ({
      date,
      tasks: await attachFocusMinutesToTasks(planId, user.id, sortTasksForDisplay(tasks)),
    })));

  return {
    groups,
    longtermCompletionsMap,
  };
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

export async function getMonthlyStats(planId: string, year: number, month: number) {
  const user = await requireUser();

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, user.id)))
    .limit(1);

  if (plan.length === 0) return null;

  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0);

  const startStr = format(startDate, "yyyy-MM-dd");
  const endStr = format(endDate, "yyyy-MM-dd");

  const [dailyTasks, overlappingLongtermTasks] = await Promise.all([
    db
      .select({
        date: planTasks.planDate,
        totalTasks: sql<number>`count(*)::int`.as("totalTasks"),
        completedTasks: sql<number>`(count(*) filter (where ${planTasks.isCompleted} = true))::int`.as("completedTasks"),
        totalProgress: sql<number>`coalesce(sum(${planTasks.progress}), 0)::int`.as("totalProgress"),
      })
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "daily"),
          gte(planTasks.planDate, startStr),
          lte(planTasks.planDate, endStr)
        )
      )
      .groupBy(planTasks.planDate)
      .orderBy(planTasks.planDate),
    db
      .select({
        id: planTasks.id,
        planDate: planTasks.planDate,
        startDate: planTasks.startDate,
        endDate: planTasks.endDate,
      })
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "longterm"),
          sql<boolean>`coalesce(${planTasks.startDate}, ${planTasks.planDate}) <= ${endStr}`,
          or(isNull(planTasks.endDate), gte(planTasks.endDate, startStr))
        )
      ),
  ]);

  const completions = await getLongtermCompletionsForRange(
    overlappingLongtermTasks.map((task) => task.id),
    startStr,
    endStr
  );

  const statsMap = new Map<string, { total: number; completed: number; progress: number }>();

  // Fill in daily tasks
  for (const row of dailyTasks) {
    statsMap.set(row.date, { total: row.totalTasks, completed: row.completedTasks, progress: row.totalProgress });
  }

  // Iterate over each day of the month to evaluate longterm tasks
  for (let d = 1; d <= endDate.getDate(); d++) {
    const dateStr = format(new Date(year, month - 1, d), "yyyy-MM-dd");
    let dailyTotal = statsMap.get(dateStr)?.total || 0;
    let dailyCompleted = statsMap.get(dateStr)?.completed || 0;
    let dailyProgress = statsMap.get(dateStr)?.progress || 0;

    for (const task of overlappingLongtermTasks) {
      if (isLongtermActiveOnDate(task, dateStr)) {
        dailyTotal++;
        const isCompleted = completions.some(
          (c) => c.taskId === task.id && c.completedDate === dateStr
        );
        if (isCompleted) {
          dailyCompleted++;
          dailyProgress += 100;
        }
      }
    }

    if (dailyTotal > 0) {
      statsMap.set(dateStr, { total: dailyTotal, completed: dailyCompleted, progress: dailyProgress });
    }
  }

  const result = Array.from(statsMap.entries())
    .map(([date, stats]) => ({
      date,
      totalTasks: stats.total,
      completedTasks: stats.completed,
      totalProgress: stats.progress,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return result;
}
