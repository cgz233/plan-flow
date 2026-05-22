import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { users, plans, planTasks } from "./schema";
import bcrypt from "bcryptjs";
import * as fs from "fs";
import * as path from "path";

// Load .env file
const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex > 0) {
      const key = trimmed.slice(0, eqIndex).trim();
      const value = trimmed.slice(eqIndex + 1).trim();
      process.env[key] = value;
    }
  }
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const db = drizzle(pool);

async function seed() {
  console.log("Seeding database...");

  // Drop tables if they exist
  await pool.query(`
    DROP TABLE IF EXISTS focus_session_tasks CASCADE;
    DROP TABLE IF EXISTS focus_sessions CASCADE;
    DROP TABLE IF EXISTS longterm_completions CASCADE;
    DROP TABLE IF EXISTS verification_codes CASCADE;
    DROP TABLE IF EXISTS plan_tasks CASCADE;
    DROP TABLE IF EXISTS plans CASCADE;
    DROP TABLE IF EXISTS users CASCADE;
  `);

  // Create tables
  await pool.query(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      start_date TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE plan_tasks (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL,
      title TEXT NOT NULL,
      note TEXT,
      plan_date TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      progress INTEGER NOT NULL DEFAULT 0,
      is_completed BOOLEAN NOT NULL DEFAULT FALSE,
      completed_at TIMESTAMPTZ,
      task_type TEXT NOT NULL DEFAULT 'daily',
      start_date TEXT,
      end_date TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE longterm_completions (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      completed_date TEXT NOT NULL,
      daily_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE verification_codes (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT 'register',
      code TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE focus_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      focus_date TEXT NOT NULL,
      started_at TIMESTAMPTZ NOT NULL,
      ended_at TIMESTAMPTZ NOT NULL,
      duration_minutes INTEGER NOT NULL,
      planned_minutes INTEGER NOT NULL,
      mode TEXT NOT NULL DEFAULT 'pomodoro',
      status TEXT NOT NULL DEFAULT 'completed',
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE focus_session_tasks (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX plans_user_id_idx ON plans (user_id);
    CREATE INDEX plan_tasks_plan_id_idx ON plan_tasks (plan_id);
    CREATE INDEX plan_tasks_plan_date_idx ON plan_tasks (plan_date);
    CREATE INDEX plan_tasks_plan_id_date_sort_idx ON plan_tasks (plan_id, plan_date, sort_order);
    CREATE INDEX plan_tasks_plan_id_task_type_date_sort_idx ON plan_tasks (plan_id, task_type, plan_date, sort_order);
    CREATE INDEX plan_tasks_plan_id_task_type_idx ON plan_tasks (plan_id, task_type);
    CREATE INDEX longterm_completions_task_id_idx ON longterm_completions (task_id);
    CREATE INDEX longterm_completions_task_id_completed_date_idx ON longterm_completions (task_id, completed_date);
    CREATE INDEX verification_codes_email_purpose_idx ON verification_codes (email, purpose);
    CREATE INDEX verification_codes_email_purpose_code_idx ON verification_codes (email, purpose, code);
    CREATE INDEX focus_sessions_user_id_idx ON focus_sessions (user_id);
    CREATE INDEX focus_sessions_plan_id_idx ON focus_sessions (plan_id);
    CREATE INDEX focus_sessions_plan_id_focus_date_idx ON focus_sessions (plan_id, focus_date);
    CREATE INDEX focus_sessions_user_id_focus_date_idx ON focus_sessions (user_id, focus_date);
    CREATE INDEX focus_sessions_plan_id_focus_date_started_at_idx ON focus_sessions (plan_id, focus_date, started_at);
    CREATE INDEX focus_sessions_user_id_plan_id_started_at_idx ON focus_sessions (user_id, plan_id, started_at);
    CREATE INDEX focus_session_tasks_session_id_idx ON focus_session_tasks (session_id);
    CREATE INDEX focus_session_tasks_task_id_idx ON focus_session_tasks (task_id);
    CREATE INDEX focus_session_tasks_session_task_idx ON focus_session_tasks (session_id, task_id);
  `);

  // Create demo user with password "demo123"
  const userId = "user-default";
  const passwordHash = await bcrypt.hash("demo123", 10);

  await db.insert(users).values({
    id: userId,
    email: "demo@planflow.dev",
    name: "Demo User",
    passwordHash,
  });

  // Create a learning plan
  const planId = "plan-ml-2025";
  await db.insert(plans).values({
    id: planId,
    userId,
    title: "机器学习学习计划",
    description: "系统学习机器学习基础算法和实践",
    startDate: "2025-05-01",
  });

  // Create tasks
  const tasks = [
    { title: "机器学习基础", note: "了解机器学习的基本概念、分类和应用场景", planDate: "2025-05-01", sortOrder: 0 },
    { title: "特征工程", note: "学习特征提取、特征选择和特征变换", planDate: "2025-05-01", sortOrder: 1 },
    { title: "KNN", note: "K近邻算法原理与实现", planDate: "2025-05-02", sortOrder: 0 },
    { title: "线性回归", note: "线性回归模型、损失函数、梯度下降", planDate: "2025-05-02", sortOrder: 1 },
    { title: "梯度下降", note: "批量梯度下降、随机梯度下降、小批量梯度下降", planDate: "2025-05-03", sortOrder: 0 },
    { title: "逻辑回归", note: "逻辑回归原理、sigmoid函数、交叉熵损失", planDate: "2025-05-03", sortOrder: 1 },
  ];

  for (const task of tasks) {
    const taskId = `task-${task.planDate}-${task.sortOrder}`;
    await db.insert(planTasks).values({
      id: taskId,
      planId,
      title: task.title,
      note: task.note,
      planDate: task.planDate,
      sortOrder: task.sortOrder,
      progress: 0,
      isCompleted: false,
    });
  }

  console.log("Seed data created successfully!");
  console.log(`- Demo user: demo@planflow.dev / demo123`);
  console.log(`- Plan: ${planId}`);
  console.log(`- Tasks: ${tasks.length} tasks created`);

  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
