# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 技术栈

| 层面 | 技术 |
|---|---|
| 框架 | Next.js 15 (App Router), React 19 |
| 语言 | TypeScript (strict mode) |
| 样式 | Tailwind CSS 3, shadcn/ui (Radix UI) |
| 数据库 | PostgreSQL, Drizzle ORM |
| 表单验证 | react-hook-form, Zod |
| 国际化 | next-intl v4 (zh / en) |
| 认证 | Cookie-based session (httpOnly), bcryptjs |
| AI | Vercel AI SDK (`ai`, `@ai-sdk/openai`) |
| 拖拽 | @dnd-kit/core + sortable |
| 图标 | lucide-react |
| 通知 | sonner (Toast) |
| 工具库 | date-fns, xlsx, nodemailer |

## 常用命令

```bash
npm run dev          # 开发服务器
npm run build        # 构建（部署前必须通过，需要 NODE_OPTIONS='--max-old-space-size=512'）
npm run lint         # ESLint
npm run db:migrate   # 运行迁移（幂等 SQL）
npm run db:seed      # 种子数据（会先 DROP 所有表）
npm run pm2:start    # PM2 启动（端口 3001）
npm run pm2:restart  # PM2 重启
npm run pm2:logs     # PM2 日志
```

## 架构概览

### 目录结构

```
app/
├── actions/              # Server Actions (auth, plans, tasks, focus, agent)
├── [locale]/
│   ├── layout.tsx        # 布局：header + footer + Toaster
│   ├── page.tsx          # 首页（未登录=落地页，已登录=计划工作台）
│   ├── login/            # 登录
│   ├── register/         # 注册（邮箱验证码）
│   ├── forgot-password/  # 密码重置
│   └── plans/[planId]/   # 计划详情/工作台
├── api/
│   ├── agent/route.ts    # AI Agent POST 接口（使用 after() 后台生成）
│   └── session/clear/    # 清除 session cookie
└── globals.css           # 全局样式 + 庆祝动画

components/
├── layout/               # header 组件 (user-nav, locale-switch, theme-switch, profile-dialog)
└── ui/                   # shadcn/ui 基础组件 (16个)

db/
├── schema.ts             # Drizzle Schema（8张表 + 导出类型）
├── index.ts              # 数据库连接 (pg.Pool + Drizzle)
├── migrate.ts            # 手写 SQL 迁移脚本（幂等，IF NOT EXISTS）
└── seed.ts               # 种子数据（DROP + 重建 + demo 用户）

features/
├── plans/
│   ├── schemas.ts        # Zod 校验 schema（11个）
│   ├── types.ts          # 业务类型定义 (TaskWithPlan, DayGroup, PlanWithStats)
│   ├── lib/excel-parser.ts
│   └── components/       # 业务组件（18个，含 focus-panel, monthly-stats-dialog）
└── agent/
    ├── schemas.ts        # Agent action schemas
    ├── prompts.ts        # System prompt 构建（双语，4种模式）
    ├── components/agent-dialog.tsx
    └── lib/
        ├── model.ts            # OpenAI 兼容模型配置
        └── context-builder.ts  # 构建计划上下文 JSON

i18n/
├── routing.ts            # 路由配置 (zh, en)
├── request.ts            # 服务端请求配置
└── navigation.ts         # 导出 Link, useRouter, redirect, usePathname

lib/
├── utils.ts              # cn(), generateId()
├── auth.ts               # Session 管理 (getCurrentUser, requireUser, createSession, destroySession)
├── email.ts              # 邮件发送 (sendVerificationCode)
└── workspace-layout.ts   # 工作台布局模式 (top/sidebar)
```

### 数据库表结构（8张表）

**users** — id, email(UNIQUE), name, password_hash, created_at

**plans** — id, user_id(索引), title, description, start_date, created_at, updated_at

**plan_tasks** — id, plan_id(索引), title, note, plan_date(索引), sort_order, progress, is_completed, completed_at, task_type(daily/longterm), start_date, end_date, created_at, updated_at

**longterm_completions** — id, task_id(索引), completed_date, daily_note, created_at

**verification_codes** — id, email(索引), code, expires_at, created_at

**focus_sessions** — id, user_id(索引), plan_id, task_id, start_time, end_time, duration_minutes, session_type(pomodoro/free), notes, created_at

**focus_session_tasks** — id, session_id(索引), task_id, created_at

