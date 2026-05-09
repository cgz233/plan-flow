"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TaskItem } from "./task-item";
import { CelebrationEffect } from "./celebration-effect";
import { ChevronDown, ChevronRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { zhCN, enUS } from "date-fns/locale";
import type { PlanTask } from "@/db/schema";

interface PlanDayGroupProps {
  date: string;
  tasks: PlanTask[];
  defaultCollapsed?: boolean;
  onRefresh?: () => Promise<void>;
  longtermCompletionsMap?: Record<string, Record<string, { dailyNote: string | null }>>;
}

export function PlanDayGroup({ date, tasks, defaultCollapsed = false, onRefresh, longtermCompletionsMap = {} }: PlanDayGroupProps) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [showCelebration, setShowCelebration] = useState(false);
  const prevAllCompletedRef = useRef(false);
  const dailyTasksOnly = tasks.filter((t) => t.taskType !== "longterm");
  const totalTasks = dailyTasksOnly.length;
  const completedTasks = dailyTasksOnly.filter((t) => t.isCompleted).length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const isToday = date === todayStr;
  const dateFnsLocale = locale === "zh" ? zhCN : enUS;
  const formattedDate = format(parseISO(date), "M月d日 EEEE", { locale: dateFnsLocale });
  const isAllCompleted = totalTasks > 0 && completedTasks === totalTasks;

  // Trigger celebration when today's tasks transition to all completed
  useEffect(() => {
    if (isToday && isAllCompleted && !prevAllCompletedRef.current) {
      setShowCelebration(true);
      const timer = setTimeout(() => setShowCelebration(false), 2500);
      return () => clearTimeout(timer);
    }
    prevAllCompletedRef.current = isAllCompleted;
  }, [isAllCompleted, isToday]);

  return (
    <Card className={`relative ${isAllCompleted ? "border-green-200 bg-green-50/30" : ""}`}>
      {showCelebration && <CelebrationEffect />}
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
              {t("tasksCompleted", { completed: completedTasks, total: totalTasks })}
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
              <TaskItem
                key={`${task.id}-${date}`}
                task={task}
                displayIndex={index + 1}
                onRefresh={onRefresh}
                longtermCompletedToday={task.taskType === "longterm" ? !!longtermCompletionsMap[task.id]?.[date] : undefined}
                longtermDailyNote={task.taskType === "longterm" ? longtermCompletionsMap[task.id]?.[date]?.dailyNote : undefined}
                longtermDate={task.taskType === "longterm" ? date : undefined}
              />
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
