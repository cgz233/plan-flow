"use server";

import { and, desc, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import { endOfMonth, format, startOfMonth, subDays } from "date-fns";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { focusSessionTasks, focusSessions, plans, planTasks } from "@/db/schema";
import { focusSessionInputSchema, updateFocusSessionInputSchema } from "@/features/plans/schemas";
import { requireUser } from "@/lib/auth";
import { generateId } from "@/lib/utils";

async function verifyPlanOwnership(planId: string, userId: string) {
  const plan = await db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
    .limit(1);

  if (plan.length === 0) {
    throw new Error("计划不存在或无权操作");
  }
}

async function verifyTasksBelongToPlan(planId: string, userId: string, taskIds: string[]) {
  const uniqueTaskIds = Array.from(new Set(taskIds));
  if (uniqueTaskIds.length === 0) return uniqueTaskIds;

  const ownedTasks = await db
    .select({ id: planTasks.id })
    .from(planTasks)
    .innerJoin(plans, eq(planTasks.planId, plans.id))
    .where(
      and(
        inArray(planTasks.id, uniqueTaskIds),
        eq(planTasks.planId, planId),
        eq(plans.userId, userId)
      )
    );

  if (ownedTasks.length !== uniqueTaskIds.length) {
    throw new Error("关联任务不存在或无权操作");
  }

  return uniqueTaskIds;
}

async function verifyFocusSessionOwnership(sessionId: string, userId: string) {
  const session = await db
    .select()
    .from(focusSessions)
    .where(and(eq(focusSessions.id, sessionId), eq(focusSessions.userId, userId)))
    .limit(1);

  if (session.length === 0) {
    throw new Error("专注记录不存在或无权操作");
  }

  return session[0];
}

function serializeFocusSession(
  session: typeof focusSessions.$inferSelect,
  tasksBySession: Map<string, Array<{ id: string; title: string }>>
) {
  return {
    id: session.id,
    focusDate: session.focusDate,
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt.toISOString(),
    durationMinutes: session.durationMinutes,
    plannedMinutes: session.plannedMinutes,
    mode: session.mode,
    status: session.status,
    note: session.note,
    tasks: tasksBySession.get(session.id) || [],
  };
}

async function getTasksForSessions(sessionIds: string[]) {
  if (sessionIds.length === 0) {
    return new Map<string, Array<{ id: string; title: string }>>();
  }

  const sessionTaskRows = await db
    .select({
      sessionId: focusSessionTasks.sessionId,
      taskId: focusSessionTasks.taskId,
      title: planTasks.title,
    })
    .from(focusSessionTasks)
    .innerJoin(planTasks, eq(focusSessionTasks.taskId, planTasks.id))
    .where(inArray(focusSessionTasks.sessionId, sessionIds));

  const tasksBySession = new Map<string, Array<{ id: string; title: string }>>();
  for (const row of sessionTaskRows) {
    const existing = tasksBySession.get(row.sessionId) || [];
    existing.push({ id: row.taskId, title: row.title });
    tasksBySession.set(row.sessionId, existing);
  }

  return tasksBySession;
}

export async function createFocusSession(input: unknown) {
  const user = await requireUser();
  const validated = focusSessionInputSchema.parse(input);
  await verifyPlanOwnership(validated.planId, user.id);
  const taskIds = await verifyTasksBelongToPlan(validated.planId, user.id, validated.taskIds);

  const startedAt = new Date(validated.startedAt);
  const endedAt = new Date(validated.endedAt);
  if (endedAt <= startedAt) {
    throw new Error("结束时间必须晚于开始时间");
  }

  const sessionId = generateId();
  await db.insert(focusSessions).values({
    id: sessionId,
    userId: user.id,
    planId: validated.planId,
    focusDate: format(startedAt, "yyyy-MM-dd"),
    startedAt,
    endedAt,
    durationMinutes: validated.durationMinutes,
    plannedMinutes: validated.plannedMinutes,
    mode: validated.mode,
    status: validated.status,
    note: validated.note || null,
  });

  if (taskIds.length > 0) {
    await db.insert(focusSessionTasks).values(
      taskIds.map((taskId) => ({
        id: generateId(),
        sessionId,
        taskId,
      }))
    );
  }

  revalidatePath("/");
  revalidatePath(`/plans/${validated.planId}`);
  return { success: true, sessionId };
}

export async function updateFocusSession(sessionId: string, input: unknown) {
  const user = await requireUser();
  const session = await verifyFocusSessionOwnership(sessionId, user.id);
  const validated = updateFocusSessionInputSchema.parse(input);
  const taskIds = await verifyTasksBelongToPlan(session.planId, user.id, validated.taskIds);

  const startedAt = new Date(validated.startedAt);
  const endedAt = new Date(validated.endedAt);
  if (endedAt <= startedAt) {
    throw new Error("结束时间必须晚于开始时间");
  }

  await db
    .update(focusSessions)
    .set({
      focusDate: format(startedAt, "yyyy-MM-dd"),
      startedAt,
      endedAt,
      durationMinutes: validated.durationMinutes,
      plannedMinutes: validated.plannedMinutes,
      mode: validated.mode,
      status: validated.status,
      note: validated.note || null,
      updatedAt: new Date(),
    })
    .where(eq(focusSessions.id, sessionId));

  await db.delete(focusSessionTasks).where(eq(focusSessionTasks.sessionId, sessionId));

  if (taskIds.length > 0) {
    await db.insert(focusSessionTasks).values(
      taskIds.map((taskId) => ({
        id: generateId(),
        sessionId,
        taskId,
      }))
    );
  }

  revalidatePath("/");
  revalidatePath(`/plans/${session.planId}`);
  return { success: true };
}

export async function deleteFocusSession(sessionId: string) {
  const user = await requireUser();
  const session = await verifyFocusSessionOwnership(sessionId, user.id);

  await db.delete(focusSessionTasks).where(eq(focusSessionTasks.sessionId, sessionId));
  await db.delete(focusSessions).where(eq(focusSessions.id, sessionId));

  revalidatePath("/");
  revalidatePath(`/plans/${session.planId}`);
  return { success: true };
}

export async function getFocusOverview(planId: string) {
  const user = await requireUser();
  await verifyPlanOwnership(planId, user.id);

  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  const weekStartStr = format(subDays(today, 6), "yyyy-MM-dd");
  const monthStartStr = format(startOfMonth(today), "yyyy-MM-dd");
  const monthEndStr = format(endOfMonth(today), "yyyy-MM-dd");

  const [summaryRows, recentSessions, selectableTasks, taskFocusRows, monthRows] = await Promise.all([
    db
      .select({
        todayMinutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}) filter (where ${focusSessions.focusDate} = ${todayStr}), 0)::int`,
        weekMinutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}) filter (where ${focusSessions.focusDate} >= ${weekStartStr}), 0)::int`,
        todayCount: sql<number>`(count(*) filter (where ${focusSessions.focusDate} = ${todayStr}))::int`,
        weekCount: sql<number>`(count(*) filter (where ${focusSessions.focusDate} >= ${weekStartStr}))::int`,
      })
      .from(focusSessions)
      .where(and(eq(focusSessions.planId, planId), eq(focusSessions.userId, user.id))),
    db
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.planId, planId), eq(focusSessions.userId, user.id)))
      .orderBy(desc(focusSessions.startedAt))
      .limit(8),
    db
      .select({
        id: planTasks.id,
        title: planTasks.title,
        planDate: planTasks.planDate,
        taskType: planTasks.taskType,
        isCompleted: planTasks.isCompleted,
      })
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          sql<boolean>`(
            (${planTasks.taskType} = 'daily' and ${planTasks.planDate} = ${todayStr})
            or (
              ${planTasks.taskType} = 'longterm'
              and coalesce(${planTasks.startDate}, ${planTasks.planDate}) <= ${todayStr}
              and (${planTasks.endDate} is null or ${planTasks.endDate} >= ${todayStr})
            )
          )`
        )
      )
      .orderBy(planTasks.taskType, planTasks.sortOrder),
    db
      .select({
        taskId: focusSessionTasks.taskId,
        minutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}), 0)::int`,
      })
      .from(focusSessionTasks)
      .innerJoin(focusSessions, eq(focusSessionTasks.sessionId, focusSessions.id))
      .where(and(eq(focusSessions.planId, planId), eq(focusSessions.userId, user.id)))
      .groupBy(focusSessionTasks.taskId),
    db
      .select({
        date: focusSessions.focusDate,
        minutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.planId, planId),
          eq(focusSessions.userId, user.id),
          gte(focusSessions.focusDate, monthStartStr),
          lte(focusSessions.focusDate, monthEndStr)
        )
      )
      .groupBy(focusSessions.focusDate),
  ]);

  const sessionIds = recentSessions.map((session) => session.id);
  const tasksBySession = await getTasksForSessions(sessionIds);

  const minutesByTask = new Map(taskFocusRows.map((row) => [row.taskId, row.minutes]));
  const summary = summaryRows[0] || {
    todayMinutes: 0,
    weekMinutes: 0,
    todayCount: 0,
    weekCount: 0,
  };

  return {
    summary,
    selectableTasks: selectableTasks.map((task) => ({
      ...task,
      focusMinutes: minutesByTask.get(task.id) || 0,
    })),
    recentSessions: recentSessions.map((session) => ({
      ...serializeFocusSession(session, tasksBySession),
    })),
    monthStats: monthRows,
  };
}

export async function getFocusSessionsByDate(planId: string, date: string, options?: { limit?: number; cursor?: string }) {
  const user = await requireUser();
  await verifyPlanOwnership(planId, user.id);

  const limit = Math.min(Math.max(options?.limit || 5, 1), 20);
  const cursorDate = options?.cursor ? new Date(options.cursor) : null;

  const rows = await db
    .select()
    .from(focusSessions)
    .where(
      and(
        eq(focusSessions.planId, planId),
        eq(focusSessions.userId, user.id),
        eq(focusSessions.focusDate, date),
        cursorDate ? lt(focusSessions.startedAt, cursorDate) : sql<boolean>`true`
      )
    )
    .orderBy(desc(focusSessions.startedAt))
    .limit(limit + 1);

  const pageRows = rows.slice(0, limit);
  const tasksBySession = await getTasksForSessions(pageRows.map((session) => session.id));
  const nextCursor = rows.length > limit
    ? pageRows[pageRows.length - 1]?.startedAt.toISOString() || null
    : null;

  return {
    sessions: pageRows.map((session) => serializeFocusSession(session, tasksBySession)),
    nextCursor,
  };
}

export async function getFocusMonthStats(planId: string, year: number, month: number) {
  const user = await requireUser();
  await verifyPlanOwnership(planId, user.id);

  const safeMonth = Math.min(Math.max(month, 1), 12);
  const start = new Date(year, safeMonth - 1, 1);
  const end = endOfMonth(start);
  const startStr = format(start, "yyyy-MM-dd");
  const endStr = format(end, "yyyy-MM-dd");

  return db
    .select({
      date: focusSessions.focusDate,
      minutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(focusSessions)
    .where(
      and(
        eq(focusSessions.planId, planId),
        eq(focusSessions.userId, user.id),
        gte(focusSessions.focusDate, startStr),
        lte(focusSessions.focusDate, endStr)
      )
    )
    .groupBy(focusSessions.focusDate);
}

export async function getFocusSessionsForTaskDate(taskId: string, date: string, options?: { limit?: number }) {
  const user = await requireUser();
  const limit = Math.min(Math.max(options?.limit || 8, 1), 20);

  const taskRows = await db
    .select({
      id: planTasks.id,
      planId: planTasks.planId,
    })
    .from(planTasks)
    .innerJoin(plans, eq(planTasks.planId, plans.id))
    .where(and(eq(planTasks.id, taskId), eq(plans.userId, user.id)))
    .limit(1);

  if (taskRows.length === 0) {
    throw new Error("任务不存在或无权操作");
  }

  const [summaryRows, sessions] = await Promise.all([
    db
      .select({
        totalMinutes: sql<number>`coalesce(sum(${focusSessions.durationMinutes}), 0)::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(focusSessionTasks)
      .innerJoin(focusSessions, eq(focusSessionTasks.sessionId, focusSessions.id))
      .where(
        and(
          eq(focusSessionTasks.taskId, taskId),
          eq(focusSessions.planId, taskRows[0].planId),
          eq(focusSessions.userId, user.id),
          eq(focusSessions.focusDate, date)
        )
      ),
    db
      .select()
      .from(focusSessionTasks)
      .innerJoin(focusSessions, eq(focusSessionTasks.sessionId, focusSessions.id))
      .where(
        and(
          eq(focusSessionTasks.taskId, taskId),
          eq(focusSessions.planId, taskRows[0].planId),
          eq(focusSessions.userId, user.id),
          eq(focusSessions.focusDate, date)
        )
      )
      .orderBy(desc(focusSessions.startedAt))
      .limit(limit),
  ]);

  const sessionRows = sessions.map((row) => row.focus_sessions);
  const tasksBySession = await getTasksForSessions(sessionRows.map((session) => session.id));

  return {
    totalMinutes: summaryRows[0]?.totalMinutes || 0,
    count: summaryRows[0]?.count || 0,
    sessions: sessionRows.map((session) => serializeFocusSession(session, tasksBySession)),
  };
}
