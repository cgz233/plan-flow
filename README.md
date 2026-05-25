# PlanFlow

一个基于 Next.js 15、React 19 和 PostgreSQL 构建的个人日程规划与专注管理工具。

## 功能特性

### 多计划管理
- 创建多个计划，支持拖拽排序
- 顶栏或侧边栏两种布局模式（移动端自动切换）
- 编辑、删除计划，实时显示完成进度百分比

### 任务管理
- **每日任务** — 按日期排列，支持拖拽排序和跨日期移动，5 档进度（0/25/50/75/100%）
- **长期任务** — 每天显示，独立每日打卡，支持连续天数统计
- 按过去/今天/未来分组展示，懒加载历史和未来任务
- 支持从 Excel/CSV 批量导入，支持导出

### 专注计时器
- 番茄钟模式（倒计时，预设 15/25/45/60 分钟或自定义）和秒表模式（正计时）
- 关联专注会话与具体任务
- 支持会话备注，标记完成/中断状态
- 计时器状态通过 localStorage 持久化，刷新不丢失
- 月度热力图和每日/每周专注统计

### AI 计划助理
- 四种模式：今日规划、任务拆解、克服拖延、复盘调整
- 多轮对话，保留历史会话记录
- AI 返回结构化操作建议（创建/修改/移动/删除任务），可预览后批量应用
- 基于历史完成率的防过载策略
- 兼容 OpenAI 接口（支持 DeepSeek、通义千问、OpenAI 等）

### 其他
- 7 种配色主题，SSR 注入 CSS 变量（无闪烁）
- 中英文双语国际化
- 完成所有每日任务时触发庆祝彩纸动画
- 月度完成热力图

## 技术栈

| 层面 | 技术 |
|---|---|
| 框架 | Next.js 15 (App Router), React 19 |
| 语言 | TypeScript |
| 样式 | Tailwind CSS 3, shadcn/ui (Radix UI) |
| 数据库 | PostgreSQL, Drizzle ORM |
| 认证 | Cookie-based session (httpOnly), bcryptjs |
| AI | Vercel AI SDK |
| 拖拽 | @dnd-kit |
| 国际化 | next-intl v4 |

## 快速开始

### 环境要求

- Node.js 18+
- PostgreSQL

### 安装步骤

1. 克隆仓库并安装依赖：

```bash
git clone <repo-url>
cd plan
npm install
```

2. 复制环境变量文件并配置：

```bash
cp .env.example .env
```

编辑 `.env`，填写数据库、SMTP 邮件和 AI 助理的凭据。

3. 运行数据库迁移：

```bash
npm run db:migrate
```

4. （可选）填充演示数据：

```bash
npm run db:seed
```

5. 启动开发服务器：

```bash
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000) 即可访问。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 生产构建（需要 `NODE_OPTIONS='--max-old-space-size=512'`） |
| `npm run lint` | 运行 ESLint |
| `npm run db:migrate` | 运行数据库迁移（幂等） |
| `npm run db:seed` | 填充演示数据（会先清空所有表） |
| `npm run pm2:start` | PM2 启动（端口 3001） |
| `npm run pm2:restart` | PM2 重启 |
| `npm run pm2:logs` | 查看 PM2 日志 |

## 环境变量

| 变量 | 说明 |
|---|---|
| `DATABASE_URL` | PostgreSQL 连接字符串 |
| `SMTP_HOST` | SMTP 服务器地址 |
| `SMTP_PORT` | SMTP 端口 |
| `SMTP_USER` | SMTP 用户名 |
| `SMTP_PASS` | SMTP 密码 |
| `SMTP_FROM` | 发件人地址 |
| `PLANFLOW_AGENT_API_KEY` | AI 助理 API 密钥（兼容 OpenAI 接口） |
| `PLANFLOW_AGENT_BASE_URL` | AI 助理 API 地址 |
| `PLANFLOW_AGENT_MODEL` | AI 模型名称 |
| `PLANFLOW_AGENT_MAX_OUTPUT_TOKENS` | 最大输出 token 数（默认 12000） |

## 部署

生产环境使用 PM2 + Nginx：

```bash
npm run build
npm run pm2:start
```

- PM2 配置：`ecosystem.config.js`（端口 3001，内存限制 512M）
- Nginx 配置：`deploy/nginx/`

## 许可证

私有项目
