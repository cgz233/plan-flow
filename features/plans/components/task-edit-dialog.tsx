"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { updateTask } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { PlanTask } from "@/db/schema";

interface TaskEditDialogProps {
  task: PlanTask;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh?: () => Promise<void>;
}

export function TaskEditDialog({ task, open, onOpenChange, onRefresh }: TaskEditDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note || "");
  const [planDate, setPlanDate] = useState(task.planDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("请输入任务标题");
      return;
    }

    setIsSubmitting(true);
    try {
      await updateTask(task.id, { title, note: note || undefined, planDate });
      toast.success("任务已更新");
      onOpenChange(false);
      await onRefresh?.();
    } catch {
      toast.error("更新失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>编辑任务</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-task-title">任务标题</Label>
            <Input
              id="edit-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="任务标题"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-task-note">备注</Label>
            <Textarea
              id="edit-task-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="备注（可选）"
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-task-date">日期</Label>
            <Input
              id="edit-task-date"
              type="date"
              value={planDate}
              onChange={(e) => setPlanDate(e.target.value)}
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
