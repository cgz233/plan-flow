"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createPlanWithTasks } from "@/app/actions/plans";
import { toast } from "sonner";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { format, addDays, parseISO } from "date-fns";

interface TaskEntry {
  title: string;
  note: string;
  planDate: string;
  sortOrder: number;
}

export function PlanForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [tasks, setTasks] = useState<TaskEntry[]>([
    { title: "", note: "", planDate: format(new Date(), "yyyy-MM-dd"), sortOrder: 0 },
  ]);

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
      toast.error("请输入计划名称");
      return;
    }

    const validTasks = tasks.filter((t) => t.title.trim());
    if (validTasks.length === 0) {
      toast.error("请至少添加一个任务");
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
        toast.success("计划创建成功");
        router.push(`/plans/${result.planId}`);
      }
    } catch {
      toast.error("创建失败，请重试");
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
          <CardTitle className="text-base sm:text-lg">计划信息</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">计划名称 *</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：机器学习学习计划"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">计划描述</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="简要描述学习目标和内容"
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="startDate">开始日期 *</Label>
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
            <CardTitle className="text-base sm:text-lg">学习任务</CardTitle>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={addDay} className="h-8">
                <Plus className="h-3.5 w-3.5 mr-1" />
                添加一天
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={addTask} className="h-8">
                <Plus className="h-3.5 w-3.5 mr-1" />
                添加任务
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
                          placeholder="任务标题"
                          className="h-9"
                        />
                        <Input
                          value={task.note}
                          onChange={(e) => updateTask(globalIndex, "note", e.target.value)}
                          placeholder="备注（可选）"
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
          取消
        </Button>
        <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          创建计划
        </Button>
      </div>
    </form>
  );
}
