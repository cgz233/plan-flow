import { db } from "@/db";
import { longtermCompletions, plans, planTasks } from "@/db/schema";
import { and, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { addDays, format, subDays } from "date-fns";

export async function buildPlanAgentContext(planId: string, userId: string, mode: "plan" | "breakdown" | "procrastination" | "review" = "plan") {
  const today = new Date();
  const todayStr = format(today, "yyyy-MM-dd");
  
  let pastDays = 3;
  let futureDays = 14;
  let futureLimit = 40;
  
  if (mode === "breakdown" || mode === "procrastination") {
    pastDays = 1;
    futureDays = 30;
    futureLimit = 60;
  } else if (mode === "review") {
    pastDays = 14;
    futureDays = 3;
    futureLimit = 20;
  }

  const pastStart = format(subDays(today, pastDays), "yyyy-MM-dd");
  const futureEnd = format(addDays(today, futureDays), "yyyy-MM-dd");

  const plan = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
    .limit(1);

  if (plan.length === 0) {
    return null;
  }

  const pastRowsQuery = pastDays > 0 
    ? db
      .select({
        planDate: planTasks.planDate,
        totalTasks: sql<number>`count(*)::int`,
        completedTasks: sql<number>`(count(*) filter (where ${planTasks.isCompleted} = true))::int`,
        totalProgress: sql<number>`coalesce(sum(${planTasks.progress}), 0)::int`,
      })
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "daily"),
          gte(planTasks.planDate, pastStart),
          lt(planTasks.planDate, todayStr)
        )
      )
      .groupBy(planTasks.planDate)
      .orderBy(planTasks.planDate)
    : Promise.resolve([]);

  const [pastRows, todayRows, futureRows, activeLongtermRows] = await Promise.all([
    pastRowsQuery,
    db
      .select()
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "daily"),
          eq(planTasks.planDate, todayStr)
        )
      )
      .orderBy(planTasks.sortOrder),
    db
      .select()
      .from(planTasks)
      .where(
        and(
          eq(planTasks.planId, planId),
          eq(planTasks.taskType, "daily"),
          gt(planTasks.planDate, todayStr),
          lte(planTasks.planDate, futureEnd)
        )
      )
      .orderBy(planTasks.planDate, planTasks.sortOrder)
      .limit(futureLimit),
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
  ]);

  const longtermTaskIds = activeLongtermRows.map((task) => task.id);
  const todayCompletions = longtermTaskIds.length > 0
    ? await db
        .select({
          taskId: longtermCompletions.taskId,
          dailyNote: longtermCompletions.dailyNote,
        })
        .from(longtermCompletions)
        .where(
          and(
            inArray(longtermCompletions.taskId, longtermTaskIds),
            eq(longtermCompletions.completedDate, todayStr)
          )
        )
    : [];

  const completedLongtermIds = new Set(todayCompletions.map((item) => item.taskId));

  const truncateNote = (note: string | null) => {
    if (!note) return null;
    return note.length > 150 ? note.slice(0, 150) + "..." : note;
  };

  return {
    today: todayStr,
    plan: {
      id: plan[0].id,
      title: plan[0].title,
      description: plan[0].description,
      startDate: plan[0].startDate,
    },
    recentPast: pastRows.map((row) => ({
      date: row.planDate,
      totalTasks: row.totalTasks,
      completedTasks: row.completedTasks,
      averageProgress: row.totalTasks > 0 ? Math.round(row.totalProgress / row.totalTasks) : 0,
    })),
    todayTasks: todayRows.map((task) => ({
      id: task.id,
      title: task.title,
      note: truncateNote(task.note),
      progress: task.progress,
      isCompleted: task.isCompleted,
      sortOrder: task.sortOrder,
    })),
    activeLongtermTasks: activeLongtermRows.map((task) => ({
      id: task.id,
      title: task.title,
      note: truncateNote(task.note),
      startDate: task.startDate || task.planDate,
      endDate: task.endDate,
      completedToday: completedLongtermIds.has(task.id),
    })),
    upcomingTasks: futureRows.map((task) => ({
      id: task.id,
      title: task.title,
      note: truncateNote(task.note),
      planDate: task.planDate,
      progress: task.progress,
      isCompleted: task.isCompleted,
    })),
  };
}
