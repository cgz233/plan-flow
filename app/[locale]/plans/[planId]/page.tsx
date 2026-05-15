import { getPlanSummary, getPlans } from "@/app/actions/plans";
import { PlanWorkspace } from "@/features/plans/components/plan-workspace";
import { getCurrentUser, SESSION_COOKIE } from "@/lib/auth";
import { resolveInitialWorkspaceLayout, WORKSPACE_LAYOUT_STORAGE_KEY } from "@/lib/workspace-layout";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

interface PlanDetailPageProps {
  params: Promise<{ planId: string; locale: string }>;
}

export default async function PlanDetailPage({ params }: PlanDetailPageProps) {
  const [{ planId, locale }, cookieStore, headerStore, user] = await Promise.all([params, cookies(), headers(), getCurrentUser()]);
  const hasSessionCookie = Boolean(cookieStore.get(SESSION_COOKIE)?.value);

  if (!user) {
    if (hasSessionCookie) {
      redirect(`/api/session/clear?redirect=${encodeURIComponent(`/${locale}/login?redirect=/plans/${planId}`)}`);
    }

    redirect(`/${locale}/login?redirect=${encodeURIComponent(`/plans/${planId}`)}`);
  }

  const plan = await getPlanSummary(planId);

  if (!plan) {
    notFound();
  }

  const plans = await getPlans();
  const layoutCookie = cookieStore.get(WORKSPACE_LAYOUT_STORAGE_KEY)?.value;
  const userAgent = headerStore.get("user-agent");
  const initialLayout = resolveInitialWorkspaceLayout(layoutCookie, userAgent);

  return <PlanWorkspace plans={plans} initialPlan={plan} initialLayout={initialLayout} />;
}
