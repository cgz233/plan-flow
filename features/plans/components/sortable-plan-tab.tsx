"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/badge";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

interface SortablePlanTabProps {
  id: string;
  title: string;
  completionRate: number;
  isActive: boolean;
  onClick: () => void;
  orientation?: "horizontal" | "vertical";
}

export function SortablePlanTab({
  id,
  title,
  completionRate,
  isActive,
  onClick,
  orientation = "horizontal",
}: SortablePlanTabProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      className={cn(
        "flex items-center rounded-lg text-sm font-medium transition-colors",
        orientation === "vertical" ? "w-full min-w-0 px-1 py-2" : "pl-1 pr-3 py-2 whitespace-nowrap shrink-0",
        isActive ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        isDragging && "z-10 opacity-90 shadow-md"
      )}
    >
      <button
        ref={setActivatorNodeRef}
        {...listeners}
        type="button"
        className={cn(
          "touch-none cursor-grab active:cursor-grabbing p-1 rounded transition-colors shrink-0",
          isActive
            ? "text-primary-foreground/40 hover:text-primary-foreground"
            : "text-muted-foreground/30 hover:text-muted-foreground/80"
        )}
        tabIndex={-1}
        aria-label="drag handle"
      >
        <GripVertical className="h-3 w-3" />
      </button>

      <button
        onClick={onClick}
        type="button"
        className={cn(
          "flex min-w-0 items-center gap-2 outline-none",
          orientation === "vertical" ? "flex-1 justify-between" : ""
        )}
      >
        <span className={cn(orientation === "vertical" && "truncate")}>{title}</span>
        <Badge
          variant={isActive ? "outline" : "secondary"}
          className={cn(
            "text-xs shrink-0",
            isActive ? "border-primary-foreground/30 text-primary-foreground" : ""
          )}
        >
          {completionRate}%
        </Badge>
      </button>
    </div>
  );
}
