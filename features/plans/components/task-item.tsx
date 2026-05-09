"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { updateTaskProgress, toggleTaskComplete, deleteTask, moveTaskDate } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Check, Trash2, Loader2, Pencil, ChevronLeft, ChevronRight } from "lucide-react";
import type { PlanTask } from "@/db/schema";

interface TaskItemProps {
  task: PlanTask;
  displayIndex: number;
  onRefresh?: () => Promise<void>;
}

export function TaskItem({ task, displayIndex, onRefresh }: TaskItemProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [optimisticProgress, setOptimisticProgress] = useState(task.progress);
  const [optimisticCompleted, setOptimisticCompleted] = useState(task.isCompleted);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteAlertOpen, setDeleteAlertOpen] = useState(false);

  const handleProgressChange = async (progress: number) => {
    setIsLoading(true);
    setOptimisticProgress(progress);
    setOptimisticCompleted(progress === 100);

    try {
      await updateTaskProgress({ taskId: task.id, progress });
      toast.success(progress === 100 ? "任务已完成" : `进度已更新为 ${progress}%`);
      await onRefresh?.();
    } catch {
      setOptimisticProgress(task.progress);
      setOptimisticCompleted(task.isCompleted);
      toast.error("更新进度失败");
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
      toast.success(newCompleted ? "任务已完成" : "已取消完成");
      await onRefresh?.();
    } catch {
      setOptimisticCompleted(task.isCompleted);
      setOptimisticProgress(task.progress);
      toast.error("操作失败");
    } finally {
      setIsLoading(false);
    }
  };

  const handleMoveDate = async (direction: "forward" | "backward") => {
    setIsLoading(true);
    try {
      const result = await moveTaskDate(task.id, direction);
      if (result.success) {
        toast.success(`任务已移动到 ${result.newDate}`);
        await onRefresh?.();
      }
    } catch {
      toast.error("移动失败");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    setIsLoading(true);
    try {
      await deleteTask(task.id);
      toast.success("任务已删除");
      await onRefresh?.();
    } catch {
      toast.error("删除失败");
    } finally {
      setIsLoading(false);
    }
  };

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
              已完成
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
          <span className="text-sm">{optimisticCompleted ? "取消完成" : "完成"}</span>
        </Button>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleMoveDate("backward")}
            disabled={isLoading}
            className="h-9 w-9"
            title="前移一天"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleMoveDate("forward")}
            disabled={isLoading}
            className="h-9 w-9"
            title="后移一天"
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
              已完成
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
            <span className="text-xs">{optimisticCompleted ? "取消" : "完成"}</span>
          </Button>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleMoveDate("backward")}
              disabled={isLoading}
              className="h-9 w-9"
              title="前移一天"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleMoveDate("forward")}
              disabled={isLoading}
              className="h-9 w-9"
              title="后移一天"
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
            <AlertDialogTitle>确定要删除这个任务吗？</AlertDialogTitle>
            <AlertDialogDescription>
              删除后无法恢复，任务「{task.title}」将被永久移除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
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
