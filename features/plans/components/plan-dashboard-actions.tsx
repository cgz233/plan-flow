"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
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
import { AddTaskDialog } from "./add-task-dialog";
import { BulkImportDialog } from "./bulk-import-dialog";
import { AgentDialog } from "@/features/agent/components/agent-dialog";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BrainCircuit,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
} from "lucide-react";
import { getAllTasksForExport } from "@/app/actions/plans";
import { advanceTasks, postponeTasks } from "@/app/actions/tasks";
import * as XLSX from "xlsx";
import type { PlanTask } from "@/db/schema";
import { cn } from "@/lib/utils";

interface PastDateSummary {
  date: string;
  totalTasks: number;
  completedTasks: number;
}

interface PlanDashboardActionsProviderProps {
  planId: string;
  planTitle: string;
  pastSummaries: PastDateSummary[];
  todayTasks: PlanTask[];
  futureTasks: PlanTask[];
  futureRemainingDates: string[];
  onRefresh: () => Promise<void>;
  children: React.ReactNode;
}

interface PlanDashboardActionsContextValue {
  openAddTask: (date?: string | null) => void;
  openImport: () => void;
  openPostpone: () => void;
  openAdvance: () => void;
  handleExport: () => Promise<void>;
  exporting: boolean;
  postponing: boolean;
  advancing: boolean;
}

const PlanDashboardActionsContext = createContext<PlanDashboardActionsContextValue | null>(null);

export function usePlanDashboardActions() {
  const context = useContext(PlanDashboardActionsContext);
  if (!context) {
    throw new Error("usePlanDashboardActions must be used within PlanDashboardActionsProvider");
  }
  return context;
}

