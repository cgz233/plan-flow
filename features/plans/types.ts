export interface TaskWithPlan {
  id: string;
  planId: string;
  title: string;
  note: string | null;
  planDate: string;
  sortOrder: number;
  progress: number;
  isCompleted: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  planTitle: string;
}

export interface DayGroup {
  date: string;
  tasks: TaskWithPlan[];
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
}

export interface PlanWithStats {
  id: string;
  title: string;
  description: string | null;
  startDate: string;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
}
