export const TOOL_LABELS = {
  add_task: '添加任务',
  list_tasks: '查看任务',
  get_task: '查看任务详情',
  update_task: '更新任务',
  delete_task: '删除任务',
  generate_study_plan: '生成学习计划',
  get_weather: '查询天气',
  save_note: '保存笔记',
  search_notes: '搜索笔记',
  update_note: '更新笔记',
  delete_note: '删除笔记',
  start_focus: '开始专注',
  finish_focus: '结束专注',
  set_preference: '记住偏好',
  get_preferences: '读取偏好',
  get_study_report: '生成学习报告',
};

/** 生成给时间线 UI 看的一句执行摘要。 */
export function summarizeToolResult(tool, result) {
  const data = result?.data || {};
  if (!result?.ok) return result?.error || '执行失败';
  switch (tool) {
    case 'add_task': {
      const t = data.task;
      return `已添加 #${t.id}「${t.title}」${t.due_info?.text ? ` · ${t.due_info.text}` : ''}`;
    }
    case 'list_tasks':
      return `查看任务 · 共 ${data.count} 项`;
    case 'get_task':
      return `查看任务 #${data.task?.id}「${data.task?.title}」`;
    case 'update_task': {
      const t = data.task;
      return `已更新 #${t.id}「${t.title}」${t.status === 'completed' ? ' · 已完成' : ''}${t.due_info?.text && t.due_info.tone !== 'none' ? ` · ${t.due_info.text}` : ''}`;
    }
    case 'delete_task':
      return `已删除 #${data.task?.id}「${data.task?.title}」`;
    case 'generate_study_plan':
      return `生成 ${data.plan?.days ?? 0} 天学习计划 · 已排 ${data.plan?.total_scheduled_minutes ?? 0} 分钟`;
    case 'get_weather': {
      const w = data.weather;
      return w ? `${w.city}${w.label}：${w.condition}，${w.tempC}℃，降水概率 ${w.chanceOfRain}%` : '天气查询完成';
    }
    case 'save_note':
      return `已保存笔记「${data.note?.title}」`;
    case 'search_notes':
      return `找到 ${data.count} 条笔记`;
    case 'update_note':
      return `已更新笔记 #${data.note?.id}「${data.note?.title}」`;
    case 'delete_note':
      return `已删除笔记 #${data.note?.id}「${data.note?.title}」`;
    case 'start_focus':
      return `开始 ${data.focus?.minutes} 分钟专注${data.focus?.task ? ` · ${data.focus.task.title}` : ''}`;
    case 'finish_focus':
      return `专注${data.focus?.status === 'completed' ? '完成' : '结束'}`;
    case 'set_preference':
      return `已记住 ${data.preference?.key} = ${data.preference?.value}`;
    case 'get_preferences':
      return `已读取 ${Object.keys(data.preferences || {}).length} 项长期偏好`;
    case 'get_study_report': {
      const r = data.report || {};
      return `近 ${r.days ?? 7} 天学习报告 · 完成 ${r.tasks_completed ?? 0} 项任务 · 专注 ${r.focus_minutes ?? 0} 分钟`;
    }
    default:
      return '执行完成';
  }
}

/** 把一次 MCP 调用包装成可持久化、可渲染的 action。 */
export function toAction(tool, args, result) {
  return {
    tool,
    label: TOOL_LABELS[tool] || tool,
    summary: summarizeToolResult(tool, result),
    ok: Boolean(result?.ok),
    error: result?.ok ? null : (result?.error || '执行失败'),
    data: result?.data || null,
    args: args || {},
  };
}
