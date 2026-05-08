"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createTask } from "@/app/actions/tasks";
import { toast } from "sonner";
import { Plus, Loader2, X } from "lucide-react";

interface AddTaskFormProps {
  planId: string;
  planDate: string;
  nextSortOrder: number;
}

export function AddTaskForm({ planId, planDate, nextSortOrder }: AddTaskFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");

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
      formData.append("sortOrder", String(nextSortOrder));

      const result = await createTask(formData);
      if (result.success) {
        toast.success("任务已添加");
        setTitle("");
        setNote("");
        setIsOpen(false);
      } else {
        toast.error(result.error || "添加失败");
      }
    } catch {
      toast.error("添加失败");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors py-1.5 px-2 rounded-md hover:bg-accent w-full"
      >
        <Plus className="h-4 w-4" />
        添加任务
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 p-3 rounded-lg border border-dashed bg-muted/30">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="任务标题"
        autoFocus
        className="h-8 text-sm"
      />
      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="备注（可选）"
        className="h-8 text-sm"
      />
      <div className="flex items-center gap-2 justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => { setIsOpen(false); setTitle(""); setNote(""); }}
          className="h-7"
        >
          <X className="h-3.5 w-3.5 mr-1" />
          取消
        </Button>
        <Button type="submit" size="sm" disabled={isSubmitting} className="h-7">
          {isSubmitting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
          ) : (
            <Plus className="h-3.5 w-3.5 mr-1" />
          )}
          添加
        </Button>
      </div>
    </form>
  );
}
