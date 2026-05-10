"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";
import { PlanDayGroup } from "./plan-day-group";
import { AddTaskDialog } from "./add-task-dialog";
import { BulkImportDialog } from "./bulk-import-dialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, FileSpreadsheet, Download, ChevronDown, ChevronRight, Loader2, ArrowRight, ArrowLeft } from "lucide-react";
import { getTasksByDateRange, getAllTasksForExport } from "@/app/actions/plans";
import { postponeTasks, advanceTasks } from "@/app/actions/tasks";
import { toast } from "sonner";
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
import { format } from "date-fns";
import * as XLSX from "xlsx";
import type { PlanTask } from "@/db/schema";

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
  planTitle: string;
  planDescription: string | null;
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
  planTitle,
  planDescription,
  pastSummaries,
  todayTasks,
  futureTasks,
  futureRemainingDates,
  hasMore: initialHasMore,
  longtermCompletionsMap = {},
  onRefresh,
}: PlanDashboardProps) {
  const t = useTranslations("plan");
  const tCommon = useTranslations("common");
  const tTask = useTranslations("task");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pastCollapsed, setPastCollapsed] = useState(true);
  const [postponeOpen, setPostponeOpen] = useState(false);
  const [postponing, setPostponing] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [addTaskDate, setAddTaskDate] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Past expanded: loaded day groups
  const [pastLoading, setPastLoading] = useState(false);
  const [expandedPastDates, setExpandedPastDates] = useState<LoadedDateGroup[]>([]);
  const [pastFilter, setPastFilter] = useState<number | "all">(5);

  // Future infinite scroll state
  const [futureLoadedDates, setFutureLoadedDates] = useState<string[]>(futureRemainingDates);
  const [futureLoadedGroups, setFutureLoadedGroups] = useState<LoadedDateGroup[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const todayStr = format(new Date(), "yyyy-MM-dd");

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
        setExpandedPastDates(result);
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
      const BATCH_SIZE = 10;
      const datesToLoad = futureLoadedDates.slice(0, 30); // load up to 30 dates at a time
      const remainingDates = futureLoadedDates.slice(30);

      const startDate = datesToLoad[0];
      const endDate = datesToLoad[datesToLoad.length - 1];
      const result = await getTasksByDateRange(planId, startDate, endDate);

      if (result) {
        setFutureLoadedGroups((prev) => [...prev, ...result]);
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

  // Past stats
  const pastTotalTasks = pastSummaries.reduce((sum, s) => sum + s.totalTasks, 0);
  const pastCompletedTasks = pastSummaries.reduce((sum, s) => sum + s.completedTasks, 0);

  // All tasks for export (today + future loaded)
  const allTasksForExport = [
    ...todayTasks,
    ...futureTasks,
    ...futureLoadedGroups.flatMap((g) => g.tasks),
  ];

  const handleExport = async () => {
    setExporting(true);
    try {
      const tasks = await getAllTasksForExport(planId);
      if (!tasks || tasks.length === 0) {
        toast.info(tCommon("exportEmpty")); // We might need to add this key or just use fallback
        return;
      }

      const data = tasks
        .map((t) => ({
          "日期": t.planDate,
          "任务类型": t.taskType === "daily" ? tTask("dailyTask") : tTask("longtermTask"),
          "任务标题": t.title,
          "备注": t.note || "",
          "进度": `${t.progress}%`,
          "是否完成": t.isCompleted ? "是" : "否",
          "完成时间": t.completedAt ? format(new Date(t.completedAt), "yyyy-MM-dd HH:mm") : "",
          "创建时间": t.createdAt ? format(new Date(t.createdAt), "yyyy-MM-dd HH:mm") : "",
        }));
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = [
        { wch: 12 }, { wch: 12 }, { wch: 25 }, { wch: 30 }, { wch: 8 },
        { wch: 8 }, { wch: 18 }, { wch: 18 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "任务列表");
      XLSX.writeFile(wb, `${planTitle || "PlanFlow"}_全部任务导出.xlsx`);
    } catch (err) {
      console.error(err);
      toast.error(tCommon("delete")); // Generic error fallback
    } finally {
      setExporting(false);
    }
  };

  const handlePostpone = async () => {
    setPostponing(true);
    try {
      const result = await postponeTasks(planId);
      if (result.success) {
        const count = result.count ?? 0;
        if (count > 0) {
          toast.success(tTask("postponeSuccess", { count }));
        } else {
          toast.info(tTask("postponeNoTasks"));
        }
        onRefresh();
      }
    } catch {
      toast.error(tCommon("delete"));
    } finally {
      setPostponing(false);
      setPostponeOpen(false);
    }
  };

  const handleAdvance = async () => {
    setAdvancing(true);
    try {
      const result = await advanceTasks(planId);
      if (result.success) {
        const count = result.count ?? 0;
        if (count > 0) {
          toast.success(tTask("advanceSuccess", { count }));
        } else {
          toast.info(tTask("advanceNoTasks"));
        }
        onRefresh();
      }
    } catch {
      toast.error(tCommon("delete"));
    } finally {
      setAdvancing(false);
      setAdvanceOpen(false);
    }
  };

  const existingDates = [
    ...pastSummaries.map((s) => s.date),
    ...todayDates,
    ...futureDates,
    ...futureLoadedGroups.map((g) => g.date),
  ];

  const isEmpty = pastSummaries.length === 0 && todayTasks.length === 0 && futureTasks.length === 0;

  return (
    <div className="space-y-6">
      {/* Action buttons */}
      <div className="flex justify-end gap-1.5 sm:gap-2 flex-wrap">
        <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting} className="h-8 px-2 sm:px-3">
          {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin sm:mr-1.5" /> : <Download className="h-3.5 w-3.5 sm:mr-1.5" />}
          <span className="hidden sm:inline">{tCommon("export")}</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => setImportOpen(true)} className="h-8 px-2 sm:px-3">
          <FileSpreadsheet className="h-3.5 w-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">{tCommon("import")}</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => setAdvanceOpen(true)} className="h-8 px-2 sm:px-3">
          <ArrowLeft className="h-3.5 w-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">{tTask("advance")}</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => setPostponeOpen(true)} className="h-8 px-2 sm:px-3">
          <ArrowRight className="h-3.5 w-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">{tTask("postpone")}</span>
        </Button>
        <Button size="sm" onClick={() => {
          setAddTaskDate(null);
          setAddOpen(true);
        }} className="h-8 px-2 sm:px-3">
          <Plus className="h-3.5 w-3.5 sm:mr-1.5" />
          <span className="hidden sm:inline">{tTask("addTask")}</span>
        </Button>
      </div>

      {/* Past tasks: collapsed summary */}
      {pastSummaries.length > 0 && (
        <Card
          className="select-none hover:shadow-sm transition-shadow"
        >
          <div 
            className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 sm:px-5 sm:py-3 gap-3"
          >
            <div 
              className="flex items-center gap-2 cursor-pointer flex-1"
              onClick={() => {
                if (!pastCollapsed && expandedPastDates.length > 0) {
                  setPastCollapsed(true);
                } else {
                  handleExpandPast();
                }
              }}
            >
              {pastCollapsed ? (
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <span className="text-sm font-medium">{t("pastTasks")}</span>
              <Badge variant="secondary" className="text-xs ml-1">
                {t("pastDays", { count: pastSummaries.length })}
              </Badge>
              {pastLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground ml-1" />}
            </div>

            <div className="flex items-center gap-1.5 self-end sm:self-auto">
              {[5, 10, 30, "all"].map((f) => (
                <Button
                  key={f}
                  variant={pastFilter === f ? "default" : "outline"}
                  size="sm"
                  className="h-7 px-2.5 text-[10px] sm:text-xs font-normal"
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
            
            <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground ml-2">
              <span>{t("tasksCompleted", { completed: pastCompletedTasks, total: pastTotalTasks })}</span>
            </div>
          </div>
        </Card>
      )}

      {/* Past tasks expanded content */}
      {!pastCollapsed && expandedPastDates.length > 0 && (
        <div className="space-y-4 sm:space-y-3 pl-2 border-l-2 border-muted ml-2">
          {expandedPastDates.map((group) => (
            <PlanDayGroup
              key={group.date}
              date={group.date}
              tasks={group.tasks}
              defaultCollapsed={false}
              onRefresh={onRefresh}
              longtermCompletionsMap={longtermCompletionsMap}
              onAddTask={(d) => {
                setAddTaskDate(d);
                setAddOpen(true);
              }}
            />
          ))}
        </div>
      )}

      {/* Today */}
      {todayDates.map((date) => {
        const dateTasks = todayGrouped.get(date) || [];
        return (
          <PlanDayGroup
            key={date}
            date={date}
            tasks={dateTasks}
            defaultCollapsed={false}
            onRefresh={onRefresh}
            longtermCompletionsMap={longtermCompletionsMap}
            onAddTask={(d) => {
              setAddTaskDate(d);
              setAddOpen(true);
            }}
          />
        );
      })}

      {/* Future tasks (initial batch) */}
      {futureDates.map((date) => {
        const dateTasks = futureGrouped.get(date) || [];
        return (
          <PlanDayGroup
            key={date}
            date={date}
            tasks={dateTasks}
            defaultCollapsed={false}
            onRefresh={onRefresh}
            longtermCompletionsMap={longtermCompletionsMap}
            onAddTask={(d) => {
              setAddTaskDate(d);
              setAddOpen(true);
            }}
          />
        );
      })}

      {/* Future tasks (loaded on demand) */}
      {futureLoadedGroups.map((group) => (
        <PlanDayGroup
          key={group.date}
          date={group.date}
          tasks={group.tasks}
          defaultCollapsed={false}
          onRefresh={onRefresh}
          longtermCompletionsMap={longtermCompletionsMap}
          onAddTask={(d) => {
            setAddTaskDate(d);
            setAddOpen(true);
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

      {/* Empty state */}
      {isEmpty && (
        <div className="text-center py-16">
          <p className="text-muted-foreground mb-4">{t("noTasks")}</p>
        </div>
      )}

      <AddTaskDialog
        planId={planId}
        existingDates={existingDates}
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setAddTaskDate(null);
        }}
        onRefresh={onRefresh}
        defaultDate={addTaskDate}
      />
      <BulkImportDialog
        planId={planId}
        open={importOpen}
        onOpenChange={setImportOpen}
        onRefresh={onRefresh}
      />

      {/* Postpone confirmation */}
      <AlertDialog open={postponeOpen} onOpenChange={setPostponeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tTask("postponeConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tTask("postponeConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePostpone}
              disabled={postponing}
            >
              {postponing && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              {tCommon("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Advance confirmation */}
      <AlertDialog open={advanceOpen} onOpenChange={setAdvanceOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tTask("advanceConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tTask("advanceConfirmDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleAdvance}
              disabled={advancing}
            >
              {advancing && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              {tCommon("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