**agent_conversations** — id, user_id(索引), plan_id, mode(plan/breakdown/procrastination/review), created_at

**agent_messages** — id, conversation_id(索引), role(user/assistant), content, actions_json, created_at

### 关键架构决策

- **Middleware** (`middleware.ts`): 保护 `/plans` 路由 + i18n 路由 + no-store 缓存头
- **Auth**: Cookie 名 `planflow_session`，30天过期，用户 ID 直接作为 session token
- **AI Agent**: POST `/api/agent` 路由（非 Server Action），使用 `after()` 实现非阻塞后台生成；4 种模式 (plan/breakdown/procrastination/review)；最大 80 个 actions/响应
- **主题系统**: 7 种主题 (default, ocean, lavender, pine, cherry, amber)，根布局内联脚本注入 CSS 变量防止闪烁
- **工作台布局**: `top` 和 `sidebar` 两种模式，移动端自动切换为 `top`
- **数据懒加载**: `getPlanSummary()` 初始加载摘要 + 今天完整数据 + 未来前10条；`getTasksByDateRange()` 按需加载

## 编码规范

### 数据库

- Schema 定义在 `db/schema.ts`，新增字段或外键必须同时添加 `index()`
- 迁移脚本在 `db/migrate.ts`，使用原生 SQL，语句必须幂等（`IF NOT EXISTS`）
- schema.ts 修改后必须同步更新 migrate.ts

### Server Actions

- 所有后端逻辑放在 `app/actions/` 下，标记 `"use server"`
- 接收前端参数必须先用 Zod 校验（schema 在 `features/plans/schemas.ts`）
- 数据变更后必须 `revalidatePath("/")` 刷新缓存
- 涉及用户数据的操作必须先调用 `requireUser()` 验证身份
- 涉及归属权的操作必须先查询确认 `userId` 匹配

### 组件开发

- `"use client"` 仅用于需要交互的组件，数据获取尽量在服务端完成
- UI 组件优先复用 `components/ui/` 下的 shadcn/ui 组件
- 样式用 Tailwind CSS，类名合并用 `cn()`（clsx + tailwind-merge）
- 全局提示用 `sonner` 的 `toast.success()` / `toast.error()`
- 图标用 `lucide-react`

### 国际化

- 所有用户可见文案必须放在 `messages/zh.json` 和 `messages/en.json` 中
- 服务端用 `getTranslations()`，客户端用 `useTranslations()`
- 导航链接用 `@/i18n/navigation` 导出的 `Link` 和 `useRouter`，不要用 `next/link` 或 `next/navigation`
- href 不要手动拼 `/${locale}` 前缀，locale-aware 组件会自动处理

### 日期处理

- 日期字符串格式统一用 `yyyy-MM-dd`（如 `"2025-05-09"`）
- 日期操作用 `date-fns`（format, parseISO, addDays, subDays 等）
- 中文 locale 用 `zhCN`，英文用 `enUS`

### 健壮性

- 递归/回退查找逻辑（如 `getStreak`）必须有明确的退出条件和上限
- 边界条件做防御性编程（无数据时返回默认值或 throw）
- Server Actions 中查询用户数据前先验证用户存在

## 关键业务逻辑

### 任务类型

- **daily**: 按日期排列的普通任务，支持 0/25/50/75/100% 五档进度，100% 自动标记完成
- **longterm**: 长期任务，只在今天显示，每天可独立打卡完成，支持备注

### 数据懒加载

- `getPlanSummary()`: 初始加载 — 过去只返回统计摘要，今天返回完整数据，未来返回前 10 条
- `getTasksByDateRange()`: 按需加载 — 展开过去日期或滚动加载更多未来任务
- 过去日期的长期任务：只显示已完成的（通过 completions 记录判断）

### 顺延功能

- `postponeTasks(planId)`: 将今天及以后所有未完成的 daily 任务的 planDate 后移一天

### 连胜统计

- `getStreak(planId)`: 从今天往回数连续完成天数，必须每天所有 daily 任务都完成才算连胜

## 部署

- 生产环境使用 PM2 管理进程（`ecosystem.config.js`），端口 3001，内存限制 512M
- 环境变量：`DATABASE_URL`（PostgreSQL）, `SMTP_*`（邮件发送）, `PLANFLOW_AGENT_*`（AI 配置）
- 部署前确保 `npm run build` 通过
- Nginx 反向代理配置在 `deploy/` 目录
