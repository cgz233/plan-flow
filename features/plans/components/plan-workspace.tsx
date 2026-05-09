"use client";

import { useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PlanDashboard } from "./plan-dashboard";
import { PlanEditDialog } from "./plan-edit-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deletePlan } from "@/app/actions/plans";
import { getPlanById } from "@/app/actions/plans";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import Link from "next/link";
import type { PlanTask } from "@/db/schema";

interface PlanSummary {
  id: string;
  title: string;
  description: string | null;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
}

interface PlanDetail {
  id: string;
  title: string;
  description: string | null;
  tasks: PlanTask[];
}

interface PlanWorkspaceProps {
  plans: PlanSummary[];
  initialPlan: PlanDetail | null;
}

export function PlanWorkspace({ plans, initialPlan }: PlanWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activePlanId, setActivePlanId] = useState<string | null>(
    initialPlan?.id || (plans.length > 0 ? plans[0].id : null)
  );
  const [activePlan, setActivePlan] = useState<PlanDetail | null>(initialPlan);
  const [isLoading, setIsLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const switchPlan = useCallback(async (planId: string) => {
    if (planId === activePlanId) return;
    setIsLoading(true);
    try {
      const detail = await getPlanById(planId);
      if (detail) {
        setActivePlan(detail);
        setActivePlanId(planId);
        router.replace(`/?planId=${planId}`, { scroll: false });
      }
    } catch {
      toast.error("加载计划失败");
    } finally {
      setIsLoading(false);
    }
  }, [activePlanId, router]);

  const refreshPlan = useCallback(async () => {
    if (!activePlanId) return;
    try {
      const detail = await getPlanById(activePlanId);
      if (detail) {
        setActivePlan(detail);
      }
    } catch {
      // silent
    }
  }, [activePlanId]);

  const handleDeletePlan = async () => {
    if (!activePlanId) return;
    setIsDeleting(true);
    try {
      await deletePlan(activePlanId);
      toast.success("计划已删除");
      // Switch to next plan or clear
      const remaining = plans.filter((p) => p.id !== activePlanId);
      if (remaining.length > 0) {
        const nextId = remaining[0].id;
        const detail = await getPlanById(nextId);
        setActivePlan(detail);
        setActivePlanId(nextId);
        router.replace(`/?planId=${nextId}`, { scroll: false });
      } else {
        setActivePlan(null);
        setActivePlanId(null);
        router.replace("/", { scroll: false });
      }
      router.refresh();
    } catch {
      toast.error("删除失败");
      setIsDeleting(false);
    }
  };

  const activePlanSummary = plans.find((p) => p.id === activePlanId);

  return (
    <div className="space-y-6">
      {/* Top bar: plan tabs + actions */}
      <div className="flex flex-col gap-4">
        {/* Plan tabs */}
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
          {plans.map((plan) => (
            <button
              key={plan.id}
              onClick={() => switchPlan(plan.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors shrink-0 ${
                plan.id === activePlanId
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              <span>{plan.title}</span>
              <Badge
                variant={plan.id === activePlanId ? "outline" : "secondary"}
                className={`text-xs ${
                  plan.id === activePlanId
                    ? "border-primary-foreground/30 text-primary-foreground"
                    : ""
                }`}
              >
                {plan.completionRate}%
              </Badge>
            </button>
          ))}
          <Link
            href="/plans/new"
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            新建
          </Link>
        </div>

        {/* Active plan actions + progress */}
        {activePlanSummary && activePlanId && (
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-1 min-w-0 basis-full sm:basis-auto">
              <Progress value={activePlanSummary.completionRate} className="h-2.5 flex-1" />
              <span className="text-xs text-muted-foreground shrink-0">
                {activePlanSummary.completedTasks}/{activePlanSummary.totalTasks}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="h-9"
            >
              <Pencil className="h-4 w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">编辑</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteAlertOpen(true)}
              disabled={isDeleting}
              className="h-9 text-destructive hover:text-destructive"
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin sm:mr-1.5" />
              ) : (
                <Trash2 className="h-4 w-4 sm:mr-1.5" />
              )}
              <span className="hidden sm:inline">删除</span>
            </Button>
          </div>
        )}
      </div>

      {/* Plan content */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && activePlan && activePlanId && (
        <PlanDashboard
          planId={activePlanId}
          planTitle={activePlan.title}
          planDescription={activePlan.description}
          tasks={activePlan.tasks}
          onRefresh={refreshPlan}
        />
      )}

      {!isLoading && !activePlan && (
        <div className="text-center py-12">
          <p className="text-muted-foreground mb-4">暂无计划</p>
          <Button asChild>
            <Link href="/plans/new">
              <Plus className="h-4 w-4 mr-2" />
              创建学习计划
            </Link>
          </Button>
        </div>
      )}

      {/* Edit dialog */}
      {activePlan && activePlanId && (
        <PlanEditDialog
          planId={activePlanId}
          currentTitle={activePlan.title}
          currentDescription={activePlan.description}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}

      {/* Delete plan alert */}
      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确定要删除这个计划吗？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后无法恢复，该计划下的所有任务也会被一并删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePlan}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
