import { getPlans, getPlanSummary } from "@/app/actions/plans";
import { getCurrentUser, SESSION_COOKIE } from "@/lib/auth";
import { PlanWorkspace } from "@/features/plans/components/plan-workspace";
import { Button } from "@/components/ui/button";
import { ListTodo, Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { resolveInitialWorkspaceLayout, WORKSPACE_LAYOUT_STORAGE_KEY } from "@/lib/workspace-layout";

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ locale }, cookieStore, user] = await Promise.all([params, cookies(), getCurrentUser()]);
  const hasSessionCookie = Boolean(cookieStore.get(SESSION_COOKIE)?.value);

  if (!user && hasSessionCookie) {
    redirect(`/api/session/clear?redirect=${encodeURIComponent(`/${locale}`)}`);
  }

  const t = await getTranslations("landing");
  const tPlan = await getTranslations("plan");
  const tCommon = await getTranslations("common");

  if (!user) {
    return (
      <div className="min-h-[calc(100vh-8rem)]">
        {/* Hero */}
        <section className="flex flex-col items-center text-center pt-20 sm:pt-32 pb-20 sm:pb-28">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary text-xs font-medium px-3 py-1 mb-8">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
            </span>
            {t("tagline")}
          </span>
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6 leading-[1.1]">
            {t("heroTitle")}
            <br />
            <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
              {t("heroHighlight")}
            </span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-xl mb-10 leading-relaxed">
            {t("heroDesc")}
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button size="lg" className="rounded-full px-8 text-base h-12 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 hover:scale-105" asChild>
              <Link href="/register">{t("freeRegister")}</Link>
            </Button>
            <Button size="lg" variant="outline" className="rounded-full px-8 text-base h-12 transition-all duration-300 hover:scale-105" asChild>
              <Link href="/login">{t("login")}</Link>
            </Button>
          </div>
        </section>

        {/* Divider */}
        <div className="w-full border-t" />

        {/* Features */}
        <section className="max-w-3xl mx-auto py-20 sm:py-28 px-4">
          <h2 className="text-sm font-medium text-muted-foreground tracking-widest uppercase mb-14 text-center">
            {t("features")}
          </h2>
          <div className="space-y-0 divide-y">
            {[
              { num: "01", title: t("feature01Title"), desc: t("feature01Desc") },
              { num: "02", title: t("feature02Title"), desc: t("feature02Desc") },
              { num: "03", title: t("feature03Title"), desc: t("feature03Desc") },
              { num: "04", title: t("feature04Title"), desc: t("feature04Desc") },
              { num: "05", title: t("feature05Title"), desc: t("feature05Desc") },
              { num: "06", title: t("feature06Title"), desc: t("feature06Desc") },
            ].map((f) => (
              <div
                key={f.num}
                className="group flex items-start gap-6 sm:gap-10 py-7 sm:py-8 px-5 sm:px-8 -mx-5 sm:-mx-8 rounded-xl transition-all duration-300 hover:bg-card hover:shadow-lg hover:shadow-black/5"
              >
                <span className="text-sm text-muted-foreground/50 font-mono font-medium shrink-0 pt-0.5">
                  {f.num}
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-semibold mb-1.5 group-hover:text-primary transition-colors">
                    {f.title}
                  </h3>
                  <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                    {f.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Divider */}
        <div className="w-full border-t" />

        {/* How it works */}
        <section className="max-w-3xl mx-auto py-20 sm:py-28 px-4 text-center">
          <h2 className="text-sm font-medium text-muted-foreground tracking-widest uppercase mb-14">
            {t("steps")}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-12 sm:gap-8">
            {[
              { num: "01", title: t("step01Title"), desc: t("step01Desc") },
              { num: "02", title: t("step02Title"), desc: t("step02Desc") },
              { num: "03", title: t("step03Title"), desc: t("step03Desc") },
            ].map((s) => (
              <div key={s.num} className="flex flex-col items-center">
                <span className="text-4xl font-bold text-muted-foreground/15 mb-3">
                  {s.num}
                </span>
                <h3 className="text-base font-semibold mb-1.5">{s.title}</h3>
                <p className="text-sm text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Divider */}
        <div className="w-full border-t" />

        {/* CTA */}
        <section className="flex flex-col items-center text-center py-20 sm:py-28">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4 tracking-tight">
            {t("cta")}
          </h2>
          <p className="text-muted-foreground mb-8 max-w-md">
            {t("ctaDesc")}
          </p>
          <Button size="lg" className="rounded-full px-10 text-base h-12 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 hover:scale-105" asChild>
            <Link href="/register">{t("startNow")}</Link>
          </Button>
        </section>
      </div>
    );
  }

  const plans = await getPlans();
  const headerStore = await headers();
  const layoutCookie = cookieStore.get(WORKSPACE_LAYOUT_STORAGE_KEY)?.value;
  const userAgent = headerStore.get("user-agent");
  const initialLayout = resolveInitialWorkspaceLayout(layoutCookie, userAgent);

  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted mb-6">
          <ListTodo className="h-8 w-8 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold mb-2">{tPlan("createPlan")}</h1>
        <p className="text-muted-foreground mb-8 max-w-sm text-center">
          {tPlan("createPlanDesc")}
        </p>
        <Button size="lg" asChild>
          <Link href="/plans/new">
            <Plus className="h-4 w-4 mr-1.5" />
            {tPlan("createPlan")}
          </Link>
        </Button>
      </div>
    );
  }

  const sp = await searchParams;
  const planIdParam = typeof sp.planId === "string" ? sp.planId : null;

  // Validate planId exists in user's plans
  const targetPlan = planIdParam
    ? plans.find((p) => p.id === planIdParam) || null
    : null;

  const selectedPlan = targetPlan || plans[0];
  const planDetail = await getPlanSummary(selectedPlan.id);

  return (
    <Suspense>
      <PlanWorkspace plans={plans} initialPlan={planDetail} initialLayout={initialLayout} />
    </Suspense>
  );
}
