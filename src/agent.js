import { formatDue } from './calendar.js';

const PRIORITY_LABEL = { high: '高', medium: '中', low: '低' };

function sanitizeSessionId(value) {
  const id = String(value || 'default').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  return id || 'default';
}

export function decorateTask(task, now = new Date()) {
  return {
    ...task,
    due_info: formatDue(task.due_at, now),
    priority_label: PRIORITY_LABEL[task.priority] || '中',
  };
}

/**
 * 对话编排层：持久化消息与会话上下文、选择 LLM 或本地引擎、在云模型失败时安全降级。
 */
export class AgentService {
  constructor({ store, tools, config, localAgent, llmAgent, now = () => new Date(), logger = console }) {
    this.store = store;
    this.tools = tools;
    this.config = config;
    this.localAgent = localAgent;
    this.llmAgent = llmAgent;
    this.now = now;
    this.logger = logger;
  }

  modeInfo() {
    const llmEnabled = Boolean(this.config.llm.apiKey && !this.config.llm.forceLocal);
    return {
      mode: llmEnabled ? 'llm' : 'local',
      label: llmEnabled ? '云端模型 + MCP' : '本地规划引擎 + MCP',
      model: llmEnabled ? this.config.llm.model : null,
      tools: this.tools.tools.length,
      forceLocal: Boolean(this.config.llm.forceLocal),
    };
  }

  snapshotTasks(limit = 100) {
    const now = this.now();
    return this.store.listTasks({ status: 'open', limit }).map((t) => decorateTask(t, now));
  }

  stats() {
    const now = this.now();
    const open = this.store.listTasks({ status: 'open', limit: 500 });
    const completed = this.store.listTasks({ status: 'completed', limit: 500 });
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(now);
    const overdue = open.filter((t) => t.due_at && new Date(t.due_at).getTime() < now.getTime()).length;
    const dueToday = open.filter((t) => t.due_at && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(t.due_at)) === todayKey).length;
    return {
      open: open.length,
      completed: completed.length,
      overdue,
      due_today: dueToday,
      total: open.length + completed.length,
    };
  }

  async chat({ sessionId, message } = {}) {
    const sid = sanitizeSessionId(sessionId);
    const text = String(message ?? '').trim();
    if (!text) throw Object.assign(new Error('消息不能为空'), { statusCode: 400 });
    if (text.length > 2000) throw Object.assign(new Error('单条消息请控制在 2000 字以内'), { statusCode: 400 });

    const context = this.store.getSessionContext(sid);
    const now = this.now();
    this.store.addMessage(sid, { role: 'user', content: text });

    const llmEnabled = Boolean(this.config.llm.apiKey && !this.config.llm.forceLocal);
    let result;
    if (llmEnabled) {
      try {
        const history = this.store.getMessages(sid, 30);
        result = await this.llmAgent.run({ history, context, now, sessionId: sid });
      } catch (error) {
        this.logger.warn?.(`[agent] 大模型模式失败：${error.message}`);
        if (error.partialActions?.length) {
          const summaries = error.partialActions.map((a) => a.summary).join('；');
          result = {
            reply: `云端模型在执行过程中断开了，不过以下操作已经完成：${summaries}。为避免重复执行，我没有自动重试。你可以查看右侧看板确认结果，然后再告诉我下一步。`,
            mode: 'llm-error',
            actions: error.partialActions,
            context: error.partialContext || context,
            suggestions: ['查看我的待办', '帮我制定 3 天学习计划'],
            plan: null,
            focus: null,
            notice: '云端模型连接中断；已保留已执行的操作，未自动重试。',
          };
        } else {
          const local = await this.localAgent.run({ text, context });
          result = {
            ...local,
            mode: 'local-fallback',
            notice: '云端模型暂时不可用，已自动切换到本地规划引擎。',
          };
        }
      }
    } else {
      result = await this.localAgent.run({ text, context });
    }

    this.store.setSessionContext(sid, result.context || context);
    const assistantMessage = this.store.addMessage(sid, {
      role: 'assistant',
      content: result.reply,
      mode: result.mode,
      actions: result.actions,
    });
    const tasks = this.snapshotTasks();
    const stats = this.stats();

    return {
      sessionId: sid,
      reply: result.reply,
      mode: result.mode,
      actions: result.actions || [],
      suggestions: result.suggestions || [],
      plan: result.plan || null,
      focus: result.focus || null,
      notice: result.notice || null,
      usage: result.usage || null,
      messageId: assistantMessage.id,
      tasks,
      stats,
      modeInfo: this.modeInfo(),
    };
  }

  getSession(sessionId) {
    const sid = sanitizeSessionId(sessionId);
    const messages = this.store.getMessages(sid, 100).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      mode: m.mode,
      actions: m.actions,
      created_at: m.created_at,
    }));
    const now = this.now();
    return {
      sessionId: sid,
      messages,
      tasks: this.snapshotTasks(),
      stats: this.stats(),
      modeInfo: this.modeInfo(),
      context: this.store.getSessionContext(sid),
    };
  }
}

export { sanitizeSessionId };
