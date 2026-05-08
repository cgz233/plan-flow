import { getPlans, getPlanById } from "@/app/actions/plans";
import { getCurrentUser } from "@/lib/auth";
import { PlanWorkspace } from "@/features/plans/components/plan-workspace";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Plus,
  CalendarDays,
  BarChart3,
  ArrowRightLeft,
  CheckCircle2,
  ListTodo,
  Zap,
} from "lucide-react";
import Link from "next/link";

const features = [
  {
    icon: CalendarDays,
    title: "按日规划",
    desc: "将学习目标拆解为每日任务，清晰掌控每一天的进度",
  },
  {
    icon: BarChart3,
    title: "进度追踪",
    desc: "支持 0% / 25% / 50% / 75% / 100% 五档进度，随时标记完成状态",
  },
  {
    icon: ArrowRightLeft,
    title: "灵活调整",
    desc: "任务可前后移动日期，计划随时适配实际执行情况",
  },
  {
    icon: CheckCircle2,
    title: "完成统计",
    desc: "自动计算每日和整体完成率，一目了然掌握学习成果",
  },
  {
    icon: ListTodo,
    title: "多计划管理",
    desc: "同时管理多个学习计划，按标签快速切换",
  },
  {
    icon: Zap,
    title: "轻量高效",
    desc: "专注核心功能，无多余干扰，开箱即用",
  },
];

export default async function HomePage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <div className="space-y-16 sm:space-y-24 pb-12">
        {/* Hero */}
        <section className="flex flex-col items-center text-center pt-8 sm:pt-16">
          <div className="inline-flex items-center gap-2 rounded-full border bg-muted/50 px-4 py-1.5 text-sm text-muted-foreground mb-6">
            <Zap className="h-3.5 w-3.5" />
            简单、高效的学习计划工具
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-4">
            规划你的
            <span className="text-primary"> 学习之路</span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mb-8 leading-relaxed">
            PlanFlow 帮你按日期制定学习计划、追踪完成进度、灵活调整任务安排。
            再也不用担心计划赶不上变化。
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button size="lg" asChild>
              <Link href="/register">
                免费注册
                <Plus className="h-4 w-4 ml-1.5" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">已有账号？登录</Link>
            </Button>
          </div>
        </section>

        {/* Features */}
        <section className="max-w-5xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold text-center mb-3">
            你需要的功能，都在这里
          </h2>
          <p className="text-muted-foreground text-center mb-10 max-w-lg mx-auto">
            专注于学习计划管理的核心体验，拒绝臃肿
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => (
              <Card key={f.title} className="hover:shadow-md transition-shadow">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <f.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold mb-1">{f.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {f.desc}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="max-w-3xl mx-auto text-center">
          <h2 className="text-2xl sm:text-3xl font-bold mb-3">三步开始</h2>
          <p className="text-muted-foreground mb-10">
            从注册到管理第一个计划，只需几分钟
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            {[
              { step: "1", title: "注册账号", desc: "邮箱注册，验证后即可使用" },
              { step: "2", title: "创建计划", desc: "输入计划名称，批量添加每日任务" },
              { step: "3", title: "追踪执行", desc: "每天更新进度，灵活调整任务安排" },
            ].map((s) => (
              <div key={s.step} className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground text-lg font-bold mb-3">
                  {s.step}
                </div>
                <h3 className="font-semibold mb-1">{s.title}</h3>
                <p className="text-sm text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="flex flex-col items-center text-center">
          <h2 className="text-2xl sm:text-3xl font-bold mb-3">
            准备好开始了吗？
          </h2>
          <p className="text-muted-foreground mb-6">
            免费注册，立即创建你的第一个学习计划
          </p>
          <Button size="lg" asChild>
            <Link href="/register">
              立即开始
              <Plus className="h-4 w-4 ml-1.5" />
            </Link>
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

  const firstPlan = plans[0];
  const planDetail = await getPlanById(firstPlan.id);

  return <PlanWorkspace plans={plans} initialPlan={planDetail} />;
}
