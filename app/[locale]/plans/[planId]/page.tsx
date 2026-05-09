import { getPlanSummary, getPlans } from "@/app/actions/plans";
import { PlanWorkspace } from "@/features/plans/components/plan-workspace";
import { notFound } from "next/navigation";

interface PlanDetailPageProps {
  params: Promise<{ planId: string; locale: string }>;
}

export default async function PlanDetailPage({ params }: PlanDetailPageProps) {
  const { planId } = await params;
  const plan = await getPlanSummary(planId);

  if (!plan) {
    notFound();
  }

  const plans = await getPlans();

  return <PlanWorkspace plans={plans} initialPlan={plan} />;
}
