import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadConfig } from './config.js';
import { Store } from './db.js';
import {
  dateKeyToUtc,
  formatDateTimeFull,
  formatDue,
  isValidDateKey,
} from './calendar.js';
import { buildStudyPlan } from './planner.js';
import { fetchWeather } from './weather.js';
import { matchTasksByHint } from './task-match.js';

function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data) }] };
}

function fail(error) {
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ error: error?.message || String(error) }) }],
  };
}

function guarded(handler) {
  return async (args) => {
    try {
      return ok(await handler(args || {}));
    } catch (error) {
      return fail(error);
    }
  };
}

function normalizeDue(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('due_at 必须是 ISO 8601 时间字符串，例如 2026-12-25T15:59:00.000Z');
  return date.toISOString();
}

function withDue(task) {
  return task ? { ...task, due_label: formatDateTimeFull(task.due_at), due_info: formatDue(task.due_at) } : task;
}

const dueAtSchema = z.string().nullable().optional()
  .describe('ISO 8601 截止时间（UTC，例如 2026-12-25T15:59:00.000Z）；不知道时省略或 null');
const prioritySchema = z.enum(['high', 'medium', 'low']).describe('优先级：high / medium / low');

/**
 * 创建一个「知行」MCP Server。所有工具直接复用 SQLite Store，不依赖 Web 服务。
 */
