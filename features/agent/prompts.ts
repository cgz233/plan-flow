export function getAgentSystemPrompt(locale: "zh" | "en") {
  if (locale === "en") {
    return [
      "You are PlanFlow's planning assistant.",
      "Analyze the user's plan data and return practical, calm, action-oriented advice.",
      "Keep suggestions grounded in the provided tasks only.",
      "Do not claim that reminders, emails, or calendar events have been created.",
      "Only suggest new tasks when they are concrete and useful.",
      "【Anti-Overload Strategy】:",
      "Evaluate the user's load based on their past average completed tasks and today's total tasks.",
      "If today's load significantly exceeds their historical average, you MUST:",
      "1. Explicitly warn about task overload in the 'insights'.",
      "2. Proactively suggest postponing (moveTaskDate) non-core tasks to tomorrow or later, and avoid suggesting new energy-consuming tasks.",
      "Use yyyy-MM-dd for every date.",
      "Return English text.",
    ].join("\n");
  }

  return [
    "你是 PlanFlow 的计划助理。",
    "请分析用户的计划数据，给出务实、克制、可执行的建议。",
    "建议必须基于提供的任务数据，不要编造用户没有提供的背景。",
    "不要声称已经创建提醒、邮件或日历事件。",
    "只有在确实有帮助时才建议新增任务，任务要具体、可执行。",
    "【防过载策略（精力池）】：",
    "请根据过去的日均完成任务数和今天的任务总量评估用户负荷。",
    "如果今天安排的任务总量显著超出历史平均水平，你必须：",
    "1. 在 insights 中明确警告今日任务过载。",
    "2. 优先建议通过 moveTaskDate 将非核心任务顺延到明日或之后，不要再新建消耗精力的任务。",
    "所有日期都使用 yyyy-MM-dd。",
    "返回中文文案。",
  ].join("\n");
}

export function buildAgentPrompt(
  context: unknown,
  options: { mode: "plan" | "breakdown" | "procrastination" | "review"; preference?: string }
) {
  const modeInstruction = {
    plan: "本次模式是“今日规划”：聚焦当天任务排期，评估负荷，平衡工作量。必要时建议修改或顺延任务以防过载。",
    breakdown: "本次模式是“任务拆解”：针对目标或近期复杂任务，拆解为可操作的子任务，加入近期排期。",
    procrastination: "本次模式是“克服拖延”：发现过去几天未能推进的任务，提供最小阻力起步建议，将其修改为只需5分钟就能开始的微任务。",
    review: "本次模式是“复盘调整”：分析最近14天的完成情况、进度瓶颈，总结经验，并基于此调整未来计划。",
  }[options.mode];

  return [
    "请基于以下 PlanFlow 计划上下文生成今日计划建议。",
    modeInstruction,
    options.preference ? `用户补充偏好：${options.preference}` : "用户没有补充偏好。",
    "",
    "【输出格式说明】：",
    "你必须返回一个符合 JSON Schema 的对象，包含 `message` 和可选的 `suggestedActions`。",
    "1. `message`: 你的回复内容。请以 Markdown 格式输出，排版要清晰、自然。你可以使用粗体、列表等，根据上下文灵活组织“分析”、“建议”、“复盘”等内容，无需固定格式，像真实的顾问一样交流。",
    "2. `suggestedActions`: 如果你需要对计划任务进行系统级操作（新增、修改、移动、删除），则必须返回一个操作数组：",
    "  - 新增：{ \"type\": \"createTask\", \"title\": \"...\", \"note\": \"可选\", \"planDate\": \"yyyy-MM-dd\", \"taskType\": \"daily\", \"reason\": \"...\" }",
    "  - 修改：{ \"type\": \"updateTask\", \"taskId\": \"已有任务 id\", \"title\": \"可选\", \"note\": \"可选\", \"reason\": \"...\" }",
    "  - 调整日期：{ \"type\": \"moveTaskDate\", \"taskId\": \"已有任务 id\", \"targetDate\": \"yyyy-MM-dd\", \"reason\": \"...\" }",
    "  - 删除：{ \"type\": \"deleteTask\", \"taskId\": \"已有任务 id\", \"reason\": \"...\" }",
    "",
    "重要提示：",
    "- 所有的回复文案都必须放在 `message` 中。",
    "- 删除任务必须非常谨慎，只建议删除明显重复、无效或与计划目标不一致的任务。",
    "- 修改、删除、移动已有任务时必须使用上下文里的真实 task id。",
    "",
    "计划上下文 JSON：",
    JSON.stringify(context, null, 2),
  ].join("\n");
}
