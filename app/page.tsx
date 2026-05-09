import { getPlans, getPlanById } from "@/app/actions/plans";
import { getCurrentUser } from "@/lib/auth";
import { PlanWorkspace } from "@/features/plans/components/plan-workspace";
import { Button } from "@/components/ui/button";
import { ListTodo, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await getCurrentUser();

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
            轻量高效的学习计划工具
          </span>
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight mb-6 leading-[1.1]">
            规划你的
            <br />
            <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
              学习之路
            </span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-xl mb-10 leading-relaxed">
            按日期制定学习计划、追踪完成进度、灵活调整任务安排
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button size="lg" className="rounded-full px-8 text-base h-12 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 hover:scale-105" asChild>
              <Link href="/register">免费注册</Link>
            </Button>
            <Button size="lg" variant="outline" className="rounded-full px-8 text-base h-12 transition-all duration-300 hover:scale-105" asChild>
              <Link href="/login">登录</Link>
            </Button>
          </div>
        </section>

        {/* Divider */}
        <div className="w-full border-t" />

        {/* Features - numbered list style */}
        <section className="max-w-3xl mx-auto py-20 sm:py-28 px-4">
          <h2 className="text-sm font-medium text-muted-foreground tracking-widest uppercase mb-14 text-center">
            核心功能
          </h2>
          <div className="space-y-0 divide-y">
            {[
              {
                num: "01",
                title: "按日规划",
                desc: "将学习目标拆解为每日任务，清晰掌控每一天的进度。支持一次性录入多天计划。",
              },
              {
                num: "02",
                title: "进度追踪",
                desc: "支持 0% / 25% / 50% / 75% / 100% 五档进度，随时标记完成状态。",
              },
              {
                num: "03",
                title: "灵活调整",
                desc: "任务可前后移动日期，批量导入 Excel，计划随时适配实际执行情况。",
              },
              {
                num: "04",
                title: "完成统计",
                desc: "自动计算每日和整体完成率，已完成任务自动折叠归档。",
              },
              {
                num: "05",
                title: "多计划管理",
                desc: "同时管理多个学习计划，标签切换，各计划独立统计。",
              },
              {
                num: "06",
                title: "数据导出",
                desc: "一键导出全部任务为 Excel 文件，方便备份和复盘。",
              },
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
            三步开始
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-12 sm:gap-8">
            {[
              { num: "01", title: "注册账号", desc: "邮箱注册，验证码验证后即可使用" },
              { num: "02", title: "创建计划", desc: "输入计划名称，批量添加每日任务" },
              { num: "03", title: "追踪执行", desc: "每天更新进度，灵活调整任务安排" },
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
            准备好开始了吗？
          </h2>
          <p className="text-muted-foreground mb-8 max-w-md">
            免费注册，立即创建你的第一个学习计划
          </p>
          <Button size="lg" className="rounded-full px-10 text-base h-12 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 hover:scale-105" asChild>
            <Link href="/register">立即开始</Link>
          </Button>
        </section>
      </div>
    );
  }

  const plans = await getPlans();

  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted mb-6">
          <ListTodo className="h-8 w-8 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold mb-2">欢迎使用 PlanFlow</h1>
        <p className="text-muted-foreground mb-8 max-w-sm text-center">
          创建你的第一个学习计划，开始按日期规划学习任务
        </p>
        <Button size="lg" asChild>
          <Link href="/plans/new">
            <Plus className="h-4 w-4 mr-1.5" />
            创建学习计划
          </Link>
        </Button>
      </div>
    );
  }

  const params = await searchParams;
  const planIdParam = typeof params.planId === "string" ? params.planId : null;

  // Validate planId exists in user's plans
  const targetPlan = planIdParam
    ? plans.find((p) => p.id === planIdParam) || null
    : null;

  const selectedPlan = targetPlan || plans[0];
  const planDetail = await getPlanById(selectedPlan.id);

  return (
    <Suspense>
      <PlanWorkspace plans={plans} initialPlan={planDetail} />
    </Suspense>
  );
}