export function createZhixingMcpServer({ store, config = loadConfig(), now = () => new Date(), fetchImpl = globalThis.fetch }) {
  const server = new McpServer({ name: 'zhixing-campus-agent', version: '1.1.0-beta.1' });

  server.registerTool('add_task', {
    title: '添加任务',
    description: '把一句话待办或截止提醒保存到 SQLite。task 标题应只保留要做的事，不要把时间词写进标题；时间解析结果放在 due_at。',
    inputSchema: z.object({
      title: z.string().min(1).max(200).describe('任务标题，例如：提交软件工程实验报告'),
      due_at: dueAtSchema,
      priority: prioritySchema.optional(),
      course: z.string().max(40).nullable().optional().describe('所属课程，可选'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, guarded(async (args) => {
    const task = store.createTask({
      title: args.title,
      due_at: normalizeDue(args.due_at) ?? null,
      priority: args.priority ?? 'medium',
      course: args.course ?? null,
    });
    return { task: withDue(task) };
  }));

  server.registerTool('list_tasks', {
    title: '查看任务',
    description: '查看任务列表，可按状态、课程或关键词筛选；默认返回所有未完成任务。',
    inputSchema: z.object({
      status: z.enum(['open', 'todo', 'doing', 'completed', 'all']).optional().describe('open=未完成（默认），completed=已完成，all=全部'),
      course: z.string().max(40).optional(),
      query: z.string().max(60).optional(),
      limit: z.number().int().min(1).max(500).optional(),
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => {
    const tasks = store.listTasks(args);
    return { tasks: tasks.map(withDue), count: tasks.length };
  }));

  server.registerTool('get_task', {
    title: '查看任务详情',
    description: '按任务编号读取单个任务的详情。',
    inputSchema: z.object({ id: z.number().int().positive() }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => {
    const task = store.getTask(args.id);
    if (!task) throw new Error(`任务 #${args.id} 不存在`);
    return { task: withDue(task) };
  }));

  server.registerTool('update_task', {
    title: '修改任务',
    description: '修改任务标题、截止时间、优先级、状态或课程。只传需要修改的字段；status=completed 表示完成。',
    inputSchema: z.object({
      id: z.number().int().positive(),
      title: z.string().min(1).max(200).optional(),
      due_at: dueAtSchema,
      priority: prioritySchema.optional(),
      status: z.enum(['todo', 'doing', 'completed']).optional(),
      course: z.string().max(40).nullable().optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => {
    const patch = {};
    for (const key of ['title', 'priority', 'status', 'course']) {
      if (args[key] !== undefined) patch[key] = args[key];
    }
    const due = normalizeDue(args.due_at);
    if (due !== undefined) patch.due_at = due;
    const task = store.updateTask(args.id, patch);
    return { task: withDue(task) };
  }));

  server.registerTool('delete_task', {
    title: '删除任务',
    description: '永久删除一个任务。仅在用户明确要求删除时调用。',
    inputSchema: z.object({ id: z.number().int().positive() }),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  }, guarded(async (args) => {
    const deleted = store.deleteTask(args.id);
    return { deleted: true, task: withDue(deleted) };
  }));

  server.registerTool('generate_study_plan', {
    title: '生成学习计划',
    description: '根据当前未完成任务、截止时间、优先级和每日可投入时长，生成按天切分的可执行学习计划并保存。没有任务时返回空计划提示。',
    inputSchema: z.object({
      days: z.number().int().min(1).max(14).optional().describe('计划天数，默认 3'),
      hours_per_day: z.number().min(0.5).max(12).optional().describe('每天可学习小时数，默认 2'),
      start_date: z.string().optional().describe('开始日期 YYYY-MM-DD（北京时间），默认今天'),
      focus: z.enum(['auto', 'morning', 'afternoon', 'evening']).optional().describe('偏好时段，默认 auto'),
      title: z.string().max(120).optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, guarded(async (args) => {
    const current = now();
    let startDate = null;
    if (args.start_date) {
      if (!isValidDateKey(args.start_date)) throw new Error('start_date 格式需为 YYYY-MM-DD');
      startDate = dateKeyToUtc(args.start_date);
    }
    const tasks = store.listTasks({ status: 'open', limit: 500 });
    const generated = buildStudyPlan({
      tasks,
      days: args.days ?? 3,
      hoursPerDay: args.hours_per_day ?? 2,
      startDate,
      focus: args.focus ?? 'auto',
      now: current,
    });
    const title = args.title?.trim() || `${generated.days}天学习计划`;
    const record = store.savePlan({
      title,
      start_date: generated.start_date,
      days: generated.days,
      hours_per_day: generated.hours_per_day,
      plan: generated,
    });
    return {
      plan: {
        id: record.id,
        title: record.title,
        created_at: record.created_at,
        ...generated,
      },
    };
  }));

  server.registerTool('get_weather', {
    title: '查询天气',
    description: '通过外部 wttr.in API 查询指定城市今天或明天的天气与降雨概率，用于出行或学习安排。',
    inputSchema: z.object({
      city: z.string().max(40).optional().describe('城市名；未提供时使用用户偏好中的常用城市'),
      when: z.enum(['today', 'tomorrow']).optional().describe('today（默认）或 tomorrow'),
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, guarded(async (args) => {
    const preferred = store.getPreference('city');
    const city = args.city?.trim() || preferred || config.weather.defaultCity;
    const weather = await fetchWeather({
      city,
      when: args.when ?? 'today',
      config,
      fetchImpl,
      now: now(),
    });
    return { weather, used_default_city: !args.city?.trim() };
  }));

  server.registerTool('save_note', {
    title: '保存笔记',
    description: '保存一条学习笔记/灵感，自动生成标题或使用传入标题，可附带标签。',
    inputSchema: z.object({
      title: z.string().max(80).optional(),
      content: z.string().min(1).max(5000),
      tags: z.array(z.string().max(20)).max(8).optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, guarded(async (args) => ({ note: store.createNote(args) })));

  server.registerTool('search_notes', {
    title: '搜索笔记',
    description: '按关键词在笔记标题、正文和标签中检索；不传关键词时返回最近笔记。',
    inputSchema: z.object({
      query: z.string().max(60).optional(),
      limit: z.number().int().min(1).max(20).optional(),
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => {
    const notes = store.searchNotes({ query: args.query ?? '', limit: args.limit ?? 8 });
    return { notes, count: notes.length };
  }));

  server.registerTool('update_note', {
    title: '更新笔记',
    description: '更新已有笔记的标题、正文或标签；只需传入要修改的字段。',
    inputSchema: z.object({
      id: z.number().int().positive(),
      title: z.string().min(1).max(80).optional(),
      content: z.string().min(1).max(5000).optional(),
      tags: z.array(z.string().max(20)).max(8).optional(),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, guarded(async (args) => {
    const { id, ...patch } = args;
    return { note: store.updateNote(id, patch) };
  }));

  server.registerTool('delete_note', {
    title: '删除笔记',
    description: '按编号删除一条笔记；仅在用户明确要求删除时调用。',
    inputSchema: z.object({ id: z.number().int().positive() }),
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => ({ deleted: true, note: store.deleteNote(args.id) })));

  server.registerTool('start_focus', {
    title: '开始专注计时',
    description: '为某个任务开始一个番茄钟/专注计时（默认 25 分钟），会在页面上显示倒计时。',
    inputSchema: z.object({
      task_id: z.number().int().positive().nullable().optional(),
      task_title: z.string().max(200).optional().describe('不知道任务编号时，可传任务标题供匹配'),
      minutes: z.number().int().min(1).max(180).optional().describe('专注分钟数，默认 25'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, guarded(async (args) => {
    let taskId = args.task_id ?? null;
    if (!taskId && args.task_title) {
      const matched = matchTasksByHint(store.listTasks({ status: 'all', limit: 500 }), args.task_title);
      if (!matched.task) {
        if (matched.candidates.length > 1) {
          throw new Error(`找到多个匹配任务，请用编号指定：${matched.candidates.map((t) => `#${t.id} ${t.title}`).join('；')}`);
        }
        throw new Error(`没有找到与「${args.task_title}」匹配的未完成任务`);
      }
      taskId = matched.task.id;
    }
    const focus = store.startFocus({ task_id: taskId, minutes: args.minutes ?? 25 });
    return { focus: { ...focus, task: taskId ? withDue(store.getTask(taskId)) : null } };
  }));

  server.registerTool('finish_focus', {
    title: '结束专注计时',
    description: '将某个专注记录标记为已完成或已中断。',
    inputSchema: z.object({
      id: z.number().int().positive(),
      completed: z.boolean().optional().describe('true=完成，false=中断；默认 true'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => ({ focus: store.finishFocus(args.id, args.completed ?? true) })));

  server.registerTool('set_preference', {
    title: '记住长期偏好',
    description: '保存用户明确要求记住的长期信息。常用 key：city（常用城市）、name（称呼）、daily_hours（默认每日学习小时数）。',
    inputSchema: z.object({
      key: z.string().min(1).max(40).regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/),
      value: z.union([z.string().max(300), z.number(), z.boolean()]),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => ({ preference: store.setPreference(args.key, args.value) })));

  server.registerTool('get_preferences', {
    title: '读取长期偏好',
    description: '读取之前保存的用户长期偏好。',
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async () => ({ preferences: store.getPreferences() })));

  server.registerTool('get_study_report', {
    title: '生成学习报告',
    description: '按北京时间汇总过去 N 天（含今天，默认 7 天，1–90 天）的学习记录：完成任务、专注分钟、新增笔记/计划、活跃天数与待办风险。',
    inputSchema: z.object({
      days: z.number().int().min(1).max(90).optional().describe('统计最近多少天，默认 7 天'),
    }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, guarded(async (args) => store.getStudyReport({ days: args.days ?? 7, now: now() })));

  return server;
}

async function main() {
  const config = loadConfig();
  const store = new Store(config.dbPath);
  const server = createZhixingMcpServer({ store, config });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[zhixing-mcp] MCP Server 已通过 stdio 启动，数据库：${path.resolve(config.dbPath)}`);

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      await server.close();
      store.close();
    } catch (error) {
      console.error('[zhixing-mcp] 关闭时出现错误：', error.message);
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const executedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (executedDirectly) {
  main().catch((error) => {
    console.error('[zhixing-mcp] 启动失败：', error);
    process.exit(1);
  });
}
