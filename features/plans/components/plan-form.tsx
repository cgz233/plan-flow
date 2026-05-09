"use client";

import { useState, useRef } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createPlanWithTasks } from "@/app/actions/plans";
import { toast } from "sonner";
import { Plus, Trash2, Loader2, Upload } from "lucide-react";
import { parseExcelFile } from "../lib/excel-parser";
import { format, addDays, parseISO } from "date-fns";
import { useRouter } from "@/i18n/navigation";

interface TaskEntry {
  title: string;
  note: string;
  planDate: string;
  sortOrder: number;
}

export function PlanForm() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("plan");
  const tTask = useTranslations("task");
  const tCommon = useTranslations("common");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [tasks, setTasks] = useState<TaskEntry[]>([
    { title: "", note: "", planDate: format(new Date(), "yyyy-MM-dd"), sortOrder: 0 },
  ]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const tImport = useTranslations("import");

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.match(/\.(xlsx|xls|csv)$/i)) {
      toast.error(tCommon("loading"));
      return;
    }

    try {
      const { tasks: parsedTasks, errors } = await parseExcelFile(file);
      if (errors.length > 0) {
        toast.error(tImport("invalidDates", { count: errors.length, detail: errors[0] }));
        return;
      }
      if (parsedTasks.length === 0) {
        toast.error(tImport("noValidTasks"));
        return;
      }

      const importedTasks: TaskEntry[] = parsedTasks.map((t) => ({
        title: t.title,
        note: t.note,
        planDate: t.planDate,
        sortOrder: t.sortOrder,
      }));

      setTasks(importedTasks);

      const earliestDate = importedTasks.reduce((min, t) =>
        t.planDate < min ? t.planDate : min, importedTasks[0].planDate);
      setStartDate(earliestDate);

      toast.success(tImport("importToFormSuccess", { count: importedTasks.length }));
    } catch {
      toast.error(tImport("parseFailed"));
    }

    e.target.value = "";
  };

  const addTask = () => {
    const lastTask = tasks[tasks.length - 1];
    setTasks([
      ...tasks,
      {
        title: "",
        note: "",
        planDate: lastTask?.planDate || startDate,
        sortOrder: lastTask ? lastTask.sortOrder + 1 : 0,
      },
    ]);
  };

  const removeTask = (index: number) => {
    if (tasks.length <= 1) return;
    setTasks(tasks.filter((_, i) => i !== index));
  };

  const updateTask = (index: number, field: keyof TaskEntry, value: string | number) => {
    const newTasks = [...tasks];
    newTasks[index] = { ...newTasks[index], [field]: value };
    setTasks(newTasks);
  };

  const addDay = () => {
    const dates = tasks.map((t) => t.planDate);
    const maxDate = dates.sort().pop() || startDate;
    const nextDate = format(addDays(parseISO(maxDate), 1), "yyyy-MM-dd");
    setTasks([
      ...tasks,
      { title: "", note: "", planDate: nextDate, sortOrder: 0 },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error(t("planName"));
      return;
    }

    const validTasks = tasks.filter((t) => t.title.trim());
    if (validTasks.length === 0) {
      toast.error(t("noTasks"));
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("description", description);
      formData.append("startDate", startDate);
      formData.append("tasks", JSON.stringify(validTasks));

      const result = await createPlanWithTasks(formData);
      if (result.success) {
        toast.success(t("planUpdated"));
        router.push(`/plans/${result.planId}`);
      }
    } catch {
      toast.error(tCommon("loading"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Group tasks by date for display
  const tasksByDate = new Map<string, TaskEntry[]>();
  for (const task of tasks) {
    const existing = tasksByDate.get(task.planDate) || [];
    existing.push(task);
    tasksByDate.set(task.planDate, existing);
  }
  const sortedDates = Array.from(tasksByDate.keys()).sort();

  return (
    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
      {/* Plan Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base sm:text-lg">{t("planName")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">{t("planName")} *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("planName")}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">{t("planDescription")}</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("planDescription")}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="startDate">{t("startDate")} *</Label>
            <Input
              id="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
        </CardContent>
      </Card>

      {/* Tasks */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <CardTitle className="text-base sm:text-lg">{tTask("addTask")}</CardTitle>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleImportExcel}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="h-8">
                <Upload className="h-3.5 w-3.5 mr-1" />
                {tCommon("import")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={addDay} className="h-8">
                <Plus className="h-3.5 w-3.5 mr-1" />
                {tCommon("add")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={addTask} className="h-8">
                <Plus className="h-3.5 w-3.5 mr-1" />
                {tTask("addTask")}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 sm:space-y-6">
          {sortedDates.map((date) => {
            const dateTasks = tasksByDate.get(date) || [];
            return (
              <div key={date} className="space-y-2 sm:space-y-3">
                <div className="flex items-center gap-2">
                  <Label className="text-sm font-medium">{date}</Label>
                </div>
                {dateTasks.map((task) => {
                  const globalIndex = tasks.indexOf(task);
                  return (
                    <div key={globalIndex} className="flex flex-col sm:flex-row gap-2 sm:gap-3 items-start">
                      <div className="flex-1 w-full space-y-2">
                        <Input
                          value={task.title}
                          onChange={(e) => updateTask(globalIndex, "title", e.target.value)}
                          placeholder={tTask("taskTitle")}
                          className="h-9"
                        />
                        <Input
                          value={task.note}
                          onChange={(e) => updateTask(globalIndex, "note", e.target.value)}
                          placeholder={tTask("noteOptional")}
                          className="h-9"
                        />
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <Input
                          type="date"
                          value={task.planDate}
                          onChange={(e) => updateTask(globalIndex, "planDate", e.target.value)}
                          className="flex-1 sm:w-[160px] h-9"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeTask(globalIndex)}
                          disabled={tasks.length <= 1}
                          className="text-muted-foreground hover:text-destructive shrink-0 h-9 w-9"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Submit */}
      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3">
        <Button type="button" variant="outline" onClick={() => router.back()} className="w-full sm:w-auto">
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          {t("newPlan")}
        </Button>
      </div>
    </form>
  );
}
