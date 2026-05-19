"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { SortableTaskItem } from "./sortable-task-item";
import { CelebrationEffect } from "./celebration-effect";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { format, parseISO } from "date-fns";
import { zhCN, enUS } from "date-fns/locale";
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
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { updateTaskOrder } from "@/app/actions/tasks";
import { toast } from "sonner";

interface PlanDayGroupProps {
  date: string;
  tasks: PlanTask[];
  defaultCollapsed?: boolean;
  onRefresh?: () => Promise<void>;
  longtermCompletionsMap?: Record<string, Record<string, { dailyNote: string | null }>>;
  onAddTask?: (date: string) => void;
}

export function PlanDayGroup({ date, tasks, defaultCollapsed = false, onRefresh, longtermCompletionsMap = {}, onAddTask }: PlanDayGroupProps) {
  const t = useTranslations("plan");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [showCelebration, setShowCelebration] = useState(false);
  const [localTasks, setLocalTasks] = useState(tasks);
  const [isMounted, setIsMounted] = useState(false);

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

  // Trigger celebration when today's tasks transition to all completed
  useEffect(() => {
    if (isToday && isAllCompleted && !prevAllCompletedRef.current) {
      setShowCelebration(true);
      const timer = setTimeout(() => setShowCelebration(false), 2500);
      return () => clearTimeout(timer);
    }
    prevAllCompletedRef.current = isAllCompleted;
  }, [isAllCompleted, isToday]);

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
      const oldIndex = localTasks.findIndex((i) => i.id === active.id);
      const newIndex = localTasks.findIndex((i) => i.id === over.id);
      const newItems = arrayMove(localTasks, oldIndex, newIndex);
      
      setLocalTasks(newItems);
      
      // Save to backend
      updateTaskOrder(newItems.map(i => i.id))
        .then(() => onRefresh?.())
        .catch(() => {
           toast.error(tCommon("loading"));
        });
    }
  };

  return (
    <Card className={`relative transition-all duration-300 ${
      isToday ? "border-primary/60 shadow-sm ring-1 ring-primary/20 bg-primary/[0.02]" : ""
    } ${
      isPast ? "opacity-80 bg-muted/30 border-dashed" : ""
    } ${
      isAllCompleted && isToday ? "border-green-400 bg-green-50/50 shadow-sm ring-1 ring-green-400/20" : ""
    } ${
      isAllCompleted && !isToday && !isPast ? "border-green-300 bg-green-50/40" : ""
    } ${
      isAllCompleted && isPast ? "border-green-200/60 bg-green-50/20 border-dashed opacity-85" : ""
    }`}>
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
            <CardTitle className={`flex items-center gap-2 ${isToday ? "text-lg text-primary font-bold" : isPast ? "text-base sm:text-lg text-muted-foreground" : "text-base sm:text-lg"}`}>
              {formattedDate}
              {isToday && (
                <Badge variant="default" className="h-5 px-1.5 text-[10px] bg-primary text-primary-foreground hover:bg-primary">
                  {locale === "zh" ? "今日" : "Today"}
                </Badge>
              )}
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
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={localTasks.map(t => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {localTasks.map((task, index) => (
                    <SortableTaskItem
                      key={`${task.id}-${date}`}
                      task={task}
                      displayIndex={index + 1}
                      onRefresh={onRefresh}
                      longtermCompletedToday={task.taskType === "longterm" ? !!longtermCompletionsMap[task.id]?.[date] : undefined}
                      longtermDailyNote={task.taskType === "longterm" ? longtermCompletionsMap[task.id]?.[date]?.dailyNote : undefined}
                      longtermDate={task.taskType === "longterm" ? date : undefined}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            ) : (
              localTasks.map((task, index) => (
                <SortableTaskItem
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
