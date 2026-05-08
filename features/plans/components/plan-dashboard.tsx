"use client";

import { useState } from "react";
import { PlanDayGroup } from "./plan-day-group";
import { AddTaskDialog } from "./add-task-dialog";
import { BulkImportDialog } from "./bulk-import-dialog";
import { Button } from "@/components/ui/button";
import { Plus, FileSpreadsheet } from "lucide-react";
import type { PlanTask } from "@/db/schema";

interface PlanDashboardProps {
  planId: string;
  planTitle: string;
  planDescription: string | null;
  tasks: PlanTask[];
}

export function PlanDashboard({ planId, tasks }: PlanDashboardProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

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

  // Separate incomplete and complete dates
  const incompleteDates: string[] = [];
  const completedDates: string[] = [];
  for (const [date, dateTasks] of tasksByDate) {
    const allDone = dateTasks.length > 0 && dateTasks.every((t) => t.isCompleted);
    if (allDone) {
      completedDates.push(date);
    } else {
      incompleteDates.push(date);
    }
  }
  // Sort each group chronologically
  incompleteDates.sort();
  completedDates.sort();
  // Incomplete first, completed last
  const sortedDates = [...incompleteDates, ...completedDates];

  const existingDates = sortedDates.length > 0 ? sortedDates : [];

  return (
    <div className="space-y-6">
      {/* Action buttons */}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <FileSpreadsheet className="h-4 w-4 mr-1.5" />
          批量导入
        </Button>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4 mr-1.5" />
          添加任务
        </Button>
      </div>

      {/* Day Groups */}
      <div className="space-y-6 sm:space-y-5">
        {sortedDates.map((date) => {
          const dateTasks = tasksByDate.get(date) || [];
          const allDone = dateTasks.length > 0 && dateTasks.every((t) => t.isCompleted);
          return (
            <PlanDayGroup
              key={date}
              date={date}
              tasks={dateTasks}
              defaultCollapsed={allDone}
            />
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
      />
      <BulkImportDialog
        planId={planId}
        open={importOpen}
        onOpenChange={setImportOpen}
      />
    </div>
  );
}
