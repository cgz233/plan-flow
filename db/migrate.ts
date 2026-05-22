import { Pool } from "pg";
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

async function migrate() {
  console.log("Running migration...");

  // 1. Add new columns to plan_tasks (IF NOT EXISTS for idempotency)
  await pool.query(`
    ALTER TABLE plan_tasks
    ADD COLUMN IF NOT EXISTS task_type TEXT NOT NULL DEFAULT 'daily';
  `);
  console.log("✓ Added task_type column");

  await pool.query(`
    ALTER TABLE plan_tasks
    ADD COLUMN IF NOT EXISTS start_date TEXT;
  `);
  console.log("✓ Added start_date column");

  await pool.query(`
    ALTER TABLE plan_tasks
    ADD COLUMN IF NOT EXISTS end_date TEXT;
  `);
  console.log("✓ Added end_date column");

  await pool.query(`
    ALTER TABLE plans
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
  `);
  console.log("✓ Added sort_order column to plans");

  // 2. Create longterm_completions table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS longterm_completions (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      completed_date TEXT NOT NULL,
      daily_note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  console.log("✓ Created longterm_completions table");

  // 3. Create index for faster lookups
  await pool.query(`
    CREATE INDEX IF NOT EXISTS longterm_completions_task_id_completed_date_idx
    ON longterm_completions (task_id, completed_date);
  `);
  console.log("✓ Created index on longterm_completions");

  // 4. Create indexes for performance optimization
  await pool.query(`
    CREATE INDEX IF NOT EXISTS plan_tasks_plan_id_idx ON plan_tasks (plan_id);
    CREATE INDEX IF NOT EXISTS plan_tasks_plan_date_idx ON plan_tasks (plan_date);
    CREATE INDEX IF NOT EXISTS plan_tasks_plan_id_date_sort_idx ON plan_tasks (plan_id, plan_date, sort_order);
    CREATE INDEX IF NOT EXISTS plan_tasks_plan_id_task_type_date_sort_idx ON plan_tasks (plan_id, task_type, plan_date, sort_order);
    CREATE INDEX IF NOT EXISTS plan_tasks_plan_id_task_type_idx ON plan_tasks (plan_id, task_type);
  `);
  console.log("✓ Created indexes on plan_tasks");

  await pool.query(`
    CREATE INDEX IF NOT EXISTS plans_user_id_idx ON plans (user_id);
  `);
  console.log("✓ Created index on plans");

  await pool.query(`
    CREATE INDEX IF NOT EXISTS longterm_completions_task_id_idx ON longterm_completions (task_id);
  `);
  console.log("✓ Created index on longterm_completions (task_id)");

  await pool.query(`
    ALTER TABLE verification_codes
    ADD COLUMN IF NOT EXISTS purpose TEXT NOT NULL DEFAULT 'register';
  `);
  console.log("✓ Added purpose column to verification_codes");

  await pool.query(`
    CREATE INDEX IF NOT EXISTS verification_codes_email_purpose_idx
    ON verification_codes (email, purpose);
  `);
  console.log("✓ Created index on verification_codes (email, purpose)");

  await pool.query(`
    CREATE INDEX IF NOT EXISTS verification_codes_email_purpose_code_idx
    ON verification_codes (email, purpose, code);
  `);
  console.log("✓ Created index on verification_codes (email, purpose, code)");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS focus_sessions (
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
    CREATE INDEX IF NOT EXISTS focus_sessions_user_id_idx ON focus_sessions (user_id);
    CREATE INDEX IF NOT EXISTS focus_sessions_plan_id_idx ON focus_sessions (plan_id);
    CREATE INDEX IF NOT EXISTS focus_sessions_plan_id_focus_date_idx ON focus_sessions (plan_id, focus_date);
    CREATE INDEX IF NOT EXISTS focus_sessions_user_id_focus_date_idx ON focus_sessions (user_id, focus_date);
    CREATE INDEX IF NOT EXISTS focus_sessions_plan_id_focus_date_started_at_idx ON focus_sessions (plan_id, focus_date, started_at);
    CREATE INDEX IF NOT EXISTS focus_sessions_user_id_plan_id_started_at_idx ON focus_sessions (user_id, plan_id, started_at);
  `);
  console.log("✓ Created focus_sessions table and indexes");

  await pool.query(`
    CREATE TABLE IF NOT EXISTS focus_session_tasks (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS focus_session_tasks_session_id_idx ON focus_session_tasks (session_id);
    CREATE INDEX IF NOT EXISTS focus_session_tasks_task_id_idx ON focus_session_tasks (task_id);
    CREATE INDEX IF NOT EXISTS focus_session_tasks_session_task_idx ON focus_session_tasks (session_id, task_id);
  `);
  console.log("✓ Created focus_session_tasks table and indexes");

  // 5. Create agent_conversations table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS agent_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan_id TEXT NOT NULL,
      title TEXT NOT NULL,
      mode TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS agent_conversations_user_id_idx ON agent_conversations (user_id);
    CREATE INDEX IF NOT EXISTS agent_conversations_plan_id_idx ON agent_conversations (plan_id);
  `);
  console.log("✓ Created agent_conversations table and indexes");

  // 6. Create agent_messages table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS agent_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS agent_messages_conversation_id_idx ON agent_messages (conversation_id);
  `);
  console.log("✓ Created agent_messages table and indexes");

  console.log("\nMigration complete! Existing data is preserved.");
  await pool.end();
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
