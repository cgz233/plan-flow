"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { updateTaskProgress, toggleTaskComplete, deleteTask, moveTaskDate, completeLongtermTask, uncompleteLongtermTask } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Check, Trash2, Loader2, Pencil, ChevronLeft, ChevronRight, CalendarClock, X } from "lucide-react";
import type { PlanTask } from "@/db/schema";

interface TaskItemProps {
  task: PlanTask;
  displayIndex: number;
  onRefresh?: () => Promise<void>;
  longtermCompletedToday?: boolean;
  longtermDailyNote?: string | null;
  longtermDate?: string;
}

export function TaskItem({ task, displayIndex, onRefresh, longtermCompletedToday, longtermDailyNote, longtermDate }: TaskItemProps) {
  const t = useTranslations("task");
  const tCommon = useTranslations("common");
  const [isLoading, setIsLoading] = useState(false);
  const [optimisticProgress, setOptimisticProgress] = useState(task.progress);
  const [optimisticCompleted, setOptimisticCompleted] = useState(task.isCompleted);
  const [optimisticLongtermDone, setOptimisticLongtermDone] = useState(longtermCompletedToday);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [dailyNote, setDailyNote] = useState(longtermDailyNote || "");

  const isLongterm = task.taskType === "longterm";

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

  const handleToggleComplete = async () => {
    setIsLoading(true);
    const newCompleted = !optimisticCompleted;
    setOptimisticCompleted(newCompleted);
    setOptimisticProgress(newCompleted ? 100 : 0);

    try {
      await toggleTaskComplete({ taskId: task.id, isCompleted: newCompleted });
      toast.success(newCompleted ? t("taskCompleted") : t("taskUncompleted"));
      await onRefresh?.();
    } catch {
      setOptimisticCompleted(task.isCompleted);
      setOptimisticProgress(task.progress);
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
          <span className="text-sm text-muted-foreground font-mono w-6 text-center shrink-0">
            {displayIndex}
          </span>

          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span className="font-medium truncate">{task.title}</span>
            <Badge variant="outline" className="shrink-0 text-xs gap-1">
              <CalendarClock className="h-3 w-3" />
              {t("longtermBadge")}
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
              <span className="text-sm text-muted-foreground truncate">{task.note}</span>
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

          {!showNoteInput && (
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
              className="h-9 shrink-0"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4 mr-1" />
              )}
              <span className="text-sm">{optimisticLongtermDone ? t("uncomplete") : t("completeToday")}</span>
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setEditOpen(true)}
            disabled={isLoading}
            className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteAlertOpen(true)}
            disabled={isLoading}
            className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        {/* Mobile layout */}
        <div className="sm:hidden rounded-lg border bg-card overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1.5 rounded bg-muted text-xs font-medium text-muted-foreground">
                {displayIndex}
              </span>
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

          <div className="px-4 pb-3">
            <p className="font-medium">{task.title}</p>
            {task.note && (
              <p className="text-sm text-muted-foreground mt-1 truncate">{task.note}</p>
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
            {!showNoteInput && (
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
                className="h-9 flex-1"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4 mr-1" />
                )}
                <span className="text-xs">{optimisticLongtermDone ? t("uncomplete") : t("completeToday")}</span>
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setEditOpen(true)}
              disabled={isLoading}
              className="h-9 w-9 text-muted-foreground hover:text-foreground"
            >
              <Pencil className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDeleteAlertOpen(true)}
              disabled={isLoading}
              className="h-9 w-9 text-muted-foreground hover:text-destructive"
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
      </>
    );
  }

  // Daily task rendering (original)
  return (
    <>
      {/* Desktop layout: single horizontal row */}
      <div className="hidden sm:flex items-center gap-4 p-4 rounded-lg border bg-card hover:shadow-sm transition-shadow">
        <span className="text-sm text-muted-foreground font-mono w-6 text-center shrink-0">
          {displayIndex}
        </span>

        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className={`font-medium truncate ${
              optimisticCompleted ? "line-through text-muted-foreground" : ""
            }`}
          >
            {task.title}
          </span>
          {optimisticCompleted && (
            <Badge variant="success" className="shrink-0 text-xs">
              {t("completedToday")}
            </Badge>
          )}
          {task.note && (
            <span className="text-sm text-muted-foreground truncate">{task.note}</span>
          )}
        </div>

        <ProgressSelector
          value={optimisticProgress}
          onChange={handleProgressChange}
          disabled={isLoading}
        />

        <Button
          variant={optimisticCompleted ? "outline" : "default"}
          size="sm"
          onClick={handleToggleComplete}
          disabled={isLoading}
          className="h-9 shrink-0"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4 mr-1" />
          )}
          <span className="text-sm">{optimisticCompleted ? t("uncomplete") : t("complete")}</span>
        </Button>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleMoveDate("backward")}
            disabled={isLoading}
            className="h-9 w-9"
            title={t("moveBackward")}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleMoveDate("forward")}
            disabled={isLoading}
            className="h-9 w-9"
            title={t("moveForward")}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setEditOpen(true)}
          disabled={isLoading}
          className="h-9 w-9 shrink-0 text-muted-foreground hover:text-foreground"
        >
          <Pencil className="h-4 w-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setDeleteAlertOpen(true)}
          disabled={isLoading}
          className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {/* Mobile layout: stacked */}
      <div className="sm:hidden rounded-lg border bg-card overflow-hidden">
        {/* Index badge at top */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <span className="inline-flex items-center justify-center h-6 min-w-[1.5rem] px-1.5 rounded bg-muted text-xs font-medium text-muted-foreground">
            {displayIndex}
          </span>
          {optimisticCompleted && (
            <Badge variant="success" className="text-xs">
              {t("completedToday")}
            </Badge>
          )}
        </div>

        {/* Title + Note */}
        <div className="px-4 pb-3">
          <p
            className={`font-medium ${
              optimisticCompleted ? "line-through text-muted-foreground" : ""
            }`}
          >
            {task.title}
          </p>
          {task.note && (
            <p className="text-sm text-muted-foreground mt-1 truncate">{task.note}</p>
          )}
        </div>

        {/* Progress selector - full width */}
        <div className="px-4 pb-3">
          <ProgressSelector
            value={optimisticProgress}
            onChange={handleProgressChange}
            disabled={isLoading}
          />
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 px-4 pb-4">
          <Button
            variant={optimisticCompleted ? "outline" : "default"}
            size="sm"
            onClick={handleToggleComplete}
            disabled={isLoading}
            className="h-9 flex-1"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4 mr-1" />
            )}
            <span className="text-xs">{optimisticCompleted ? t("uncomplete") : t("complete")}</span>
          </Button>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleMoveDate("backward")}
              disabled={isLoading}
              className="h-9 w-9"
              title={t("moveBackward")}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleMoveDate("forward")}
              disabled={isLoading}
              className="h-9 w-9"
              title={t("moveForward")}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setEditOpen(true)}
            disabled={isLoading}
            className="h-9 w-9 text-muted-foreground hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDeleteAlertOpen(true)}
            disabled={isLoading}
            className="h-9 w-9 text-muted-foreground hover:text-destructive"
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
    </>
  );
}
