import { pgTable, text, integer, boolean, timestamp, index } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const plans = pgTable("plans", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  startDate: text("start_date").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => ({
  userIdIdx: index("plans_user_id_idx").on(table.userId),
}));

export const planTasks = pgTable("plan_tasks", {
  id: text("id").primaryKey(),
  planId: text("plan_id").notNull(),
  title: text("title").notNull(),
  note: text("note"),
  planDate: text("plan_date").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  progress: integer("progress").notNull().default(0),
  isCompleted: boolean("is_completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  taskType: text("task_type").notNull().default("daily"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => ({
  planIdIdx: index("plan_tasks_plan_id_idx").on(table.planId),
  planDateIdx: index("plan_tasks_plan_date_idx").on(table.planDate),
  planIdDateSortIdx: index("plan_tasks_plan_id_date_sort_idx").on(table.planId, table.planDate, table.sortOrder),
  planIdTaskTypeDateSortIdx: index("plan_tasks_plan_id_task_type_date_sort_idx").on(table.planId, table.taskType, table.planDate, table.sortOrder),
  planIdTaskTypeIdx: index("plan_tasks_plan_id_task_type_idx").on(table.planId, table.taskType),
}));

export const longtermCompletions = pgTable("longterm_completions", {
  id: text("id").primaryKey(),
  taskId: text("task_id").notNull(),
  completedDate: text("completed_date").notNull(),
  dailyNote: text("daily_note"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => ({
  taskIdIdx: index("longterm_completions_task_id_idx").on(table.taskId),
  taskIdCompletedDateIdx: index("longterm_completions_task_id_completed_date_idx").on(table.taskId, table.completedDate),
}));

export const verificationCodes = pgTable("verification_codes", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  purpose: text("purpose").notNull().default("register"),
  code: text("code").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => ({
  emailPurposeIdx: index("verification_codes_email_purpose_idx").on(table.email, table.purpose),
  emailPurposeCodeIdx: index("verification_codes_email_purpose_code_idx").on(table.email, table.purpose, table.code),
}));

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Plan = typeof plans.$inferSelect;
export type NewPlan = typeof plans.$inferInsert;
export type PlanTask = typeof planTasks.$inferSelect;
export type NewPlanTask = typeof planTasks.$inferInsert;
export type VerificationCode = typeof verificationCodes.$inferSelect;
export type NewVerificationCode = typeof verificationCodes.$inferInsert;
export type LongtermCompletion = typeof longtermCompletions.$inferSelect;
export type NewLongtermCompletion = typeof longtermCompletions.$inferInsert;

export const agentConversations = pgTable("agent_conversations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  planId: text("plan_id").notNull(),
  title: text("title").notNull(),
  mode: text("mode").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => ({
  userIdIdx: index("agent_conversations_user_id_idx").on(table.userId),
  planIdIdx: index("agent_conversations_plan_id_idx").on(table.planId),
}));

export const agentMessages = pgTable("agent_messages", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull(),
  role: text("role").notNull(), // 'user' | 'assistant'
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => ({
  conversationIdIdx: index("agent_messages_conversation_id_idx").on(table.conversationId),
}));

export type AgentConversation = typeof agentConversations.$inferSelect;
export type NewAgentConversation = typeof agentConversations.$inferInsert;
export type AgentMessage = typeof agentMessages.$inferSelect;
export type NewAgentMessage = typeof agentMessages.$inferInsert;
