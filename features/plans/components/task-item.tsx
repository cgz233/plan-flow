"use client";

import { useState } from "react";
import type { MouseEvent } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { format, parseISO } from "date-fns";
import { zhCN, enUS } from "date-fns/locale";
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
import { ProgressSelector } from "./progress-selector";
import { TaskEditDialog } from "./task-edit-dialog";
import { TaskViewDialog } from "./task-view-dialog";

import { TaskFocusSummary } from "./task-focus-summary";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { updateTaskProgress, deleteTask, completeLongtermTask, uncompleteLongtermTask } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Trash2, Loader2, Pencil, CalendarClock, X, Circle, TimerReset } from "lucide-react";
import type { PlanTask } from "@/db/schema";

type FocusAwareTask = PlanTask & { focusMinutes?: number };

interface TaskItemProps {
  task: PlanTask;
  displayIndex: number;
  onRefresh?: () => Promise<void>;
  longtermCompletedToday?: boolean;
  longtermDailyNote?: string | null;
  longtermDate?: string;
  dragProps?: {
    attributes: Record<string, any> | undefined;
    listeners: Record<string, any> | undefined;
    setActivatorNodeRef: (node: HTMLElement | null) => void;
  };
}

export function TaskItem({ task, displayIndex, onRefresh, longtermCompletedToday, longtermDailyNote, longtermDate, dragProps }: TaskItemProps) {
  const t = useTranslations("task");
  const tFocus = useTranslations("focus");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [isLoading, setIsLoading] = useState(false);
  const [optimisticProgress, setOptimisticProgress] = useState(task.progress);
  const [optimisticCompleted, setOptimisticCompleted] = useState(task.isCompleted);
  const [optimisticLongtermDone, setOptimisticLongtermDone] = useState(longtermCompletedToday);
  const [editOpen, setEditOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [dailyNote, setDailyNote] = useState(longtermDailyNote || "");

  const isLongterm = task.taskType === "longterm";
  const targetDate = isLongterm ? longtermDate : task.planDate;
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const isFutureDate = targetDate ? targetDate > todayStr : false;

  const focusMinutes = (task as FocusAwareTask).focusMinutes || 0;
  const openViewFromTaskClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (
      target.closest(
        "button, a, input, textarea, select, [role='button'], [data-task-inline-action]"
      )
    ) {
      return;
    }
    setViewOpen(true);
  };

  const longtermBadgeText = (() => {
    if (!isLongterm) return "";
    const dateFnsLocale = locale === "zh" ? zhCN : enUS;
    if (task.endDate) {
      const start = format(parseISO(task.startDate || task.planDate), "M月d日", { locale: dateFnsLocale });
      const end = format(parseISO(task.endDate), "M月d日", { locale: dateFnsLocale });
      return `${start} - ${end}`;
    }
    return t("longtermBadge");
  })();

  const handleProgressChange = async (progress: number) => {
    setIsLoading(true);
    setOptimisticProgress(progress);
    setOptimisticCompleted(progress === 100);

    try {
      await updateTaskProgress({ taskId: task.id, progress });
      toast.success(progress === 100 ? t("taskCompleted") : t("progressUpdated", { progress }));
      await onRefresh?.();
    } catch {
      setOptimisticProgress(task.progress);
      setOptimisticCompleted(task.isCompleted);
      toast.error(tCommon("loading"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLongtermComplete = async () => {
    if (!longtermDate) return;
    setIsLoading(true);
    setOptimisticLongtermDone(true);

    try {
      await completeLongtermTask(task.id, longtermDate, dailyNote || undefined);
      toast.success(t("todayCompleted"));
      await onRefresh?.();
    } catch {
      setOptimisticLongtermDone(false);
      toast.error(tCommon("loading"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveNote = async () => {
    if (!longtermDate) return;
    
    if (dailyNote === longtermDailyNote && dailyNote !== "") {
      setIsEditingNote(false);
      return;
    }
    
    setIsLoading(true);
    try {
      await completeLongtermTask(task.id, longtermDate, dailyNote || undefined);
      setIsEditingNote(false);
      await onRefresh?.();
    } catch {
      setDailyNote(longtermDailyNote || "");
      toast.error(tCommon("loading"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLongtermUncomplete = async () => {
    if (!longtermDate) return;
    setIsLoading(true);
    setOptimisticLongtermDone(false);

    try {
      await uncompleteLongtermTask(task.id, longtermDate);
      toast.success(t("todayUncompleted"));
      await onRefresh?.();
    } catch {
      setOptimisticLongtermDone(true);
      toast.error(tCommon("loading"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    setIsLoading(true);
    try {
      await deleteTask(task.id);
      toast.success(t("deleted"));
      await onRefresh?.();
    } catch {
      toast.error(tCommon("loading"));
    } finally {
      setIsLoading(false);
    }
  };

  // Longterm task rendering
  if (isLongterm) {
    return (
      <>
        {/* Desktop layout */}
        <div className="hidden min-h-[5.5rem] sm:flex items-center gap-4 p-4 rounded-lg border bg-card hover:shadow-sm transition-shadow cursor-pointer">
          <div
            ref={dragProps?.setActivatorNodeRef}
            {...dragProps?.listeners}
            className={`flex items-center justify-center w-7 h-7 rounded bg-muted/50 text-sm font-mono text-muted-foreground shrink-0 transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted hover:text-foreground touch-none" : ""}`}
            tabIndex={-1}
          >
            {displayIndex}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0 max-w-full" onClick={openViewFromTaskClick}>
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={`min-w-0 shrink truncate font-medium ${optimisticLongtermDone ? "line-through text-muted-foreground" : ""}`}>
                      {task.title}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" align="start" className="max-w-[360px]">
                    <p className="whitespace-pre-wrap">{task.title}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <TaskFocusSummary taskId={task.id} date={targetDate} minutes={focusMinutes} />
              <Badge variant="outline" className="h-6 shrink-0 px-2 text-xs gap-1">
                <CalendarClock className="h-3 w-3" />
                {longtermBadgeText}
              </Badge>
            </div>

            {optimisticLongtermDone && (
              <div className="mt-1.5" onClick={(e) => e.stopPropagation()}>
                {isEditingNote ? (
                  <Input
                    value={dailyNote}
                    onChange={(e) => setDailyNote(e.target.value)}
                    onBlur={handleSaveNote}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveNote();
                      if (e.key === "Escape") {
                        setDailyNote(longtermDailyNote || "");
                        setIsEditingNote(false);
                      }
                    }}
                    placeholder={t("dailyNote")}
                    className="h-7 text-xs px-2 w-full max-w-[240px]"
                    autoFocus
                  />
                ) : (
                  <div 
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => setIsEditingNote(true)}
                  >
                    <Pencil className="h-3 w-3 opacity-60 shrink-0" />
                    <span className="truncate max-w-[220px]">
                      {dailyNote || t("addDailyNotePlaceholder")}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            {optimisticLongtermDone && !isEditingNote && (
              <Badge variant="success" className="shrink-0 text-xs">
                {t("completedToday")}
              </Badge>
            )}

            {!isEditingNote && !isFutureDate && (
              <Button
                variant={optimisticLongtermDone ? "ghost" : "outline"}
                size="sm"
                onClick={() => {
                  if (optimisticLongtermDone) {
                    handleLongtermUncomplete();
                  } else {
                    handleLongtermComplete();
                  }
                }}
                disabled={isLoading}
                className={`h-8 px-3 transition-all ${optimisticLongtermDone ? "text-muted-foreground hover:text-foreground" : "bg-card hover:bg-accent shadow-sm"}`}
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : optimisticLongtermDone ? (
                  <X className="h-3.5 w-3.5 mr-1.5" />
                ) : (
                  <Circle className="h-3.5 w-3.5 mr-1.5" />
                )}
                <span className="text-xs font-medium">{optimisticLongtermDone ? t("uncomplete") : t("completeToday")}</span>
              </Button>
            )}

            <div className="flex items-center gap-0.5">


              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditOpen(true)}
                disabled={isLoading}
                className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100"
              >
                <Pencil className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDeleteAlertOpen(true)}
                disabled={isLoading}
                className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Mobile layout */}
        <div className="sm:hidden min-h-[8.25rem] rounded-lg border bg-card overflow-hidden cursor-pointer">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div
              ref={dragProps?.setActivatorNodeRef}
              {...dragProps?.listeners}
              className={`inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1.5 rounded bg-muted text-xs font-medium text-muted-foreground transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted/80 hover:text-foreground touch-none" : ""}`}
              tabIndex={-1}
            >
              {displayIndex}
            </div>
          </div>

          <div className="px-4 pb-3">
            <div className="flex items-center gap-2 min-w-0 max-w-full" onClick={openViewFromTaskClick}>
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className={`min-w-0 shrink truncate font-medium ${optimisticLongtermDone ? "line-through text-muted-foreground" : ""}`}>
                      {task.title}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="top" align="start" className="max-w-[280px]">
                    <p className="whitespace-pre-wrap">{task.title}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <TaskFocusSummary taskId={task.id} date={targetDate} minutes={focusMinutes} />
              <Badge variant="outline" className="h-6 shrink-0 px-2 text-xs gap-1">
                <CalendarClock className="h-3 w-3" />
                {longtermBadgeText}
              </Badge>
            </div>
            {optimisticLongtermDone && (
              <div className="mt-1.5" onClick={(e) => e.stopPropagation()}>
                {isEditingNote ? (
                  <Input
                    value={dailyNote}
                    onChange={(e) => setDailyNote(e.target.value)}
                    onBlur={handleSaveNote}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveNote();
                      if (e.key === "Escape") {
                        setDailyNote(longtermDailyNote || "");
                        setIsEditingNote(false);
                      }
                    }}
                    placeholder={t("dailyNote")}
                    className="h-8 text-sm px-3 w-full"
                    autoFocus
                  />
                ) : (
                  <div 
                    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    onClick={() => setIsEditingNote(true)}
                  >
                    <Pencil className="h-3.5 w-3.5 opacity-60 shrink-0" />
                    <span className="truncate">
                      {dailyNote || t("addDailyNotePlaceholder")}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 px-4 pb-4">
            {optimisticLongtermDone && !isEditingNote && (
              <Badge variant="success" className="shrink-0 text-xs">
                {t("completedToday")}
              </Badge>
            )}

            {!isEditingNote && !isFutureDate && (
              <Button
                variant={optimisticLongtermDone ? "ghost" : "outline"}
                size="sm"
                onClick={() => {
                  if (optimisticLongtermDone) {
                    handleLongtermUncomplete();
                  } else {
                    handleLongtermComplete();
                  }
                }}
                disabled={isLoading}
                className={`h-8 flex-1 transition-all ${optimisticLongtermDone ? "text-muted-foreground" : "bg-card shadow-sm"}`}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : optimisticLongtermDone ? (
                  <X className="h-4 w-4 mr-1.5" />
                ) : (
                  <Circle className="h-4 w-4 mr-1.5" />
                )}
                <span className="text-xs font-medium">{optimisticLongtermDone ? t("uncomplete") : t("completeToday")}</span>
              </Button>
            )}

            <div className="flex items-center gap-1 ml-auto">


              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditOpen(true)}
                disabled={isLoading}
                className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100"
              >
                <Pencil className="h-4 w-4" />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDeleteAlertOpen(true)}
                disabled={isLoading}
                className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-70 hover:opacity-100"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("deleteConfirm")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("deleteLongtermConfirmDesc", { title: task.title })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <TaskEditDialog
          task={task}
          open={editOpen}
          onOpenChange={setEditOpen}
          onRefresh={onRefresh}
        />

        <TaskViewDialog
          task={task}
          open={viewOpen}
          onOpenChange={setViewOpen}
        />
      </>
    );
  }

  // Daily task rendering (original)
  return (
    <>
      {/* Desktop layout: single horizontal row */}
      <div className="hidden min-h-[5.5rem] sm:flex items-center gap-4 p-4 rounded-lg border bg-card hover:shadow-sm transition-shadow cursor-pointer">
        <div
          ref={dragProps?.setActivatorNodeRef}
          {...dragProps?.listeners}
          className={`flex items-center justify-center w-7 h-7 rounded bg-muted/50 text-sm font-mono text-muted-foreground shrink-0 transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted hover:text-foreground touch-none" : ""}`}
          tabIndex={-1}
        >
          {displayIndex}
        </div>

        <div
          className="min-w-0 flex-1"
          onClick={openViewFromTaskClick}
        >
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={`truncate font-medium ${
                    optimisticCompleted ? "line-through text-muted-foreground" : ""
                  }`}
                >
                  {task.title}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" align="start" className="max-w-[360px]">
                <p className="whitespace-pre-wrap">{task.title}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span className="ml-2 inline-flex align-middle">
            <TaskFocusSummary taskId={task.id} date={targetDate} minutes={focusMinutes} />
          </span>

          {task.note && (
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="mt-1 truncate text-sm text-muted-foreground">{task.note}</p>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start" className="max-w-[360px]">
                  <p className="whitespace-pre-wrap">{task.note}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        {optimisticCompleted && (
          <Badge variant="success" className="shrink-0 text-xs">
            {t("completedToday")}
          </Badge>
        )}

        {!isFutureDate && (
          <ProgressSelector
            value={optimisticProgress}
            onChange={handleProgressChange}
            disabled={isLoading}
          />
        )}

        <div className="flex items-center gap-1 shrink-0 ml-2">


          <Button
            variant="ghost"
            size="icon"
            onClick={() => setEditOpen(true)}
            disabled={isLoading}
            className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100"
          >
            <Pencil className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteAlertOpen(true)}
            disabled={isLoading}
            className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Mobile layout: stacked */}
      <div className="sm:hidden min-h-[8.25rem] rounded-lg border bg-card overflow-hidden cursor-pointer">
        {/* Index badge at top */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <div 
            ref={dragProps?.setActivatorNodeRef}
            {...dragProps?.listeners}
            className={`inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1.5 rounded bg-muted text-xs font-medium text-muted-foreground transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted/80 hover:text-foreground touch-none" : ""}`}
            tabIndex={-1}
          >
            {displayIndex}
          </div>
          {optimisticCompleted && (
            <Badge variant="success" className="text-xs">
              {t("completedToday")}
            </Badge>
          )}
        </div>

        {/* Title + Note */}
        <div className="px-4 pb-3" onClick={openViewFromTaskClick}>
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className={`font-medium truncate ${
                    optimisticCompleted ? "line-through text-muted-foreground" : ""
                  }`}
                >
                  {task.title}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" align="start" className="max-w-[280px]">
                <p className="whitespace-pre-wrap">{task.title}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span className="ml-2 inline-flex align-middle">
            <TaskFocusSummary taskId={task.id} date={targetDate} minutes={focusMinutes} />
          </span>
          {task.note && (
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="text-sm text-muted-foreground mt-1 truncate">{task.note}</p>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start" className="max-w-[280px]">
                  <p className="whitespace-pre-wrap">{task.note}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        <div className="flex items-center gap-2 px-4 pb-4">
          {!isFutureDate && (
            <div className="min-w-0 flex-1">
              <ProgressSelector
                value={optimisticProgress}
                onChange={handleProgressChange}
                disabled={isLoading}
              />
            </div>
          )}

          <div className="ml-auto flex items-center gap-1 shrink-0">

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setEditOpen(true)}
              disabled={isLoading}
              className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeleteAlertOpen(true)}
              disabled={isLoading}
              className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-70 hover:opacity-100"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <AlertDialog open={deleteAlertOpen} onOpenChange={setDeleteAlertOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteConfirm")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteConfirmDesc", { title: task.title })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {tCommon("delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TaskEditDialog
        task={task}
        open={editOpen}
        onOpenChange={setEditOpen}
        onRefresh={onRefresh}
      />

      <TaskViewDialog
        task={task}
        open={viewOpen}
        onOpenChange={setViewOpen}
      />
    </>
  );
}
