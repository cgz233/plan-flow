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
import { SpotlightHero } from "@/components/spotlight-hero";
import { CreatePlanDialog } from "@/features/plans/components/create-plan-dialog";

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
      <div className="min-h-[calc(100vh-8rem)] -mt-6 sm:-mt-8">
        {/* Hero */}
        <SpotlightHero 
          title={t("heroTitle")}
          titleHighlight={t("heroHighlight")}
          desc={t("heroDesc")}
          primaryBtnText={t("freeRegister")}
          secondaryBtnText={t("login")}
          primaryBtnLink="/register"
          secondaryBtnLink="/login"
        />

        {/* Divider */}
        <div className="w-full border-t" />

        {/* Features */}
        <section className="max-w-7xl mx-auto py-20 sm:py-28 px-4">
          <h2 className="text-sm font-medium text-muted-foreground tracking-widest uppercase mb-14 text-center">
            {t("features")}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { num: "01", title: t("feature01Title"), desc: t("feature01Desc") },
              { num: "02", title: t("feature02Title"), desc: t("feature02Desc") },
              { num: "03", title: t("feature03Title"), desc: t("feature03Desc") },
              { num: "04", title: t("feature04Title"), desc: t("feature04Desc") },
            ].map((f) => (
              <div
                key={f.num}
                className="group relative p-8 sm:p-10 rounded-3xl bg-card/40 backdrop-blur-md border border-border/50 transition-all duration-500 hover:-translate-y-2 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/30 overflow-hidden"
              >
                {/* Giant watermark number */}
                <div className="absolute -bottom-6 -right-6 text-[10rem] font-black text-muted-foreground/[0.03] group-hover:text-primary/[0.08] group-hover:-translate-y-4 group-hover:-translate-x-4 transition-all duration-700 pointer-events-none select-none leading-none">
                  {f.num}
                </div>

                <div className="relative z-10">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground group-hover:shadow-lg group-hover:shadow-primary/30 transition-all duration-500">
                    <span className="text-xl font-bold text-primary group-hover:text-primary-foreground transition-colors">{f.num}</span>
                  </div>
                  <h3 className="text-2xl font-bold mb-4 group-hover:text-primary transition-colors">
                    {f.title}
                  </h3>
                  <p className="text-muted-foreground leading-relaxed text-sm sm:text-base">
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
        <section className="max-w-4xl mx-auto py-20 sm:py-28 px-4 text-center">
          <h2 className="text-sm font-medium text-muted-foreground tracking-widest uppercase mb-14">
            {t("steps")}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-12 sm:gap-8 relative">
            {/* Connecting line for steps */}
            <div className="hidden sm:block absolute top-[28px] left-[15%] right-[15%] h-[1px] bg-border z-0" />
            
            {[
              { num: "01", title: t("step01Title"), desc: t("step01Desc") },
              { num: "02", title: t("step02Title"), desc: t("step02Desc") },
              { num: "03", title: t("step03Title"), desc: t("step03Desc") },
            ].map((s) => (
              <div key={s.num} className="group relative flex flex-col items-center bg-background z-10 px-4 transition-all duration-500 hover:-translate-y-2">
                <div className="w-14 h-14 rounded-full bg-primary/5 border border-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary group-hover:text-primary-foreground group-hover:shadow-lg group-hover:shadow-primary/20 transition-all duration-500">
                  <span className="text-xl font-bold text-primary group-hover:text-primary-foreground transition-colors">
                    {s.num}
                  </span>
                </div>
                <h3 className="text-xl font-bold mb-3 group-hover:text-primary transition-colors">{s.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Divider */}
        <div className="w-full border-t" />

        {/* CTA */}
        <section className="flex flex-col items-center text-center py-20 sm:py-28 px-4">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4 tracking-tight">
            {t("cta")}
          </h2>
          <p className="text-muted-foreground text-base sm:text-lg mb-10 max-w-lg">
            {t("ctaDesc")}
          </p>
          <Button size="lg" className="rounded-full px-12 text-base sm:text-lg h-14 shadow-md hover:shadow-xl hover:shadow-primary/20 transition-all duration-300 hover:-translate-y-1" asChild>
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
        <CreatePlanDialog>
          <Button size="lg">
            <Plus className="h-4 w-4 mr-1.5" />
            {tPlan("createPlan")}
          </Button>
        </CreatePlanDialog>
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
