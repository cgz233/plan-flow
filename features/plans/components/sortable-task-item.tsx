"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TaskItem } from "./task-item";
import type { PlanTask } from "@/db/schema";
import { GripVertical } from "lucide-react";

interface SortableTaskItemProps {
  task: PlanTask;
  displayIndex: number;
  onRefresh?: () => Promise<void>;
  longtermCompletedToday?: boolean;
  longtermDailyNote?: string | null;
  longtermDate?: string;
}

export function SortableTaskItem(props: SortableTaskItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.task.id });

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
      className={`relative group ${isDragging ? "z-10" : ""}`}
    >
      <div 
        {...attributes}
        {...listeners}
        className="absolute left-0 top-0 bottom-0 w-8 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing z-10 touch-none sm:hidden sm:group-hover:flex"
      >
      </div>
      <div className="touch-none" {...attributes} {...listeners}>
        <TaskItem {...props} />
      </div>
    </div>
  );
}
