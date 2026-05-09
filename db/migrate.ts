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
    CREATE INDEX IF NOT EXISTS idx_longterm_completions_task_date
    ON longterm_completions (task_id, completed_date);
  `);
  console.log("✓ Created index on longterm_completions");

  console.log("\nMigration complete! Existing data is preserved.");
  await pool.end();
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
