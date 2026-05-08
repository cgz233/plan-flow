import { PlanForm } from "@/features/plans/components/plan-form";

export default function NewPlanPage() {
  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">创建学习计划</h1>
      <PlanForm />
    </div>
  );
}
