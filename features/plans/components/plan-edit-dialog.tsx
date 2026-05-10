"use client";

import { useState, useEffect } from "react";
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
  const t = useTranslations("plan");
  const tCommon = useTranslations("common");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState(currentTitle);
  const [description, setDescription] = useState(currentDescription || "");

  useEffect(() => {
    if (open) {
      setTitle(currentTitle);
      setDescription(currentDescription || "");
    }
  }, [open, currentTitle, currentDescription]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error(t("planName"));
      return;
    }

    setIsSubmitting(true);
    try {
      await updatePlan(planId, { title, description: description || undefined });
      toast.success(t("planUpdated"));
      onOpenChange(false);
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
            <Label htmlFor="edit-plan-title">{t("planName")}</Label>
            <Input
              id="edit-plan-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("planName")}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-plan-desc">{t("planDescription")}</Label>
            <Textarea
              id="edit-plan-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("planDescription")}
              rows={3}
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
