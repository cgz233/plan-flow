"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/badge";

interface SortablePlanTabProps {
  id: string;
  title: string;
  completionRate: number;
  isActive: boolean;
  onClick: () => void;
}

export function SortablePlanTab({
  id,
  title,
  completionRate,
  isActive,
  onClick,
}: SortablePlanTabProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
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
    <button
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors shrink-0 touch-none ${
        isActive
          ? "bg-primary text-primary-foreground"
          : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }`}
    >
      <span>{title}</span>
      <Badge
        variant={isActive ? "outline" : "secondary"}
        className={`text-xs ${
          isActive
            ? "border-primary-foreground/30 text-primary-foreground"
            : ""
        }`}
      >
        {completionRate}%
      </Badge>
    </button>
  );
}
