"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { createTask } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { format } from "date-fns";

interface AddTaskDialogProps {
  planId: string;
  existingDates: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh?: () => Promise<void>;
}

export function AddTaskDialog({ planId, existingDates, open, onOpenChange, onRefresh }: AddTaskDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [planDate, setPlanDate] = useState(format(new Date(), "yyyy-MM-dd"));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("请输入任务标题");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("planId", planId);
      formData.append("title", title.trim());
      formData.append("note", note.trim());
      formData.append("planDate", planDate);
      formData.append("sortOrder", "0");

      const result = await createTask(formData);
      if (result.success) {
        toast.success("任务已添加");
        setTitle("");
        setNote("");
        setPlanDate(format(new Date(), "yyyy-MM-dd"));
        onOpenChange(false);
        await onRefresh?.();
      } else {
        toast.error(result.error || "添加失败");
      }
    } catch {
      toast.error("添加失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>添加任务</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="add-task-title">任务标题</Label>
            <Input
              id="add-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="任务标题"
              required
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-task-note">备注</Label>
            <Input
              id="add-task-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="备注（可选）"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-task-date">日期</Label>
            <Input
              id="add-task-date"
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
              添加
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
