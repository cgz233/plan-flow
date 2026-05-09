"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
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
  defaultDate?: string | null;
}

export function AddTaskDialog({ planId, existingDates, open, onOpenChange, onRefresh, defaultDate }: AddTaskDialogProps) {
  const t = useTranslations("task");
  const tCommon = useTranslations("common");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [planDate, setPlanDate] = useState(defaultDate || format(new Date(), "yyyy-MM-dd"));
  const [taskType, setTaskType] = useState<"daily" | "longterm">("daily");
  const [startDate, setStartDate] = useState(defaultDate || format(new Date(), "yyyy-MM-dd"));
  const [endDate, setEndDate] = useState("");

  // Sync dates when defaultDate changes and dialog opens
  useEffect(() => {
    if (open) {
      setPlanDate(defaultDate || format(new Date(), "yyyy-MM-dd"));
      setStartDate(defaultDate || format(new Date(), "yyyy-MM-dd"));
    }
  }, [open, defaultDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(t("taskTitle"));
      return;
    }

    if (taskType === "longterm" && !startDate) {
      toast.error(t("startDate"));
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("planId", planId);
      formData.append("title", title.trim());
      formData.append("note", note.trim());
      formData.append("planDate", taskType === "longterm" ? startDate : planDate);
      formData.append("sortOrder", "0");
      formData.append("taskType", taskType);

      if (taskType === "longterm") {
        formData.append("startDate", startDate);
        if (endDate) formData.append("endDate", endDate);
      }

      const result = await createTask(formData);
      if (result.success) {
        toast.success(t("added"));
        setTitle("");
        setNote("");
        setPlanDate(defaultDate || format(new Date(), "yyyy-MM-dd"));
        setStartDate(defaultDate || format(new Date(), "yyyy-MM-dd"));
        setEndDate("");
        setTaskType("daily");
        onOpenChange(false);
        await onRefresh?.();
      } else {
        toast.error(result.error || tCommon("loading"));
      }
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
          <DialogTitle>{t("addTask")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Task type toggle */}
          <div className="space-y-2">
            <Label>{t("taskType")}</Label>
            <div className="flex rounded-lg border p-1 bg-muted/30">
              <button
                type="button"
                onClick={() => setTaskType("daily")}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  taskType === "daily"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("dailyTask")}
              </button>
              <button
                type="button"
                onClick={() => setTaskType("longterm")}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  taskType === "longterm"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("longtermTask")}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="add-task-title">{t("taskTitle")}</Label>
            <Input
              id="add-task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("taskTitle")}
              required
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-task-note">{t("note")}</Label>
            <Input
              id="add-task-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("noteOptional")}
            />
          </div>

          {taskType === "daily" ? (
            <div className="space-y-2">
              <Label htmlFor="add-task-date">{t("date")}</Label>
              <Input
                id="add-task-date"
                type="date"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                required
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="add-task-start">{t("startDate")}</Label>
                <Input
                  id="add-task-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-task-end">{t("endDateOptional")}</Label>
                <Input
                  id="add-task-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {tCommon("add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
