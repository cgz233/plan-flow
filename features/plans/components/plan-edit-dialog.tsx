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
import { updatePlan } from "@/app/actions/plans";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface PlanEditDialogProps {
  planId: string;
  currentTitle: string;
  currentDescription: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PlanEditDialog({
  planId,
  currentTitle,
  currentDescription,
  open,
  onOpenChange,
}: PlanEditDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState(currentTitle);
  const [description, setDescription] = useState(currentDescription || "");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("请输入计划名称");
      return;
    }

    setIsSubmitting(true);
    try {
      await updatePlan(planId, { title, description: description || undefined });
      toast.success("计划已更新");
      onOpenChange(false);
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
          <DialogTitle>编辑计划</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-plan-title">计划名称</Label>
            <Input
              id="edit-plan-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="计划名称"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-plan-desc">计划描述</Label>
            <Textarea
              id="edit-plan-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="简要描述学习目标"
              rows={3}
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
