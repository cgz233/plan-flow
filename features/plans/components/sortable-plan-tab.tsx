"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Badge } from "@/components/ui/badge";
import { GripVertical } from "lucide-react";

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
      className={`flex items-center pl-1 pr-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors shrink-0 ${
        isActive
          ? "bg-primary text-primary-foreground"
          : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
      } ${isDragging ? "z-10 opacity-90 shadow-md" : ""}`}
    >
      {/* Drag handle — only this area triggers drag */}
      <button
        ref={setActivatorNodeRef}
        {...listeners}
        type="button"
        className={`touch-none cursor-grab active:cursor-grabbing p-1 rounded transition-colors mr-0.5 ${
          isActive 
            ? "text-primary-foreground/40 hover:text-primary-foreground" 
            : "text-muted-foreground/30 hover:text-muted-foreground/80"
        }`}
        tabIndex={-1}
        aria-label="drag handle"
      >
        <GripVertical className="h-3 w-3" />
      </button>
      
      {/* Clickable tab content */}
      <button
        onClick={onClick}
        className="flex items-center gap-2 outline-none"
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
    </div>
  );
}
