"use client";

import { useState, useEffect, useRef } from "react";
import type { MouseEvent } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { SortableTaskItem } from "./sortable-task-item";
import { TaskItem } from "./task-item";
import { CelebrationEffect } from "./celebration-effect";
import { FocusPanel } from "./focus-panel";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { format, parseISO } from "date-fns";
import { zhCN, enUS } from "date-fns/locale";
import type { PlanTask } from "@/db/schema";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useDroppable } from "@dnd-kit/core";

interface PlanDayGroupProps {
  planId: string;
  date: string;
  tasks: PlanTask[];
  defaultCollapsed?: boolean;
  onRefresh?: () => Promise<void>;
  longtermCompletionsMap?: Record<string, Record<string, { dailyNote: string | null }>>;
  onAddTask?: (date: string) => void;
  isDragOverDate?: boolean;
}

export function PlanDayGroup({ planId, date, tasks, defaultCollapsed = false, onRefresh, longtermCompletionsMap = {}, onAddTask, isDragOverDate = false }: PlanDayGroupProps) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [showCelebration, setShowCelebration] = useState(false);
  const [localTasks, setLocalTasks] = useState(tasks);
  const [isMounted, setIsMounted] = useState(false);
  const { setNodeRef, isOver } = useDroppable({
    id: `day:${date}`,
    data: {
      type: "day",
      date,
    },
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setLocalTasks(tasks);
  }, [tasks]);

  const prevAllCompletedRef = useRef(false);
  const totalTasks = localTasks.length;
  const completedTasks = localTasks.filter((task) => {
    if (task.taskType === "longterm") {
      return !!longtermCompletionsMap[task.id]?.[date];
    }
    return task.isCompleted;
  }).length;

  const totalProgress = localTasks.reduce((sum, task) => {
    if (task.taskType === "longterm") {
      return sum + (longtermCompletionsMap[task.id]?.[date] ? 100 : 0);
    }
    return sum + (task.progress || 0);
  }, 0);

  const completionRate = totalTasks > 0 ? Math.round(totalProgress / totalTasks) : 0;

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const isToday = date === todayStr;
  const isPast = date < todayStr;
  const dateFnsLocale = locale === "zh" ? zhCN : enUS;
  const formattedDate = format(parseISO(date), "M月d日 EEEE", { locale: dateFnsLocale });
  const isAllCompleted = totalTasks > 0 && completedTasks === totalTasks;
  const isDragTarget = isOver || isDragOverDate;
  const toggleCollapsedFromHeader = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (
      target.closest(
        "button, a, input, textarea, select, [role='button'], [data-day-header-action]"
      )
    ) {
      return;
    }
    setCollapsed((current) => !current);
  };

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
    <Card ref={setNodeRef} className={`relative origin-center transition-all duration-200 ease-out ${
      isToday ? "border-primary/60 shadow-sm ring-1 ring-primary/20 bg-primary/[0.02]" : ""
    } ${
      isPast ? "opacity-80 bg-muted/30 border-dashed" : ""
    } ${
      isAllCompleted && isToday ? "border-green-400 bg-green-50/50 shadow-sm ring-1 ring-green-400/20" : ""
    } ${
      isAllCompleted && !isToday && !isPast ? "border-green-300 bg-green-50/40" : ""
    } ${
      isAllCompleted && isPast ? "border-green-200/60 bg-green-50/20 border-dashed opacity-85" : ""
    } ${
      isDragTarget ? "scale-[1.015] shadow-lg ring-2 ring-primary/40" : ""
    }`}>
      {showCelebration && <CelebrationEffect />}
      <CardHeader
        className="pb-4 sm:pb-4 cursor-pointer select-none"
        onClick={toggleCollapsedFromHeader}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-2.5">
          <div className="flex items-center gap-2">
            {collapsed ? (
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
            )}
            <CardTitle className={`flex items-center gap-2 ${isToday ? "text-lg text-primary font-bold" : isPast ? "text-base sm:text-lg text-muted-foreground" : "text-base sm:text-lg"}`}>
              {formattedDate}
              {isToday && (
                <Badge variant="default" className="h-5 px-1.5 text-[10px] bg-primary text-primary-foreground hover:bg-primary">
                  {locale === "zh" ? "今日" : "Today"}
                </Badge>
              )}
              {isToday && <FocusPanel planId={planId} onRefresh={onRefresh} />}
            </CardTitle>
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
            {onAddTask && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddTask(date);
                }}
              >
                <Plus className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      {!collapsed && (
        <CardContent>
          <div className="space-y-4 sm:space-y-3">
            {isMounted ? (
                <SortableContext
                  items={localTasks.filter((task) => task.taskType === "daily").map(t => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {localTasks.map((task, index) => task.taskType === "daily" ? (
                    <SortableTaskItem
                      key={`${task.id}-${date}`}
                      task={task}
                      date={date}
                      displayIndex={index + 1}
                      onRefresh={onRefresh}
                    />
                  ) : (
                    <TaskItem
                      key={`${task.id}-${date}`}
                      task={task}
                      displayIndex={index + 1}
                      onRefresh={onRefresh}
                      longtermCompletedToday={!!longtermCompletionsMap[task.id]?.[date]}
                      longtermDailyNote={longtermCompletionsMap[task.id]?.[date]?.dailyNote}
                      longtermDate={date}
                    />
                  ))}
                </SortableContext>
            ) : (
              localTasks.map((task, index) => (
                <TaskItem
                  key={`${task.id}-${date}`}
                  task={task}
                  displayIndex={index + 1}
                  onRefresh={onRefresh}
                  longtermCompletedToday={task.taskType === "longterm" ? !!longtermCompletionsMap[task.id]?.[date] : undefined}
                  longtermDailyNote={task.taskType === "longterm" ? longtermCompletionsMap[task.id]?.[date]?.dailyNote : undefined}
                  longtermDate={task.taskType === "longterm" ? date : undefined}
                />
              ))
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
