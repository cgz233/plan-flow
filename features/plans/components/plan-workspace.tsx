"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useRouter, Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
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
import { deletePlan, getPlanSummary, updatePlanOrder } from "@/app/actions/plans";
import { getStreak } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, Flame } from "lucide-react";
import type { PlanTask } from "@/db/schema";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  horizontalListSortingStrategy,
} from "@dnd-kit/sortable";
import { SortablePlanTab } from "./sortable-plan-tab";

interface PlanSummaryTab {
  id: string;
  title: string;
  description: string | null;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
}

interface PastDateSummary {
  date: string;
  totalTasks: number;
  completedTasks: number;
}

interface PlanSummaryData {
  id: string;
  title: string;
  description: string | null;
  pastSummaries: PastDateSummary[];
  todayTasks: PlanTask[];
  futureTasks: PlanTask[];
  futureRemainingDates: string[];
  hasMore: boolean;
  longtermCompletionsMap: Record<string, Record<string, { dailyNote: string | null }>>;
}

interface PlanWorkspaceProps {
  plans: PlanSummaryTab[];
  initialPlan: PlanSummaryData | null;
}

export function PlanWorkspace({ plans, initialPlan }: PlanWorkspaceProps) {
  const router = useRouter();
  const t = useTranslations("plan");
  const tCommon = useTranslations("common");
  const tTask = useTranslations("task");

  const [activePlanId, setActivePlanId] = useState<string | null>(
    initialPlan?.id || (plans.length > 0 ? plans[0].id : null)
  );
  const [activePlan, setActivePlan] = useState<PlanSummaryData | null>(initialPlan);
  const [isLoading, setIsLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [streak, setStreak] = useState(0);
  const [streakPending, setStreakPending] = useState(false);
  const [localPlans, setLocalPlans] = useState<PlanSummaryTab[]>(plans);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Sync localPlans if props.plans change
  useEffect(() => {
    setLocalPlans(plans);
  }, [plans]);

  const [prevInitialPlan, setPrevInitialPlan] = useState(initialPlan);

  if (initialPlan !== prevInitialPlan) {
    setPrevInitialPlan(initialPlan);
    if (initialPlan) {
      setActivePlan(initialPlan);
      setActivePlanId(initialPlan.id);
    } else {
      setActivePlan(null);
      setActivePlanId(null);
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 5,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250,
        tolerance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = localPlans.findIndex((i) => i.id === active.id);
      const newIndex = localPlans.findIndex((i) => i.id === over.id);
      const newItems = arrayMove(localPlans, oldIndex, newIndex);
      
      setLocalPlans(newItems);
      
      // Save to backend
      updatePlanOrder(newItems.map(i => i.id)).catch(() => {
         toast.error(tCommon("delete")); // or generic error
      });
    }
  };

  // Fetch streak on mount and when active plan changes
  const fetchStreak = useCallback(async (planId: string) => {
    try {
      const result = await getStreak(planId);
      setStreak(result.streak);
      setStreakPending(result.streakPending ?? false);
    } catch {
      setStreak(0);
      setStreakPending(false);
    }
  }, []);

  // Fetch initial streak
  useEffect(() => {
    if (activePlanId) fetchStreak(activePlanId);
  }, [activePlanId, fetchStreak]);

  const switchPlan = useCallback(async (planId: string) => {
    if (planId === activePlanId) return;
    setIsLoading(true);
    try {
      const detail = await getPlanSummary(planId);
      if (detail) {
        setActivePlan(detail);
        setActivePlanId(planId);
        router.replace(`/?planId=${planId}`, { scroll: false });
        fetchStreak(planId);
      }
    } catch {
      toast.error(t("loadFailed"));
    } finally {
      setIsLoading(false);
    }
  }, [activePlanId, router, fetchStreak, t]);

  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshPlan = useCallback(async () => {
    if (!activePlanId) return;
    // Debounce: wait 200ms before actually refreshing
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const detail = await getPlanSummary(activePlanId);
        if (detail) {
          setActivePlan(detail);
          fetchStreak(activePlanId);
        }
      } catch {
        // silent
      }
    }, 200);
  }, [activePlanId, fetchStreak]);

  const handleDeletePlan = async () => {
    if (!activePlanId) return;
    setIsDeleting(true);
    try {
      await deletePlan(activePlanId);
      toast.success(t("planDeleted"));
      setIsDeleting(false);
      // Switch to next plan or clear
      const remaining = plans.filter((p) => p.id !== activePlanId);
      if (remaining.length > 0) {
        const nextId = remaining[0].id;
        const detail = await getPlanSummary(nextId);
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
      toast.error(tCommon("delete"));
      setIsDeleting(false);
    }
  };

  const activePlanSummary = plans.find((p) => p.id === activePlanId);

  return (
    <div className="space-y-6">
      {/* Top bar: plan tabs + actions */}
      <div className="flex flex-col gap-4">
        {/* Plan tabs */}
        <div className="w-full overflow-x-auto pb-1" style={{ WebkitOverflowScrolling: "touch" }}>
          <div className="flex items-center gap-2.5">
            {isMounted ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={localPlans.map(p => p.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  {localPlans.map((plan) => (
                    <SortablePlanTab
                      key={plan.id}
                      id={plan.id}
                      title={plan.title}
                      completionRate={plan.completionRate}
                      isActive={plan.id === activePlanId}
                      onClick={() => switchPlan(plan.id)}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            ) : (
              localPlans.map((plan) => (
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
              ))
            )}
          <Link
            href="/plans/new"
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-accent transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {tCommon("new")}
          </Link>
          </div>
        </div>

        {/* Plan description */}
        {activePlan?.description && (
          <p className="text-sm text-muted-foreground px-1">{activePlan.description}</p>
        )}

        {/* Active plan actions + progress */}
        {activePlanSummary && activePlanId && (
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              {(streak > 0 || streakPending) && (
                <div
                  className={`hidden sm:flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-full border transition-all ${
                    streakPending
                      ? "bg-muted border-border"
                      : "bg-orange-50 border-orange-200"
                  }`}
                >
                  <Flame
                    className={`h-4 w-4 transition-colors ${
                      streakPending ? "text-muted-foreground" : "text-orange-500"
                    }`}
                  />
                  <span
                    className={`text-sm font-semibold transition-colors ${
                      streakPending ? "text-muted-foreground" : "text-orange-700"
                    }`}
                  >
                    {tTask("streak", { count: streak })}
                  </span>
                </div>
              )}
              <Progress value={activePlanSummary.completionRate} className="h-2 flex-1" />
              <span className="text-xs text-muted-foreground shrink-0">
                {activePlanSummary.completedTasks}/{activePlanSummary.totalTasks}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="h-8 w-8 p-0 sm:h-9 sm:w-auto sm:px-3"
            >
              <Pencil className="h-3.5 w-3.5 sm:h-4 sm:w-4 sm:mr-1.5" />
              <span className="hidden sm:inline">{tCommon("edit")}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteAlertOpen(true)}
              disabled={isDeleting}
              className="h-8 w-8 p-0 sm:h-9 sm:w-auto sm:px-3 text-destructive hover:text-destructive"
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin sm:h-4 sm:w-4 sm:mr-1.5" />
              ) : (
                <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 sm:mr-1.5" />
              )}
              <span className="hidden sm:inline">{tCommon("delete")}</span>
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
          pastSummaries={activePlan.pastSummaries}
          todayTasks={activePlan.todayTasks}
          futureTasks={activePlan.futureTasks}
          futureRemainingDates={activePlan.futureRemainingDates}
          hasMore={activePlan.hasMore}
          longtermCompletionsMap={activePlan.longtermCompletionsMap}
          onRefresh={refreshPlan}
        />
      )}

      {!isLoading && !activePlan && (
        <div className="text-center py-12">
          <p className="text-muted-foreground mb-4">{t("noPlan")}</p>
          <Button asChild>
            <Link href="/plans/new">
              <Plus className="h-4 w-4 mr-2" />
              {t("createPlan")}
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
            <AlertDialogTitle>{t("deleteConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePlan}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {tCommon("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
