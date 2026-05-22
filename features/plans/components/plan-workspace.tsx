"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { PlanDashboard } from "./plan-dashboard";
import { PlanDashboardActionsBar, PlanDashboardActionsProvider } from "./plan-dashboard-actions";
import { PlanEditDialog } from "./plan-edit-dialog";
import { MonthlyStatsDialog } from "./monthly-stats-dialog";
import { CreatePlanDialog } from "./create-plan-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  DEFAULT_WORKSPACE_LAYOUT,
  WORKSPACE_LAYOUT_CHANGE_EVENT,
  WORKSPACE_LAYOUT_STORAGE_KEY,
  isWorkspaceLayout,
  type WorkspaceLayout,
} from "@/lib/workspace-layout";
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
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Loader2, Flame, CalendarDays } from "lucide-react";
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
  verticalListSortingStrategy,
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
  streak: number;
  streakPending: boolean;
}

interface PlanWorkspaceProps {
  plans: PlanSummaryTab[];
  initialPlan: PlanSummaryData | null;
  initialLayout?: WorkspaceLayout;
}

export function PlanWorkspace({ plans, initialPlan, initialLayout = DEFAULT_WORKSPACE_LAYOUT }: PlanWorkspaceProps) {
  const t = useTranslations("plan");
  const tCommon = useTranslations("common");
  const tTask = useTranslations("task");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [activePlanId, setActivePlanId] = useState<string | null>(
    initialPlan?.id || (plans.length > 0 ? plans[0].id : null)
  );
  const [activePlan, setActivePlan] = useState<PlanSummaryData | null>(initialPlan);
  const [isLoading, setIsLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [streak, setStreak] = useState(initialPlan?.streak ?? 0);
  const [streakPending, setStreakPending] = useState(initialPlan?.streakPending ?? false);
  const [localPlans, setLocalPlans] = useState<PlanSummaryTab[]>(plans);
  const [isMounted, setIsMounted] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayout>(initialLayout);

  useEffect(() => {
    setIsMounted(true);

    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const syncViewport = () => setIsMobileViewport(mediaQuery.matches);
    syncViewport();

    const handleWorkspaceLayoutChange = (event: Event) => {
      const layout = (event as CustomEvent<WorkspaceLayout>).detail;
      if (isWorkspaceLayout(layout)) {
        setWorkspaceLayout(layout);
      }
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== WORKSPACE_LAYOUT_STORAGE_KEY) return;
      if (isWorkspaceLayout(event.newValue)) {
        setWorkspaceLayout(event.newValue);
      } else {
        setWorkspaceLayout(DEFAULT_WORKSPACE_LAYOUT);
      }
    };

    const removeMediaQueryListener =
      typeof mediaQuery.addEventListener === "function"
        ? () => mediaQuery.removeEventListener("change", syncViewport)
        : () => mediaQuery.removeListener(syncViewport);

    window.addEventListener(WORKSPACE_LAYOUT_CHANGE_EVENT, handleWorkspaceLayoutChange);
    window.addEventListener("storage", handleStorageChange);
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", syncViewport);
    } else {
      mediaQuery.addListener(syncViewport);
    }

    return () => {
      window.removeEventListener(WORKSPACE_LAYOUT_CHANGE_EVENT, handleWorkspaceLayoutChange);
      window.removeEventListener("storage", handleStorageChange);
      removeMediaQueryListener();
    };
  }, []);

  useEffect(() => {
    setLocalPlans(plans);
  }, [plans]);

  const [prevInitialPlan, setPrevInitialPlan] = useState(initialPlan);

  if (initialPlan !== prevInitialPlan) {
    setPrevInitialPlan(initialPlan);
    
    if (initialPlan?.id !== prevInitialPlan?.id) {
      // Plan ID changed (e.g. user navigated to a different plan route)
      if (initialPlan) {
        setActivePlan(initialPlan);
        setActivePlanId(initialPlan.id);
      } else {
        setActivePlan(null);
        setActivePlanId(null);
      }
    } else if (initialPlan?.id === activePlanId && initialPlan) {
      // Plan ID is the same, and we are currently viewing it, so apply the refreshed data
      setActivePlan(initialPlan);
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

      updatePlanOrder(newItems.map((i) => i.id)).catch(() => {
        toast.error(tCommon("delete"));
      });
    }
  };

  const syncPlanUrl = useCallback((planId: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    let newPathname = pathname;
    
    // Check if pathname starts with /plans/ (ignoring locale prefix which is handled by next-intl router)
    if (newPathname.match(/\/plans\/[^/]+$/)) {
      newPathname = newPathname.replace(/\/plans\/[^/]+$/, "");
    }
    
    // Prevent empty pathname when navigating to root
    if (!newPathname) newPathname = "/";

    if (planId) {
      params.set("planId", planId);
    } else {
      params.delete("planId");
    }

    const query = params.toString();
    const newUrl = query ? `${newPathname}?${query}` : newPathname;
    
    router.replace(newUrl, { scroll: false });
  }, [pathname, searchParams, router]);

  const switchPlan = useCallback(
    async (planId: string) => {
      if (planId === activePlanId) return;
      setIsLoading(true);
      try {
        const detail = await getPlanSummary(planId);
        if (detail) {
          setActivePlan(detail);
          setActivePlanId(planId);
          setStreak(detail.streak);
          setStreakPending(detail.streakPending);
          syncPlanUrl(planId);
        }
      } catch {
        toast.error(t("loadFailed"));
      } finally {
        setIsLoading(false);
      }
    },
    [activePlanId, syncPlanUrl, t]
  );

  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshPlan = useCallback(async () => {
    if (!activePlanId) return;
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const detail = await getPlanSummary(activePlanId);
        if (detail) {
          setActivePlan(detail);
          setStreak(detail.streak);
          setStreakPending(detail.streakPending);
        }
      } catch {
      }
    }, 200);
  }, [activePlanId]);

  const handleDeletePlan = async () => {
    if (!activePlanId) return;
    setIsDeleting(true);
    try {
      await deletePlan(activePlanId);
      toast.success(t("planDeleted"));

      const remaining = localPlans.filter((plan) => plan.id !== activePlanId);
      setLocalPlans(remaining);
      setDeleteAlertOpen(false);

      if (remaining.length > 0) {
        const nextId = remaining[0].id;
        const detail = await getPlanSummary(nextId);
        if (detail) {
          setActivePlan(detail);
          setActivePlanId(nextId);
          setStreak(detail.streak);
          setStreakPending(detail.streakPending);
          syncPlanUrl(nextId);
        }
      } else {
        setActivePlan(null);
        setActivePlanId(null);
        setStreak(0);
        setStreakPending(false);
        syncPlanUrl(null);
      }
    } catch {
      toast.error(tCommon("delete"));
    } finally {
      setIsDeleting(false);
    }
  };

  const activePlanSummary = localPlans.find((p) => p.id === activePlanId);
  const effectiveWorkspaceLayout = isMobileViewport ? "top" : workspaceLayout;
  const isSidebarLayout = effectiveWorkspaceLayout === "sidebar";
  const planOrientation = isSidebarLayout ? "vertical" : "horizontal";
  const workspacePaneClassName = isSidebarLayout
    ? "space-y-4 lg:sticky lg:top-4 lg:self-start"
    : "space-y-4";
  const actionsBarClassName = isSidebarLayout
    ? "border-t border-border/50 pt-2.5"
    : "flex justify-end gap-1.5 sm:gap-2 flex-wrap";

  const planTabs = (
    <div
      className={
        isSidebarLayout
          ? "w-full"
          : "w-full overflow-x-auto pb-1"
      }
      style={isSidebarLayout ? undefined : { WebkitOverflowScrolling: "touch" }}
    >
      <div className={isSidebarLayout ? "flex flex-col gap-2" : "flex items-center gap-2.5"}>
        {isMounted ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={localPlans.map((p) => p.id)}
              strategy={
                isSidebarLayout ? verticalListSortingStrategy : horizontalListSortingStrategy
              }
            >
              {localPlans.map((plan) => (
                <SortablePlanTab
                  key={plan.id}
                  id={plan.id}
                  title={plan.title}
                  completionRate={plan.completionRate}
                  isActive={plan.id === activePlanId}
                  onClick={() => switchPlan(plan.id)}
                  orientation={planOrientation}
                />
              ))}
            </SortableContext>
          </DndContext>
        ) : (
          localPlans.map((plan) => (
            <SortablePlanTab
              key={plan.id}
              id={plan.id}
              title={plan.title}
              completionRate={plan.completionRate}
              isActive={plan.id === activePlanId}
              onClick={() => switchPlan(plan.id)}
              orientation={planOrientation}
            />
          ))
        )}
        <CreatePlanDialog>
          <button
            className={
              isSidebarLayout
                ? "flex w-full items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                : "flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground whitespace-nowrap shrink-0"
            }
          >
            <Plus className="h-4 w-4" />
            {tCommon("new")}
          </button>
        </CreatePlanDialog>
      </div>
    </div>
  );

  const workspaceControls = localPlans.length > 0 && (
    <Card className={isSidebarLayout ? "space-y-4 p-4" : "flex flex-col gap-4 border-0 bg-transparent shadow-none"}>
      {planTabs}
      {activePlan?.description && (
        <p className={isSidebarLayout ? "text-sm text-muted-foreground" : "px-1 text-sm text-muted-foreground"}>
          {activePlan.description}
        </p>
      )}
      {activePlanSummary && activePlanId && (
        isSidebarLayout ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {(streak > 0 || streakPending) && (
                <div
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-full border px-2 py-1 min-w-0 transition-all ${
                    streakPending ? "bg-muted border-border" : "bg-orange-50 border-orange-200"
                  }`}
                >
                  <Flame
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      streakPending ? "text-muted-foreground" : "text-orange-500"
                    }`}
                  />
                  <span
                    className={`text-xs xl:text-sm font-semibold truncate transition-colors ${
                      streakPending ? "text-muted-foreground" : "text-orange-700"
                    }`}
                  >
                    {tTask("streak", { count: streak })}
                  </span>
                </div>
              )}
              <button
                onClick={() => setStatsOpen(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full border px-2 py-1 min-w-0 transition-all cursor-pointer hover:bg-muted/50 bg-transparent border-border"
              >
                <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="text-xs xl:text-sm font-semibold truncate text-foreground/80">
                  {t("monthlyStats", { defaultValue: "月度统计" })}
                </span>
              </button>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{t("tasksCompleted", { completed: activePlanSummary.completedTasks, total: activePlanSummary.totalTasks })}</span>
                <span>{activePlanSummary.completionRate}%</span>
              </div>
              <Progress value={activePlanSummary.completionRate} className="h-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} className="h-9">
                <Pencil className="h-4 w-4 mr-1.5" />
                {tCommon("edit")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDeleteAlertOpen(true)}
                disabled={isDeleting}
                className="h-9 text-destructive hover:text-destructive"
              >
                {isDeleting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Trash2 className="h-4 w-4 mr-1.5" />
                )}
                {tCommon("delete")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {(streak > 0 || streakPending) && (
              <div
                className={`flex items-center gap-1 shrink-0 rounded-full border px-2 py-1 transition-all ${
                  streakPending ? "bg-muted border-border" : "bg-orange-50 border-orange-200"
                }`}
              >
                <Flame
                  className={`h-3.5 w-3.5 transition-colors ${
                    streakPending ? "text-muted-foreground" : "text-orange-500"
                  }`}
                />
                <span
                  className={`text-xs font-semibold transition-colors sm:hidden ${
                    streakPending ? "text-muted-foreground" : "text-orange-700"
                  }`}
                >
                  {streak}
                </span>
                <span
                  className={`hidden text-sm font-semibold whitespace-nowrap transition-colors sm:inline ${
                    streakPending ? "text-muted-foreground" : "text-orange-700"
                  }`}
                >
                  {tTask("streak", { count: streak })}
                </span>
              </div>
            )}
            <button
              onClick={() => setStatsOpen(true)}
              className="flex items-center gap-1 shrink-0 rounded-full border px-2 py-1 transition-all cursor-pointer hover:bg-muted/50 bg-transparent border-border"
            >
              <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="hidden text-sm font-semibold text-foreground/80 sm:inline">
                {t("monthlyStats", { defaultValue: "月度统计" })}
              </span>
            </button>
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Progress value={activePlanSummary.completionRate} className="h-2 min-w-0 flex-1" />
              <span className="shrink-0 text-[11px] text-muted-foreground sm:text-xs">
                {activePlanSummary.completedTasks}/{activePlanSummary.totalTasks}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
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
          </div>
        )
      )}
      {activePlan && activePlanId && (
        <PlanDashboardActionsBar
          className={actionsBarClassName}
          variant={isSidebarLayout ? "sidebar" : "default"}
        />
      )}
    </Card>
  );

  return activePlan && activePlanId ? (
    <PlanDashboardActionsProvider
      key={activePlanId}
      planId={activePlanId}
      planTitle={activePlan.title}
      pastSummaries={activePlan.pastSummaries}
      todayTasks={activePlan.todayTasks}
      futureTasks={activePlan.futureTasks}
      futureRemainingDates={activePlan.futureRemainingDates}
      onRefresh={refreshPlan}
    >
      <div
        className={
          isSidebarLayout
            ? "space-y-6 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0"
            : "space-y-6"
        }
      >
        {workspaceControls && <div className={workspacePaneClassName}>{workspaceControls}</div>}

        <div className="min-w-0">
          {isLoading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {!isLoading && (
            <PlanDashboard
              planId={activePlanId}
              pastSummaries={activePlan.pastSummaries}
              todayTasks={activePlan.todayTasks}
              futureTasks={activePlan.futureTasks}
              futureRemainingDates={activePlan.futureRemainingDates}
              hasMore={activePlan.hasMore}
              longtermCompletionsMap={activePlan.longtermCompletionsMap}
              onRefresh={refreshPlan}
            />
          )}
        </div>

        <PlanEditDialog
          planId={activePlanId}
          currentTitle={activePlan.title}
          currentDescription={activePlan.description}
          open={editOpen}
          onOpenChange={setEditOpen}
        />

        <MonthlyStatsDialog
          planId={activePlanId}
          open={statsOpen}
          onOpenChange={setStatsOpen}
        />

        <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("deleteConfirm")}</AlertDialogTitle>
              <AlertDialogDescription>{t("deleteConfirmDesc")}</AlertDialogDescription>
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
    </PlanDashboardActionsProvider>
  ) : (
    <div
      className={
        isSidebarLayout
          ? "space-y-6 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0"
          : "space-y-6"
      }
    >
      {workspaceControls && <div className={workspacePaneClassName}>{workspaceControls}</div>}

      <div className="min-w-0">
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {!isLoading && !activePlan && (
          <div className="text-center py-12">
            <p className="text-muted-foreground mb-4">{t("noPlan")}</p>
            <CreatePlanDialog>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                {t("createPlan")}
              </Button>
            </CreatePlanDialog>
          </div>
        )}
      </div>
    </div>
  );
}
