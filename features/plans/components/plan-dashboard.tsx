"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";
import { PlanDayGroup } from "./plan-day-group";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ChevronRight, Loader2, Plus } from "lucide-react";
import { format } from "date-fns";
import { getTasksByDateRange } from "@/app/actions/plans";
import { moveTaskToDate, updateTaskOrder } from "@/app/actions/tasks";
import type { PlanTask } from "@/db/schema";
import { usePlanDashboardActions } from "./plan-dashboard-actions";
import { TaskItem } from "./task-item";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragOverEvent,
  DragStartEvent,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { toast } from "sonner";

interface PastDateSummary {
  date: string;
  totalTasks: number;
  completedTasks: number;
}

interface LoadedDateGroup {
  date: string;
  tasks: PlanTask[];
}

interface PlanDashboardProps {
  planId: string;
  pastSummaries: PastDateSummary[];
  todayTasks: PlanTask[];
  futureTasks: PlanTask[];
  futureRemainingDates: string[];
  hasMore: boolean;
  longtermCompletionsMap?: Record<string, Record<string, { dailyNote: string | null }>>;
  onRefresh: () => Promise<void>;
}

export function PlanDashboard({
  planId,
  pastSummaries,
  todayTasks,
  futureTasks,
  futureRemainingDates,
  hasMore: initialHasMore,
  longtermCompletionsMap = {},
  onRefresh,
}: PlanDashboardProps) {
  const t = useTranslations("plan");
  const tTask = useTranslations("task");
  const { openAddTask } = usePlanDashboardActions();

  const [pastCollapsed, setPastCollapsed] = useState(true);

  // Past expanded: loaded day groups
  const [pastLoading, setPastLoading] = useState(false);
  const [expandedPastDates, setExpandedPastDates] = useState<LoadedDateGroup[]>([]);
  const [pastFilter, setPastFilter] = useState<number | "all">(5);

  // Future infinite scroll state
  const [futureLoadedDates, setFutureLoadedDates] = useState<string[]>(futureRemainingDates);
  const [futureLoadedGroups, setFutureLoadedGroups] = useState<LoadedDateGroup[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [localLongtermCompletionsMap, setLocalLongtermCompletionsMap] = useState(longtermCompletionsMap);
  const [taskOverrides, setTaskOverrides] = useState<Record<string, PlanTask[]>>({});
  const [activeDragTask, setActiveDragTask] = useState<{
    task: PlanTask;
    date: string;
    displayIndex: number;
  } | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const taskOverridesRef = useRef<Record<string, PlanTask[]>>({});
  const lastDropTargetRef = useRef<{ date: string; overId: string } | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    taskOverridesRef.current = taskOverrides;
  }, [taskOverrides]);

  useEffect(() => {
    setLocalLongtermCompletionsMap(longtermCompletionsMap);
  }, [longtermCompletionsMap]);

  const mergeLongtermCompletionsMap = useCallback((incoming: Record<string, Record<string, { dailyNote: string | null }>>) => {
    setLocalLongtermCompletionsMap((prev) => {
      const next = { ...prev };
      for (const [taskId, dates] of Object.entries(incoming)) {
        next[taskId] = {
          ...(next[taskId] || {}),
          ...dates,
        };
      }
      return next;
    });
  }, []);

  // Group todayTasks and futureTasks by date for display
  const groupByDate = (tasks: PlanTask[]): Map<string, PlanTask[]> => {
    const map = new Map<string, PlanTask[]>();
    for (const task of tasks) {
      const existing = map.get(task.planDate) || [];
      if (!existing.find((t) => t.id === task.id)) {
        existing.push(task);
      }
      map.set(task.planDate, existing);
    }
    // Sort tasks within each date
    for (const [, dateTasks] of map) {
      dateTasks.sort((a, b) => {
        if (a.taskType === "longterm" && b.taskType !== "longterm") return 1;
        if (a.taskType !== "longterm" && b.taskType === "longterm") return -1;
        return a.sortOrder - b.sortOrder;
      });
    }
    return map;
  };

  // Today tasks grouped
  const todayGrouped = groupByDate(todayTasks);
  const todayDates = Array.from(todayGrouped.keys()).sort();

  // Future tasks grouped (initial batch)
  const futureGrouped = groupByDate(futureTasks);
  const futureDates = Array.from(futureGrouped.keys()).sort();

  const baseTasksByDate = new Map<string, PlanTask[]>();
  for (const group of expandedPastDates) {
    baseTasksByDate.set(group.date, group.tasks);
  }
  for (const date of todayDates) {
    baseTasksByDate.set(date, todayGrouped.get(date) || []);
  }
  for (const date of futureDates) {
    baseTasksByDate.set(date, futureGrouped.get(date) || []);
  }
  for (const group of futureLoadedGroups) {
    baseTasksByDate.set(group.date, group.tasks);
  }

  const getDisplayTasks = useCallback((date: string, fallback: PlanTask[]) => {
    return taskOverrides[date] || fallback;
  }, [taskOverrides]);

  const getCurrentTasksForDate = useCallback((date: string) => {
    return taskOverrides[date] || baseTasksByDate.get(date) || [];
  }, [baseTasksByDate, taskOverrides]);

  const getTasksForDate = useCallback((date: string, overrides: Record<string, PlanTask[]>) => {
    return overrides[date] || baseTasksByDate.get(date) || [];
  }, [baseTasksByDate]);

  const clearTaskOverridesSoon = useCallback((dates: string[]) => {
    window.setTimeout(() => {
      setTaskOverrides((prev) => {
        const next = { ...prev };
        for (const date of dates) {
          delete next[date];
        }
        return next;
      });
    }, 120);
  }, []);

  const insertTaskByDropTarget = (
    targetTasks: PlanTask[],
    task: PlanTask,
    overId: string,
    targetDate: string
  ) => {
    const targetWithoutActive = targetTasks.filter((item) => item.id !== task.id);
    const overIndex = overId === `day:${targetDate}`
      ? targetWithoutActive.findIndex((item) => item.taskType === "longterm")
      : targetWithoutActive.findIndex((item) => item.id === overId);
    const insertIndex = overIndex === -1 ? targetWithoutActive.length : overIndex;

    return [
      ...targetWithoutActive.slice(0, insertIndex),
      { ...task, planDate: targetDate },
      ...targetWithoutActive.slice(insertIndex),
    ];
  };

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

  const getOverDate = (event: DragEndEvent | DragOverEvent) => {
    const overData = event.over?.data.current;
    if (overData?.type === "day" && typeof overData.date === "string") {
      return overData.date;
    }
    if (overData?.type === "task" && typeof overData.date === "string") {
      return overData.date;
    }
    return null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    if (event.active.data.current?.taskType !== "daily") return;

    const sourceDate = event.active.data.current?.date;
    if (typeof sourceDate !== "string") return;

    const sourceTasks = getCurrentTasksForDate(sourceDate);
    const activeIndex = sourceTasks.findIndex((task) => task.id === event.active.id);
    const activeTask = sourceTasks[activeIndex];

    if (!activeTask) return;

    setActiveDragTask({
      task: activeTask,
      date: sourceDate,
      displayIndex: activeIndex + 1,
    });
    setDragOverDate(sourceDate);
    lastDropTargetRef.current = { date: sourceDate, overId: String(event.active.id) };
  };

  const handleDragOver = (event: DragOverEvent) => {
    if (event.active.data.current?.taskType !== "daily") return;

    const targetDate = getOverDate(event);
    setDragOverDate(targetDate);
    if (targetDate && event.over) {
      lastDropTargetRef.current = { date: targetDate, overId: String(event.over.id) };
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    const draggedTask = activeDragTask;
    const latestTaskOverrides = taskOverridesRef.current;
    const lastDropTarget = lastDropTargetRef.current;
    setActiveDragTask(null);
    setDragOverDate(null);
    lastDropTargetRef.current = null;

    const activeTaskType = active.data.current?.taskType;
    if (activeTaskType !== "daily") return;

    const sourceDate = active.data.current?.date;
    const eventTargetDate = getOverDate(event);
    const targetDate = eventTargetDate || lastDropTarget?.date;
    if (typeof sourceDate !== "string" || !targetDate) return;

    const activeId = String(active.id);
    const overId = over ? String(over.id) : lastDropTarget?.overId || `day:${targetDate}`;
    const targetTasks = getTasksForDate(targetDate, latestTaskOverrides);
    const activeTask = targetTasks.find((task) => task.id === activeId)
      || draggedTask?.task
      || getTasksForDate(sourceDate, latestTaskOverrides).find((task) => task.id === activeId);
    if (!activeTask) return;

    const finalTargetTasks = targetTasks.some((task) => task.id === activeId)
      ? targetTasks
      : insertTaskByDropTarget(targetTasks, activeTask, overId, targetDate);
    const sourceRemainingTasks = sourceDate === targetDate
      ? finalTargetTasks
      : getTasksForDate(sourceDate, latestTaskOverrides).filter((task) => task.id !== activeId);

    if (sourceDate === targetDate) {
      if (overId === `day:${targetDate}` || activeId === overId) return;

      const oldIndex = targetTasks.findIndex((task) => task.id === activeId);
      const newIndex = targetTasks.findIndex((task) => task.id === overId);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

      const reorderedTasks = arrayMove(targetTasks, oldIndex, newIndex);
      const dailyTaskIds = reorderedTasks
        .filter((task) => task.taskType === "daily")
        .map((task) => task.id);

      setTaskOverrides((prev) => ({ ...prev, [sourceDate]: reorderedTasks }));

      try {
        await updateTaskOrder(dailyTaskIds);
        await handleRefreshLocal();
        clearTaskOverridesSoon([sourceDate]);
      } catch {
        setTaskOverrides((prev) => {
          const next = { ...prev };
          delete next[sourceDate];
          return next;
        });
        toast.error(t("loadFailed"));
      }
      return;
    }

    const targetDailyTaskIds = finalTargetTasks
      .filter((task) => task.taskType === "daily")
      .map((task) => task.id);
    const sourceDailyTaskIds = sourceRemainingTasks
      .filter((task) => task.taskType === "daily")
      .map((task) => task.id);

    setTaskOverrides((prev) => ({
      ...prev,
      [sourceDate]: sourceRemainingTasks,
      [targetDate]: finalTargetTasks,
    }));

    try {
      const result = await moveTaskToDate({
        taskId: String(active.id),
        targetDate,
        targetTaskIds: targetDailyTaskIds,
        sourceTaskIds: sourceDailyTaskIds,
      });
      toast.success(tTask("moved", { date: result.newDate }));
      await handleRefreshLocal();
      clearTaskOverridesSoon([sourceDate, targetDate]);
    } catch {
      setTaskOverrides((prev) => {
        const next = { ...prev };
        delete next[sourceDate];
        delete next[targetDate];
        return next;
      });
      toast.error(t("loadFailed"));
    }
  };

  // Handle expand past tasks: load filtered past dates
  const handleExpandPast = useCallback(async (filter?: number | "all") => {
    const activeFilter = filter ?? pastFilter;
    if (expandedPastDates.length > 0 && activeFilter === pastFilter && !pastCollapsed) {
      setPastCollapsed(true);
      return;
    }
    
    if (pastSummaries.length === 0) return;

    setPastLoading(true);
    try {
      let filteredSummaries = pastSummaries;
      if (activeFilter !== "all") {
        // pastSummaries is oldest first, so slice(-activeFilter) gets the most recent X days
        filteredSummaries = pastSummaries.slice(-activeFilter);
      }

      const oldestDate = filteredSummaries[0].date;
      const newestDate = filteredSummaries[filteredSummaries.length - 1].date;
      const result = await getTasksByDateRange(planId, oldestDate, newestDate);
      if (result) {
        setExpandedPastDates(result.groups);
        mergeLongtermCompletionsMap(result.longtermCompletionsMap);
        setPastCollapsed(false);
      }
    } catch {
      // silent
    } finally {
      setPastLoading(false);
    }
  }, [pastSummaries, expandedPastDates.length, pastCollapsed, planId, pastFilter]);

  // Load more future tasks
  const loadMoreFuture = useCallback(async () => {
    if (loadingMore || futureLoadedDates.length === 0) return;
    setLoadingMore(true);
    try {
      const BATCH_SIZE = 30;
      const datesToLoad = futureLoadedDates.slice(0, BATCH_SIZE);
      const remainingDates = futureLoadedDates.slice(BATCH_SIZE);

      const startDate = datesToLoad[0];
      const endDate = datesToLoad[datesToLoad.length - 1];
      const result = await getTasksByDateRange(planId, startDate, endDate);

      if (result) {
        setFutureLoadedGroups((prev) => [...prev, ...result.groups]);
        mergeLongtermCompletionsMap(result.longtermCompletionsMap);
        setFutureLoadedDates(remainingDates);
        setHasMore(remainingDates.length > 0);
      }
    } catch {
      // silent
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, futureLoadedDates, planId]);

  // IntersectionObserver for infinite scroll
  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return;
    if (typeof window.IntersectionObserver !== "function") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore) {
          loadMoreFuture();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, loadMoreFuture]);

  const handleRefreshLocal = useCallback(async () => {
    await onRefresh();
    // After parent refreshes, we also need to refresh local state (past/future)
    const promises: Promise<void>[] = [];

    if (!pastCollapsed && expandedPastDates.length > 0) {
      const oldestDate = expandedPastDates[0].date;
      const newestDate = expandedPastDates[expandedPastDates.length - 1].date;
      promises.push(
        getTasksByDateRange(planId, oldestDate, newestDate)
          .then((result) => {
            if (result) {
              setExpandedPastDates(result.groups);
              mergeLongtermCompletionsMap(result.longtermCompletionsMap);
            }
          })
          .catch(() => {})
      );
    }

    if (futureLoadedGroups.length > 0) {
      const startDate = futureLoadedGroups[0].date;
      const endDate = futureLoadedGroups[futureLoadedGroups.length - 1].date;
      promises.push(
        getTasksByDateRange(planId, startDate, endDate)
          .then((result) => {
            if (result) {
              setFutureLoadedGroups(result.groups);
              mergeLongtermCompletionsMap(result.longtermCompletionsMap);
            }
          })
          .catch(() => {})
      );
    }

    if (promises.length > 0) {
      await Promise.all(promises);
    }
  }, [onRefresh, pastCollapsed, expandedPastDates, futureLoadedGroups, planId]);

  // Past stats
  const pastTotalTasks = pastSummaries.reduce((sum, s) => sum + s.totalTasks, 0);
  const pastCompletedTasks = pastSummaries.reduce((sum, s) => sum + s.completedTasks, 0);

  const isEmpty = pastSummaries.length === 0 && todayTasks.length === 0 && futureTasks.length === 0;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setActiveDragTask(null);
        setDragOverDate(null);
        lastDropTargetRef.current = null;
        setTaskOverrides({});
      }}
    >
    <div className="space-y-6">
      {/* Past tasks: collapsed summary */}
      {pastSummaries.length > 0 && (
        <div className="select-none border-b border-border/50 pb-3 transition-colors hover:border-border/70">
          <div className="flex w-full items-center gap-3 overflow-x-auto px-1 pb-1 sm:justify-between sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0">
            <div
              className="flex min-w-fit cursor-pointer items-center gap-1.5 sm:flex-1 sm:min-w-0"
              onClick={() => {
                if (!pastCollapsed && expandedPastDates.length > 0) {
                  setPastCollapsed(true);
                } else {
                  handleExpandPast();
                }
              }}
            >
              {pastCollapsed ? (
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground/70" />
              )}
              <span className="text-sm font-medium text-foreground/85">{t("pastTasks")}</span>
              <Badge variant="outline" className="ml-1 h-5 border-border/60 bg-transparent px-1.5 text-[10px] font-normal text-muted-foreground/75">
                {t("pastDays", { count: pastSummaries.length })}
              </Badge>
              {pastLoading && <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin text-muted-foreground/60" />}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap">
              {[5, 10, 30, "all"].map((f) => (
                <Button
                  key={f}
                  variant={pastFilter === f ? "secondary" : "ghost"}
                  size="sm"
                  className="h-6 px-1.5 text-[10px] font-normal leading-none text-foreground/70 hover:bg-transparent hover:text-foreground hover:underline underline-offset-4 sm:text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPastFilter(f as number | "all");
                    handleExpandPast(f as number | "all");
                  }}
                >
                  {f === "all" ? t("pastAll") : t(`past${f}Days`)}
                </Button>
              ))}
            </div>

            <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground/75 sm:ml-2 sm:flex">
              <span>{t("tasksCompleted", { completed: pastCompletedTasks, total: pastTotalTasks })}</span>
            </div>
          </div>
        </div>
      )}

      {/* Past tasks expanded content */}
      {!pastCollapsed && expandedPastDates.length > 0 && (
        <div className="ml-1.5 space-y-3 border-l-2 border-muted pl-1.5 sm:space-y-2.5">
          {expandedPastDates.map((group) => (
            <PlanDayGroup
              planId={planId}
              key={group.date}
              date={group.date}
              tasks={getDisplayTasks(group.date, group.tasks)}
              defaultCollapsed={false}
              onRefresh={handleRefreshLocal}
              longtermCompletionsMap={localLongtermCompletionsMap}
              isDragOverDate={dragOverDate === group.date}
              onAddTask={(d) => {
                openAddTask(d);
              }}
            />
          ))}
        </div>
      )}

      {/* Today */}
      {todayDates.length > 0 ? (
        todayDates.map((date) => {
          const dateTasks = todayGrouped.get(date) || [];
          return (
            <PlanDayGroup
              planId={planId}
              key={date}
              date={date}
              tasks={getDisplayTasks(date, dateTasks)}
              defaultCollapsed={false}
              onRefresh={handleRefreshLocal}
              longtermCompletionsMap={localLongtermCompletionsMap}
              isDragOverDate={dragOverDate === date}
              onAddTask={(d) => {
                openAddTask(d);
              }}
            />
          );
        })
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/50 bg-transparent p-8 text-center">
          <p className="mb-4 text-sm text-muted-foreground">{t("noTodayTasks")}</p>
          <Button 
            variant="outline"
            size="sm"
            onClick={() => openAddTask(format(new Date(), "yyyy-MM-dd"))} 
            className="shadow-sm"
          >
            <Plus className="mr-2 h-4 w-4" />
            {t("addTaskToday")}
          </Button>
        </div>
      )}

      {/* Future tasks (initial batch) */}
      {futureDates.map((date) => {
        const dateTasks = futureGrouped.get(date) || [];
        return (
          <PlanDayGroup
            planId={planId}
            key={date}
            date={date}
            tasks={getDisplayTasks(date, dateTasks)}
            defaultCollapsed={false}
            onRefresh={handleRefreshLocal}
            longtermCompletionsMap={localLongtermCompletionsMap}
            isDragOverDate={dragOverDate === date}
            onAddTask={(d) => {
              openAddTask(d);
            }}
          />
        );
      })}

      {/* Future tasks (loaded on demand) */}
      {futureLoadedGroups.map((group) => (
        <PlanDayGroup
          planId={planId}
          key={group.date}
          date={group.date}
          tasks={getDisplayTasks(group.date, group.tasks)}
          defaultCollapsed={false}
          onRefresh={handleRefreshLocal}
          longtermCompletionsMap={localLongtermCompletionsMap}
          isDragOverDate={dragOverDate === group.date}
          onAddTask={(d) => {
            openAddTask(d);
          }}
        />
      ))}

      {/* Load more sentinel */}
      {hasMore && (
        <div ref={sentinelRef} className="flex items-center justify-center py-6">
          {loadingMore ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : (
            <Button variant="ghost" size="sm" onClick={loadMoreFuture}>
              {t("loadMore")}
            </Button>
          )}
        </div>
      )}

    </div>
    <DragOverlay dropAnimation={null}>
      {activeDragTask ? (
        <div className="w-[min(720px,calc(100vw-2rem))] cursor-grabbing opacity-95 shadow-2xl">
          <TaskItem
            task={activeDragTask.task}
            displayIndex={activeDragTask.displayIndex}
            longtermDate={activeDragTask.date}
          />
        </div>
      ) : null}
    </DragOverlay>
    </DndContext>
  );
}
