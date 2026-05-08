"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TaskItem } from "./task-item";
import { ChevronDown, ChevronRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { zhCN } from "date-fns/locale";
import type { PlanTask } from "@/db/schema";

interface PlanDayGroupProps {
  date: string;
  tasks: PlanTask[];
  defaultCollapsed?: boolean;
}

export function PlanDayGroup({ date, tasks, defaultCollapsed = false }: PlanDayGroupProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.isCompleted).length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const formattedDate = format(parseISO(date), "M月d日 EEEE", { locale: zhCN });
  const isAllCompleted = totalTasks > 0 && completedTasks === totalTasks;

  return (
    <Card className={isAllCompleted ? "border-green-200 bg-green-50/30" : ""}>
      <CardHeader
        className="pb-4 sm:pb-4 cursor-pointer select-none"
        onClick={() => setCollapsed(!collapsed)}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-2.5">
          <div className="flex items-center gap-2">
            {collapsed ? (
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
            )}
            <CardTitle className="text-base sm:text-lg">{formattedDate}</CardTitle>
          </div>
          <div className="flex items-center gap-3 flex-wrap pl-6 sm:pl-0">
            <Badge variant={isAllCompleted ? "success" : "secondary"} className="text-xs">
              {completedTasks}/{totalTasks} 已完成
            </Badge>
            <div className="flex items-center gap-2.5 min-w-[120px]">
              <Progress value={completionRate} className="h-2 flex-1" />
              <span className="text-sm text-muted-foreground w-10 text-right">
                {completionRate}%
              </span>
            </div>
          </div>
        </div>
      </CardHeader>
      {!collapsed && (
        <CardContent>
          <div className="space-y-4 sm:space-y-3">
            {tasks.map((task, index) => (
              <TaskItem key={task.id} task={task} displayIndex={index + 1} />
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
