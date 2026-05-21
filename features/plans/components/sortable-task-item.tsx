"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TaskItem } from "./task-item";
import type { PlanTask } from "@/db/schema";

interface SortableTaskItemProps {
  task: PlanTask;
  displayIndex: number;
  date: string;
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
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: props.task.id,
    data: {
      type: "task",
      date: props.date,
      taskType: props.task.taskType,
    },
  });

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
      className={`relative ${isDragging ? "z-10" : ""}`}
    >
      <TaskItem 
        {...props} 
        dragProps={{ attributes, listeners, setActivatorNodeRef }} 
      />
    </div>
  );
}
