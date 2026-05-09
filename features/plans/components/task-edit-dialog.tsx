"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("task");
  const tCommon = useTranslations("common");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [note, setNote] = useState(task.note || "");
  const [planDate, setPlanDate] = useState(task.planDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(t("taskTitle"));
      return;
    }

    setIsSubmitting(true);
    try {
      await updateTask(task.id, { title, note: note || undefined, planDate });
      toast.success(t("added"));
      onOpenChange(false);
      await onRefresh?.();
    } catch {
      toast.error(tCommon("loading"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tCommon("edit")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-task-title">{t("taskTitle")}</Label>
            <Input
              id="edit-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("taskTitle")}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-task-note">{t("note")}</Label>
            <Textarea
              id="edit-task-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("noteOptional")}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-task-date">{t("date")}</Label>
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
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
