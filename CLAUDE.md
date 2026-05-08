请你作为资深全栈工程师，直接为我创建一个可运行的「学习计划管理网站」MVP。

## 项目概述

- 项目名称：PlanFlow
- 项目一句话说明：一个用于按日期制定学习计划、标记完成状态、调整完成进度，并自动顺延未完成任务的计划管理网站。
- 目标用户：正在自学课程、技能或长期项目的个人用户。
- 核心问题：用户经常制定每日学习计划，但实际执行时会出现延期、部分完成、临时调整等情况，需要一个清晰、可操作、能自动顺延未完成计划的工具。

## 项目目标

- 帮助用户按日期创建学习计划。
- 支持每天安排多个计划任务。
- 支持用户点击完成计划，也可以取消完成状态。
- 支持为计划选择完成进度，例如 0%、25%、50%、75%、100%。
- 当某一天的计划没有完成时，可以自动顺延到后续日期。
- 首版重点完成「创建计划 - 查看每日计划 - 更新进度 - 完成 / 取消完成 - 顺延未完成计划」这一核心路径。

## MVP 功能范围

### 1. 计划创建

- 用户可以创建一个学习计划项目，例如「机器学习学习计划」。
- 每个计划项目下可以添加多个按日期排列的任务。
- 每个任务包含：
  - 标题
  - 所属日期
  - 排序序号
  - 完成进度
  - 是否完成
  - 备注，可选
- 支持一次性录入多天计划。
- 默认示例数据如下：

```text
5月1日：
1. 机器学习基础
2. 特征工程

5月2日：
1. KNN
2. 线性回归

5月3日：
1. 梯度下降
2. 逻辑回归
```

### 2. 每日计划视图

- 首页或 Dashboard 展示按日期分组的计划任务。
- 每一天显示：
  - 日期
  - 当日任务数量
  - 已完成数量
  - 完成率
  - 任务列表
- 每个任务显示：
  - 序号
  - 标题
  - 当前进度
  - 完成状态
  - 操作按钮

### 3. 完成与取消完成

- 用户可以点击按钮将任务标记为完成。
- 标记完成后：
  - `isCompleted = true`
  - `progress = 100`
  - 显示完成状态
- 用户可以取消完成。
- 取消完成后：
  - `isCompleted = false`
  - 进度可以回到 0，或保持用户之前选择的进度。
- 交互需要有明确反馈，例如 toast 或按钮状态变化。

### 4. 完成进度选择

- 每个任务可以选择完成进度。
- MVP 阶段使用固定进度选项：
  - 0%
  - 25%
  - 50%
  - 75%
  - 100%
- 当进度选择为 100% 时，任务自动视为完成。
- 当进度低于 100% 时，任务自动视为未完成。
- UI 可以使用 Select、Slider 或 Segmented Control 实现。

### 5. 未完成任务顺延

- 用户可以点击「顺延未完成计划」按钮。
- 系统检查指定日期或当前日期之前未完成的任务。
- 对未完成任务执行顺延：
  - 将任务移动到下一个可用日期。
  - 保留原任务标题、备注和进度。
  - 更新任务的日期。
  - 保持任务在新日期中的合理排序。
- 如果某一天有多个未完成任务，应整体按原顺序顺延。
- 顺延后页面应立即刷新或重新获取数据。
- MVP 阶段不需要复杂算法，只需要保证未完成任务可以顺延到后一天或下一个学习日。

## 非目标

- 首版不要实现复杂团队协作。
- 首版不要实现多用户组织、角色权限、多租户系统。
- 不要引入微服务。
- 不要拆成独立前后端项目。
- 不要实现复杂日历拖拽。
- 不要实现 AI 自动生成学习计划，后续可以扩展。
- 不要引入 Redux、MobX 等重型状态管理。
- 不要为了通用性设计过重的任务系统。

## 技术栈要求

- 前端：Next.js App Router + TypeScript
- 样式：Tailwind CSS
- UI：shadcn/ui
- 后端：Next.js Route Handlers + Server Actions
- 数据库：PostgreSQL
- BaaS：Supabase，用于数据库、鉴权和环境管理
- ORM：Drizzle ORM
- 校验：Zod
- 部署：Vercel

如果为了让 MVP 更容易本地运行，可以先提供 mock seed 数据，但代码结构必须预留真实数据库接入。

## 页面与信息架构

### 1. 首页 / Dashboard `/`

- 展示当前学习计划概览。
- 显示整体完成进度。
- 显示按日期分组的每日计划。
- 提供创建任务入口。
- 提供顺延未完成计划按钮。

### 2. 计划详情页 `/plans/[planId]`

- 展示某个学习计划的完整任务列表。
- 按日期分组展示任务。
- 支持修改任务完成进度。
- 支持完成 / 取消完成。
- 支持顺延该计划内未完成任务。

### 3. 创建计划页 `/plans/new`

- 创建学习计划名称、描述、开始日期。
- 支持添加多条任务。
- 每条任务可选择日期、标题、备注。
- 提交时使用 Server Action 写入数据库。

### 4. 编辑任务交互

