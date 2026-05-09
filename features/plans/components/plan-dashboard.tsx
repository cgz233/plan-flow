"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PlanDayGroup } from "./plan-day-group";
import { AddTaskDialog } from "./add-task-dialog";
import { BulkImportDialog } from "./bulk-import-dialog";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, FileSpreadsheet, Download, ChevronDown, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import * as XLSX from "xlsx";
import type { PlanTask } from "@/db/schema";

interface PlanDashboardProps {
  planId: string;
  planTitle: string;
  planDescription: string | null;
  tasks: PlanTask[];
  longtermCompletionsMap?: Record<string, Record<string, { dailyNote: string | null }>>;
  onRefresh: () => Promise<void>;
}

export function PlanDashboard({ planId, planTitle, tasks, longtermCompletionsMap = {}, onRefresh }: PlanDashboardProps) {
  const t = useTranslations("plan");
  const tCommon = useTranslations("common");
  const tTask = useTranslations("task");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pastCollapsed, setPastCollapsed] = useState(true);

  const todayStr = format(new Date(), "yyyy-MM-dd");

  // Separate daily and longterm tasks
  const dailyTasks = tasks.filter((t) => t.taskType !== "longterm");
  const longtermTasks = tasks.filter((t) => t.taskType === "longterm");

  // Group daily tasks by date
  const tasksByDate = new Map<string, PlanTask[]>();
  for (const task of dailyTasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
  }

  // For longterm tasks, add them to every date in their range
  for (const lt of longtermTasks) {
    const start = lt.startDate || lt.planDate;
    const end = lt.endDate || todayStr;
    const effectiveEnd = end > todayStr && !lt.endDate ? todayStr : end;

    if (start <= effectiveEnd) {
      try {
        const startDate = new Date(start + "T00:00:00");
        const endDate = new Date(effectiveEnd + "T00:00:00");
        const current = new Date(startDate);
        while (current <= endDate) {
          const dateStr = format(current, "yyyy-MM-dd");
          const existing = tasksByDate.get(dateStr) || [];
          if (!existing.find((t) => t.id === lt.id)) {
            existing.push(lt);
            tasksByDate.set(dateStr, existing);
          }
          current.setDate(current.getDate() + 1);
        }
      } catch {
        const existing = tasksByDate.get(lt.planDate) || [];
        if (!existing.find((t) => t.id === lt.id)) {
          existing.push(lt);
          tasksByDate.set(lt.planDate, existing);
        }
      }
    }
  }

  // Sort tasks within each date
  for (const [, dateTasks] of tasksByDate) {
    dateTasks.sort((a, b) => {
      if (a.taskType === "longterm" && b.taskType !== "longterm") return 1;
      if (a.taskType !== "longterm" && b.taskType === "longterm") return -1;
      return a.sortOrder - b.sortOrder;
    });
  }

  // Categorize dates
  const pastDates: string[] = [];
  const todayDates: string[] = [];
  const futureDates: string[] = [];

  for (const [date] of tasksByDate) {
    if (date < todayStr) {
      pastDates.push(date);
    } else if (date === todayStr) {
      todayDates.push(date);
    } else {
      futureDates.push(date);
    }
  }

  pastDates.sort();
  todayDates.sort();
  futureDates.sort();

  const allDates = [...pastDates, ...todayDates, ...futureDates];
  const existingDates = allDates.length > 0 ? allDates : [];

  // Past tasks stats (only daily tasks)
  const pastTasks = pastDates.flatMap((d) => (tasksByDate.get(d) || []).filter((t) => t.taskType !== "longterm"));
  const pastCompleted = pastTasks.filter((t) => t.isCompleted).length;

  const handleExport = () => {
    if (tasks.length === 0) return;
    const data = tasks
      .sort((a, b) => a.planDate.localeCompare(b.planDate) || a.sortOrder - b.sortOrder)
      .map((t) => ({
        "日期": t.planDate,
        "任务标题": t.title,
        "备注": t.note || "",
        "进度": `${t.progress}%`,
        "是否完成": t.isCompleted ? "是" : "否",
        "完成时间": t.completedAt ? format(new Date(t.completedAt), "yyyy-MM-dd HH:mm") : "",
        "创建时间": t.createdAt ? format(new Date(t.createdAt), "yyyy-MM-dd HH:mm") : "",
      }));
    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] = [
      { wch: 12 }, { wch: 25 }, { wch: 30 }, { wch: 8 },
      { wch: 8 }, { wch: 18 }, { wch: 18 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "任务列表");
    XLSX.writeFile(wb, `${planTitle || "PlanFlow"}_任务导出.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Action buttons */}
      <div className="flex justify-end gap-2 flex-wrap">
        <Button variant="outline" size="sm" onClick={handleExport} disabled={tasks.length === 0}>
          <Download className="h-4 w-4 mr-1.5" />
          {tCommon("export")}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          {tCommon("import")}
        </Button>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4 mr-1.5" />
          {tTask("addTask")}
        </Button>
      </div>

      {/* Past tasks: single collapsed container */}
      {pastDates.length > 0 && (
        <Card
          className="cursor-pointer select-none hover:shadow-sm transition-shadow"
          onClick={() => setPastCollapsed(!pastCollapsed)}
        >
          <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-4">
            <div className="flex items-center gap-2">
              {pastCollapsed ? (
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <span className="text-sm font-medium">{t("pastTasks")}</span>
              <Badge variant="secondary" className="text-xs ml-1">
                {t("pastDays", { count: pastDates.length })}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{t("tasksCompleted", { completed: pastCompleted, total: pastTasks.length })}</span>
            </div>
          </div>
        </Card>
      )}

      {/* Past tasks expanded content */}
      {!pastCollapsed && pastDates.length > 0 && (
        <div className="space-y-4 sm:space-y-3 pl-2 border-l-2 border-muted ml-2">
          {pastDates.map((date) => {
            const dateTasks = tasksByDate.get(date) || [];
            return (
              <PlanDayGroup key={date} date={date} tasks={dateTasks} defaultCollapsed={false} onRefresh={onRefresh} longtermCompletionsMap={longtermCompletionsMap} />
            );
          })}
        </div>
      )}

      {/* Today + Future */}
      <div className="space-y-6 sm:space-y-5">
        {[...todayDates, ...futureDates].map((date) => {
          const dateTasks = tasksByDate.get(date) || [];
          return (
            <PlanDayGroup key={date} date={date} tasks={dateTasks} defaultCollapsed={false} onRefresh={onRefresh} longtermCompletionsMap={longtermCompletionsMap} />
          );
        })}
      </div>

      {/* Empty state */}
      {tasks.length === 0 && (
        <div className="text-center py-16">
          <p className="text-muted-foreground mb-4">{t("noTasks")}</p>
        </div>
      )}

      <AddTaskDialog
        planId={planId}
        existingDates={existingDates}
        open={addOpen}
        onOpenChange={setAddOpen}
        onRefresh={onRefresh}
      />
      <BulkImportDialog
        planId={planId}
        open={importOpen}
        onOpenChange={setImportOpen}
        onRefresh={onRefresh}
      />
    </div>
  );
}
