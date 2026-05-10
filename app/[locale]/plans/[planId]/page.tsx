import { getPlanSummary, getPlans } from "@/app/actions/plans";
import { PlanWorkspace } from "@/features/plans/components/plan-workspace";
import { resolveWorkspaceLayout, WORKSPACE_LAYOUT_STORAGE_KEY } from "@/lib/workspace-layout";
import { cookies } from "next/headers";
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
  const cookieStore = await cookies();
  const layoutCookie = cookieStore.get(WORKSPACE_LAYOUT_STORAGE_KEY)?.value;
  const initialLayout = resolveWorkspaceLayout(layoutCookie);

  return <PlanWorkspace plans={plans} initialPlan={plan} initialLayout={initialLayout} />;
}