- MVP 可以使用 Dialog 或 inline form。
- 支持编辑任务标题、日期、进度、备注。
- 表单提交中要有 loading 状态。

## 数据模型

请使用 Drizzle ORM 定义以下核心表。

### users

如果接入 Supabase Auth：

- id
- email
- name
- createdAt

MVP 如暂不实现完整登录，也要保留 userId 字段设计。

### plans

- id
- userId
- title
- description
- startDate
- createdAt
- updatedAt

### plan_tasks

- id
- planId
- title
- note
- planDate
- sortOrder
- progress
- isCompleted
- completedAt
- createdAt
- updatedAt

### 实体关系

- 一个 user 可以拥有多个 plan。
- 一个 plan 可以包含多个 plan_task。
- plan_task 按 `planDate` 和 `sortOrder` 排序展示。

## 服务端要求

- 创建计划使用 Server Action。
- 创建任务使用 Server Action。
- 更新任务进度使用 Server Action。
- 完成 / 取消完成任务使用 Server Action。
- 顺延未完成任务使用 Server Action。
- 所有输入必须使用 Zod 校验。
- 数据查询优先放在服务端完成。
- 对外接口或后续 webhook 才使用 Route Handlers。
- 服务端必须校验用户身份和数据归属，避免用户操作别人的计划。

## 关键业务规则

### 任务完成规则

- 当用户点击完成：
  - 设置 `progress = 100`
  - 设置 `isCompleted = true`
  - 设置 `completedAt = 当前时间`

- 当用户取消完成：
  - 设置 `isCompleted = false`
  - 设置 `completedAt = null`
  - `progress` 可设置为 0，或保持当前值但不能为 100

- 当用户手动选择进度：
  - 如果 `progress === 100`，自动完成任务。
  - 如果 `progress < 100`，自动取消完成状态。

### 顺延规则

- 找出目标日期及之前所有未完成任务。
- 按原日期和排序顺序处理。
- 将这些任务顺延到后一天或下一个可用日期。
- 如果新日期已有任务，将顺延任务追加到当天任务列表后面。
- 顺延后保持任务顺序稳定。
- 只顺延未完成任务，不影响已完成任务。

## UI / UX 要求

- 整体界面应清晰、克制、适合日常高频使用。
- 不要做成营销落地页，第一屏应直接是可用的计划工作台。
- 使用 shadcn/ui 组件构建：
  - Button
  - Card
  - Dialog
  - Input
  - Textarea
  - Select
  - Progress
  - Badge
  - Tabs 或 Calendar 视图，如需要
- 每个任务行应清楚显示：
  - 任务标题
  - 日期
  - 进度
  - 完成状态
  - 操作按钮
- 必须处理：
  - loading 状态
  - error 状态
  - empty 状态
  - submitting 状态
  - 成功反馈
- 适配桌面端和移动端。
- 移动端任务列表应易读、按钮不拥挤。

## 工程与代码规范

- 使用 TypeScript。
- 避免 `any`。
- 使用 Next.js App Router。
- 优先使用 Server Components。
- 仅在需要交互状态的组件中使用 `use client`。
- 表单校验使用 Zod。
- 数据库访问逻辑放在 `db/` 或 `lib/db/`。
- Server Actions 按业务模块组织。
- 不要把数据库逻辑散落在 UI 组件中。
- 保持函数职责单一，命名清晰。
- 优先可读性，不要炫技式抽象。

## 推荐目录结构

```text
app/
  page.tsx
  plans/
    new/
      page.tsx
    [planId]/
      page.tsx
  actions/
    plans.ts
    tasks.ts

components/
  ui/
  layout/
  empty-state.tsx
  loading-state.tsx

features/
  plans/
    components/
      plan-dashboard.tsx
      plan-form.tsx
      plan-day-group.tsx
      task-item.tsx
      progress-selector.tsx
    schemas.ts
    types.ts

db/
  schema.ts
  index.ts
  seed.ts

lib/
  auth.ts
  utils.ts

types/
  index.ts

public/
```

## 实现步骤

请按以下顺序实现：

1. 初始化 Next.js + TypeScript + Tailwind CSS 项目。
2. 安装并配置 shadcn/ui。
3. 建立基础目录结构。
4. 定义 Drizzle 数据模型。
5. 创建示例 seed 数据，包含以下学习计划：
   - 5月1日：机器学习基础、特征工程
   - 5月2日：KNN、线性回归
   - 5月3日：梯度下降、逻辑回归
6. 实现 Dashboard 页面。
7. 实现按日期分组的任务展示。
8. 实现任务完成 / 取消完成。
9. 实现任务进度选择。
10. 实现顺延未完成任务。
11. 实现创建计划和创建任务表单。
12. 补齐 loading / error / empty / submitting 状态。
13. 确保项目可以本地运行。

## 输出要求

- 请直接开始创建项目，而不是只输出建议。
- 先完成可运行 MVP。
- 先给出项目目录结构。
- 然后实现关键文件代码。
- 说明每个核心文件的作用。
- 最后说明如何本地运行项目。
- 如果某些配置需要环境变量，请提供 `.env.example`。
- 最后列出后续可扩展方向，但不要在 MVP 中提前实现。