export function PlanDashboardActionsProvider({
  planId,
  planTitle,
  pastSummaries,
  todayTasks,
  futureTasks,
  futureRemainingDates,
  onRefresh,
  children,
}: PlanDashboardActionsProviderProps) {
  const tCommon = useTranslations("common");
  const tTask = useTranslations("task");
  const tAgent = useTranslations("agent");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [postponeOpen, setPostponeOpen] = useState(false);
  const [postponing, setPostponing] = useState(false);
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [addTaskDate, setAddTaskDate] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const existingDates = useMemo(
    () => [
      ...new Set([
        ...pastSummaries.map((s) => s.date),
        ...todayTasks.map((task) => task.planDate),
        ...futureTasks.map((task) => task.planDate),
        ...futureRemainingDates,
      ]),
    ],
    [pastSummaries, todayTasks, futureTasks, futureRemainingDates]
  );

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const tasks = await getAllTasksForExport(planId);
      if (!tasks || tasks.length === 0) {
        toast.info(tCommon("exportEmpty"));
        return;
      }

      const data = tasks.map((task) => ({
        日期: task.planDate,
        任务类型: task.taskType === "daily" ? tTask("dailyTask") : tTask("longtermTask"),
        任务标题: task.title,
        备注: task.note || "",
        进度: `${task.progress}%`,
        是否完成: task.isCompleted ? "是" : "否",
        完成时间: task.completedAt ? format(new Date(task.completedAt), "yyyy-MM-dd HH:mm") : "",
        创建时间: task.createdAt ? format(new Date(task.createdAt), "yyyy-MM-dd HH:mm") : "",
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      ws["!cols"] = [
        { wch: 12 },
        { wch: 12 },
        { wch: 25 },
        { wch: 30 },
        { wch: 8 },
        { wch: 8 },
        { wch: 18 },
        { wch: 18 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "任务列表");
      XLSX.writeFile(wb, `${planTitle || "PlanFlow"}_全部任务导出.xlsx`);
    } catch (error) {
      console.error(error);
      toast.error(tCommon("delete"));
    } finally {
      setExporting(false);
    }
  }, [planId, planTitle, tCommon, tTask]);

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

  const contextValue: PlanDashboardActionsContextValue = {
    openAddTask: (date = null) => {
      setAddTaskDate(date);
      setAddOpen(true);
    },
    openImport: () => setImportOpen(true),
    openPostpone: () => setPostponeOpen(true),
    openAdvance: () => setAdvanceOpen(true),
    handleExport,
    exporting,
    postponing,
    advancing,
  };

  return (
    <PlanDashboardActionsContext.Provider value={contextValue}>
      {children}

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
      <BulkImportDialog planId={planId} open={importOpen} onOpenChange={setImportOpen} onRefresh={onRefresh} />
      <AgentDialog planId={planId} open={agentOpen} onOpenChange={setAgentOpen} onRefresh={onRefresh} />
      <Button
        type="button"
        onClick={() => setAgentOpen(true)}
        className="fixed bottom-6 right-6 z-40 h-14 rounded-full px-6 bg-primary text-primary-foreground shadow-xl shadow-primary/25 hover:shadow-2xl hover:shadow-primary/40 border-none transition-all hover:scale-105 hover:-translate-y-1 flex items-center gap-2.5 text-base font-semibold group ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-label={tAgent("entry")}
      >
        <div className="relative">
          <BrainCircuit className="h-5 w-5 transition-transform group-hover:scale-110 group-hover:-rotate-12 relative z-10" />
          <span className="absolute inset-0 rounded-full bg-primary-foreground/20 animate-ping opacity-75"></span>
        </div>
        <span>{tAgent("entry")}</span>
      </Button>

      <AlertDialog open={postponeOpen} onOpenChange={setPostponeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tTask("postponeConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>{tTask("postponeConfirmDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handlePostpone} disabled={postponing}>
              {postponing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {tCommon("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={advanceOpen} onOpenChange={setAdvanceOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tTask("advanceConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>{tTask("advanceConfirmDesc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleAdvance} disabled={advancing}>
              {advancing && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {tCommon("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PlanDashboardActionsContext.Provider>
  );
}

interface PlanDashboardActionsBarProps {
  className?: string;
  variant?: "default" | "sidebar";
}

export function PlanDashboardActionsBar({ className, variant = "default" }: PlanDashboardActionsBarProps) {
  const tCommon = useTranslations("common");
  const tTask = useTranslations("task");
  const { exporting, handleExport, openImport, openAdvance, openPostpone, openAddTask } = usePlanDashboardActions();
  const subtleOutlineButtonClassName =
    "h-9 w-full justify-center rounded-lg border-border/80 bg-background font-normal text-foreground/80 shadow-none hover:border-border hover:bg-accent/60 hover:text-foreground";

  if (variant === "sidebar") {
    return (
      <div className={cn("space-y-3", className)}>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={exporting}
            className={subtleOutlineButtonClassName}
          >
            {exporting ? <Loader2 className="mr-1.5 h-2.5 w-2.5 animate-spin" /> : <Download className="mr-1.5 h-2.5 w-2.5" />}
            <span>{tCommon("export")}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={openImport} className={subtleOutlineButtonClassName}>
            <FileSpreadsheet className="mr-1.5 h-2.5 w-2.5" />
            <span>{tCommon("import")}</span>
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" size="sm" onClick={openAdvance} className={subtleOutlineButtonClassName}>
            <ArrowLeft className="mr-1.5 h-2.5 w-2.5" />
            <span>{tTask("advance")}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={openPostpone} className={subtleOutlineButtonClassName}>
            <ArrowRight className="mr-1.5 h-2.5 w-2.5" />
            <span>{tTask("postpone")}</span>
          </Button>
        </div>
        <Button size="sm" onClick={() => openAddTask(null)} className="h-10 w-full justify-center rounded-lg font-normal shadow-none">
          <Plus className="mr-1.5 h-2.5 w-2.5" />
          <span>{tTask("addTask")}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className={className ?? "flex justify-end gap-2 sm:gap-2.5 flex-wrap"}>
      <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting} className="h-8 border-border/60 px-2.5 font-normal text-muted-foreground shadow-none hover:border-border hover:bg-accent/40 hover:text-foreground sm:px-3">
        {exporting ? <Loader2 className="h-3 w-3 animate-spin sm:mr-1.5" /> : <Download className="h-3 w-3 sm:mr-1.5" />}
        <span className="hidden sm:inline">{tCommon("export")}</span>
      </Button>
      <Button variant="outline" size="sm" onClick={openImport} className="h-8 border-border/60 px-2.5 font-normal text-muted-foreground shadow-none hover:border-border hover:bg-accent/40 hover:text-foreground sm:px-3">
        <FileSpreadsheet className="h-3 w-3 sm:mr-1.5" />
        <span className="hidden sm:inline">{tCommon("import")}</span>
      </Button>
      <Button variant="outline" size="sm" onClick={openAdvance} className="h-8 border-border/60 px-2.5 font-normal text-muted-foreground shadow-none hover:border-border hover:bg-accent/40 hover:text-foreground sm:px-3">
        <ArrowLeft className="h-3 w-3 sm:mr-1.5" />
        <span className="hidden sm:inline">{tTask("advance")}</span>
      </Button>
      <Button variant="outline" size="sm" onClick={openPostpone} className="h-8 border-border/60 px-2.5 font-normal text-muted-foreground shadow-none hover:border-border hover:bg-accent/40 hover:text-foreground sm:px-3">
        <ArrowRight className="h-3 w-3 sm:mr-1.5" />
        <span className="hidden sm:inline">{tTask("postpone")}</span>
      </Button>
      <Button size="sm" onClick={() => openAddTask(null)} className="h-8 px-2.5 font-normal shadow-none sm:px-3">
        <Plus className="h-3 w-3 sm:mr-1.5" />
        <span className="hidden sm:inline">{tTask("addTask")}</span>
      </Button>
    </div>
  );
}
