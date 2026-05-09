import { PlanForm } from "@/features/plans/components/plan-form";
import { getTranslations } from "next-intl/server";

export default async function NewPlanPage() {
  const t = await getTranslations("plan");

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">{t("newPlan")}</h1>
      <PlanForm />
    </div>
  );
}
