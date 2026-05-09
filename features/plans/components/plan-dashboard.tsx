"use client";

import { useState } from "react";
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
  onRefresh: () => Promise<void>;
}

export function PlanDashboard({ planId, planTitle, tasks, onRefresh }: PlanDashboardProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pastCollapsed, setPastCollapsed] = useState(true);

  const todayStr = format(new Date(), "yyyy-MM-dd");

  // Group tasks by date
  const tasksByDate = new Map<string, PlanTask[]>();
  for (const task of tasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
  }

  // Sort tasks within each date
  for (const [, dateTasks] of tasksByDate) {
    dateTasks.sort((a, b) => a.sortOrder - b.sortOrder);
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

  // Past tasks stats
  const pastTasks = pastDates.flatMap((d) => tasksByDate.get(d) || []);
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
          导出
        </Button>
        <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          批量导入
        </Button>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4 mr-1.5" />
          添加任务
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
              <span className="text-sm font-medium">过去的学习任务</span>
              <Badge variant="secondary" className="text-xs ml-1">
                {pastDates.length} 天
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{pastCompleted}/{pastTasks.length} 已完成</span>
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
              <PlanDayGroup key={date} date={date} tasks={dateTasks} defaultCollapsed={false} onRefresh={onRefresh} />
            );
          })}
        </div>
      )}

      {/* Today + Future */}
      <div className="space-y-6 sm:space-y-5">
        {[...todayDates, ...futureDates].map((date) => {
          const dateTasks = tasksByDate.get(date) || [];
          return (
            <PlanDayGroup key={date} date={date} tasks={dateTasks} defaultCollapsed={false} onRefresh={onRefresh} />
          );
        })}
      </div>

      {/* Empty state */}
      {tasks.length === 0 && (
        <div className="text-center py-16">
          <p className="text-muted-foreground mb-4">暂无任务，点击上方按钮添加第一个任务</p>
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
