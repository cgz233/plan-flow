"use client";

import { useState } from "react";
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { updateTaskProgress, deleteTask, moveTaskDate, completeLongtermTask, uncompleteLongtermTask } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Check, Trash2, Loader2, Pencil, ChevronUp, ChevronDown, CalendarClock, X } from "lucide-react";
import type { PlanTask } from "@/db/schema";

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
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [isLoading, setIsLoading] = useState(false);
  const [optimisticProgress, setOptimisticProgress] = useState(task.progress);
  const [optimisticCompleted, setOptimisticCompleted] = useState(task.isCompleted);
  const [optimisticLongtermDone, setOptimisticLongtermDone] = useState(longtermCompletedToday);
  const [editOpen, setEditOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [dailyNote, setDailyNote] = useState(longtermDailyNote || "");

  const isLongterm = task.taskType === "longterm";
  const targetDate = isLongterm ? longtermDate : task.planDate;
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const isFutureDate = targetDate ? targetDate > todayStr : false;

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
      setShowNoteInput(false);
      await onRefresh?.();
    } catch {
      setOptimisticLongtermDone(false);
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

  const handleMoveDate = async (direction: "forward" | "backward") => {
    setIsLoading(true);
    try {
      const result = await moveTaskDate(task.id, direction);
      if (result.success) {
        toast.success(t("moved", { date: result.newDate }));
        await onRefresh?.();
      }
    } catch {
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
        <div className="hidden sm:flex items-center gap-4 p-4 rounded-lg border bg-card hover:shadow-sm transition-shadow">
          <div 
            ref={dragProps?.setActivatorNodeRef}
            {...dragProps?.listeners}
            className={`flex items-center justify-center w-7 h-7 rounded bg-muted/50 text-sm font-mono text-muted-foreground shrink-0 transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted hover:text-foreground touch-none" : ""}`}
            tabIndex={-1}
          >
            {displayIndex}
          </div>

          <div 
            className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
            onClick={() => setViewOpen(true)}
          >
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="font-medium truncate">{task.title}</span>
                </TooltipTrigger>
                <TooltipContent side="top" align="start" className="max-w-[300px]">
                  <p className="whitespace-pre-wrap">{task.title}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Badge variant="outline" className="shrink-0 text-xs gap-1">
              <CalendarClock className="h-3 w-3" />
              {longtermBadgeText}
            </Badge>
            {optimisticLongtermDone && (
              <>
                <Badge variant="success" className="shrink-0 text-xs">
                  {t("completedToday")}
                </Badge>
                {longtermDailyNote && (
                  <span className="text-sm text-green-700 bg-green-50 px-2 py-0.5 rounded truncate max-w-[200px]">{longtermDailyNote}</span>
                )}
              </>
            )}
            {task.note && (
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-sm text-muted-foreground truncate">{task.note}</span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start" className="max-w-[300px]">
                    <p className="whitespace-pre-wrap">{task.note}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>

          {/* Note input (when toggling) */}
          {showNoteInput && !optimisticLongtermDone && (
            <div className="flex items-center gap-2">
              <Input
                value={dailyNote}
                onChange={(e) => setDailyNote(e.target.value)}
                placeholder={t("dailyNote")}
                className="h-9 w-48"
                autoFocus
              />
              <Button size="sm" onClick={handleLongtermComplete} disabled={isLoading} className="h-9">
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                {tCommon("confirm")}
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setShowNoteInput(false)} className="h-9 w-9">
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            {!showNoteInput && !isFutureDate && (
              <Button
                variant={optimisticLongtermDone ? "outline" : "default"}
                size="sm"
                onClick={() => {
                  if (optimisticLongtermDone) {
                    handleLongtermUncomplete();
                  } else {
                    setShowNoteInput(true);
                  }
                }}
                disabled={isLoading}
                className="h-8 px-3 shadow-sm transition-all"
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5 mr-1.5" />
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
        <div className="sm:hidden rounded-lg border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div className="flex items-center gap-2">
              <div 
                ref={dragProps?.setActivatorNodeRef}
                {...dragProps?.listeners}
                className={`inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1.5 rounded bg-muted text-xs font-medium text-muted-foreground transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted/80 hover:text-foreground touch-none" : ""}`}
                tabIndex={-1}
              >
                {displayIndex}
              </div>
              <Badge variant="outline" className="text-xs gap-1">
                <CalendarClock className="h-3 w-3" />
                {t("longtermBadge")}
              </Badge>
            </div>
            {optimisticLongtermDone && (
              <Badge variant="success" className="text-xs">
                {t("completedToday")}
              </Badge>
            )}
          </div>

          <div className="px-4 pb-3 cursor-pointer" onClick={() => setViewOpen(true)}>
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <p className="font-medium truncate">{task.title}</p>
                </TooltipTrigger>
                <TooltipContent side="top" align="start" className="max-w-[280px]">
                  <p className="whitespace-pre-wrap">{task.title}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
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
            {optimisticLongtermDone && longtermDailyNote && (
              <p className="text-sm text-green-700 bg-green-50 px-2 py-1 rounded mt-1.5">{longtermDailyNote}</p>
            )}
          </div>

          {showNoteInput && !optimisticLongtermDone && (
            <div className="px-4 pb-3 space-y-2">
              <Input
                value={dailyNote}
                onChange={(e) => setDailyNote(e.target.value)}
                placeholder={t("dailyNote")}
                className="h-9"
                autoFocus
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleLongtermComplete} disabled={isLoading} className="h-9 flex-1">
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4 mr-1" />}
                  {tCommon("confirm")}
                </Button>
                <Button variant="outline" size="sm" onClick={() => setShowNoteInput(false)} className="h-9">
                  取消
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 px-4 pb-4">
            {!showNoteInput && !isFutureDate && (
              <Button
                variant={optimisticLongtermDone ? "outline" : "default"}
                size="sm"
                onClick={() => {
                  if (optimisticLongtermDone) {
                    handleLongtermUncomplete();
                  } else {
                    setShowNoteInput(true);
                  }
                }}
                disabled={isLoading}
                className="h-8 flex-1 shadow-sm"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 mr-1.5" />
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
      <div className="hidden sm:flex items-center gap-4 p-4 rounded-lg border bg-card hover:shadow-sm transition-shadow">
        <div 
          ref={dragProps?.setActivatorNodeRef}
          {...dragProps?.listeners}
          className={`flex items-center justify-center w-7 h-7 rounded bg-muted/50 text-sm font-mono text-muted-foreground shrink-0 transition-colors ${dragProps ? "cursor-grab active:cursor-grabbing hover:bg-muted hover:text-foreground touch-none" : ""}`}
          tabIndex={-1}
        >
          {displayIndex}
        </div>

        <div 
          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
          onClick={() => setViewOpen(true)}
        >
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
              <TooltipContent side="top" align="start" className="max-w-[300px]">
                <p className="whitespace-pre-wrap">{task.title}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          {optimisticCompleted && (
            <Badge variant="success" className="shrink-0 text-xs">
              {t("completedToday")}
            </Badge>
          )}
          {task.note && (
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-sm text-muted-foreground truncate">{task.note}</span>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start" className="max-w-[300px]">
                  <p className="whitespace-pre-wrap">{task.note}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        {!isFutureDate ? (
          <ProgressSelector
            value={optimisticProgress}
            onChange={handleProgressChange}
            disabled={isLoading}
          />
        ) : (
          <div className="w-[140px] shrink-0"></div>
        )}

        <div className="flex items-center gap-1 shrink-0 ml-2">
          <div className="flex flex-col items-center justify-center gap-0.5 mr-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleMoveDate("backward")}
              disabled={isLoading}
              className="h-4 w-6 text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100 rounded-sm"
              title={t("moveBackward")}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleMoveDate("forward")}
              disabled={isLoading}
              className="h-4 w-6 text-muted-foreground hover:text-foreground opacity-60 hover:opacity-100 rounded-sm"
              title={t("moveForward")}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
          </div>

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
      <div className="sm:hidden rounded-lg border bg-card overflow-hidden">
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
        <div className="px-4 pb-3 cursor-pointer" onClick={() => setViewOpen(true)}>
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <p
                  className={`font-medium truncate ${
                    optimisticCompleted ? "line-through text-muted-foreground" : ""
                  }`}
                >
                  {task.title}
                </p>
              </TooltipTrigger>
              <TooltipContent side="top" align="start" className="max-w-[280px]">
                <p className="whitespace-pre-wrap">{task.title}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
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

        {/* Progress slider - full width */}
        {!isFutureDate && (
          <div className="px-4 pb-3">
            <ProgressSelector
              value={optimisticProgress}
              onChange={handleProgressChange}
              disabled={isLoading}
            />
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center justify-end gap-1 px-4 pb-4">
          <div className="flex items-center gap-1 mr-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleMoveDate("backward")}
              disabled={isLoading}
              className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100"
              title={t("moveBackward")}
            >
              <ChevronUp className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleMoveDate("forward")}
              disabled={isLoading}
              className="h-8 w-8 text-muted-foreground hover:text-foreground opacity-70 hover:opacity-100"
              title={t("moveForward")}
            >
              <ChevronDown className="h-4 w-4" />
            </Button>
          </div>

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
