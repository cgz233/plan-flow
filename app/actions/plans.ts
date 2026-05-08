"use server";

import { db } from "@/db";
import { plans, planTasks } from "@/db/schema";
import { createPlanSchema, bulkCreateTasksSchema, updatePlanSchema } from "@/features/plans/schemas";
import { generateId } from "@/lib/utils";
import { requireUser } from "@/lib/auth";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";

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

  const plansWithStats = await Promise.all(
    allPlans.map(async (plan) => {
      const tasks = await db
        .select()
        .from(planTasks)
        .where(eq(planTasks.planId, plan.id));

      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.isCompleted).length;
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

  return {
    ...plan[0],
    tasks,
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
