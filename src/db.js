import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dateKey, startOfShanghaiDay } from './calendar.js';

const PRIORITIES = new Set(['high', 'medium', 'low']);
const TASK_STATUSES = new Set(['todo', 'doing', 'completed']);

function nowIso() {
  return new Date().toISOString();
}

function safeJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

function normalizeNoteTags(tags) {
  return (Array.isArray(tags) ? tags : String(tags ?? '').split(/[,，\s]+/))
    .map((t) => cleanText(t, 20)).filter(Boolean).slice(0, 8);
}

function normalizePriority(value) {
  const v = String(value ?? 'medium').toLowerCase();
  return PRIORITIES.has(v) ? v : 'medium';
}

function mapTask(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    title: row.title,
    due_at: row.due_at || null,
    priority: row.priority,
    status: row.status,
    course: row.course || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    completed_at: row.completed_at || null,
  };
}

function mapNote(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    title: row.title,
    content: row.content,
    tags: safeJson(row.tags_json, []),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * SQLite 数据访问层。所有 SQL 均使用参数绑定；数据库默认位于 data/zhixing.db。
 */
export class Store {
  constructor(dbPath = ':memory:') {
    if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.dbPath = dbPath;
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    this.migrate();
  }

  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        due_at TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'todo',
        course TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_status_due ON tasks(status, due_at);

      CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        start_date TEXT NOT NULL,
        days INTEGER NOT NULL,
        hours_per_day REAL NOT NULL,
        content_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS focus_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER,
        minutes INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'running',
        started_at TEXT NOT NULL,
        ended_at TEXT,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
      );

      CREATE TABLE IF NOT EXISTS preferences (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        context_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        mode TEXT,
        actions_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, id);
    `);
  }

  close() {
    this.db.close();
  }

  // ---------------------------------------------------------------- tasks

  createTask({ title, due_at = null, priority = 'medium', course = null } = {}) {
    const cleanTitle = cleanText(title, 200);
    if (!cleanTitle) throw new Error('任务标题不能为空');
    const cleanCourse = course ? cleanText(course, 40) || null : null;
    const now = nowIso();
    const result = this.db.prepare(`
      INSERT INTO tasks (title, due_at, priority, status, course, created_at, updated_at)
      VALUES (?, ?, ?, 'todo', ?, ?, ?)
    `).run(cleanTitle, due_at || null, normalizePriority(priority), cleanCourse, now, now);
    return this.getTask(Number(result.lastInsertRowid));
  }

  getTask(id) {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return null;
    return mapTask(this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(numericId));
  }

  listTasks({ status = 'open', course = null, query = null, limit = 100 } = {}) {
    const where = [];
    const params = [];
    if (status === 'open') where.push("status IN ('todo', 'doing')");
    else if (status === 'all') { /* no status filter */ }
    else if (TASK_STATUSES.has(status)) { where.push('status = ?'); params.push(status); }
    else where.push("status IN ('todo', 'doing')");

    if (course) { where.push('course = ?'); params.push(String(course)); }
    if (query) {
      where.push('(title LIKE ? OR COALESCE(course, \'\') LIKE ?)');
      const like = `%${String(query).slice(0, 60)}%`;
      params.push(like, like);
    }
    const lim = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const sql = `
      SELECT * FROM tasks
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY
        CASE status WHEN 'todo' THEN 0 WHEN 'doing' THEN 1 ELSE 2 END,
        CASE WHEN due_at IS NULL THEN 1 ELSE 0 END,
        due_at ASC,
        CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
        id ASC
      LIMIT ?
    `;
    return this.db.prepare(sql).all(...params, lim).map(mapTask);
  }

  updateTask(id, patch = {}) {
    const existing = this.getTask(id);
    if (!existing) throw new Error(`任务 #${id} 不存在`);
    const sets = [];
    const params = [];
    const now = nowIso();

    if (patch.title !== undefined) {
      const title = cleanText(patch.title, 200);
      if (!title) throw new Error('任务标题不能为空');
      sets.push('title = ?'); params.push(title);
    }
    if (patch.due_at !== undefined) {
      sets.push('due_at = ?'); params.push(patch.due_at || null);
    }
    if (patch.priority !== undefined) {
      sets.push('priority = ?'); params.push(normalizePriority(patch.priority));
    }
    if (patch.course !== undefined) {
      sets.push('course = ?'); params.push(patch.course ? cleanText(patch.course, 40) || null : null);
    }
    if (patch.status !== undefined) {
      const status = String(patch.status);
      if (!TASK_STATUSES.has(status)) throw new Error('任务状态只能是 todo、doing 或 completed');
      sets.push('status = ?'); params.push(status);
      sets.push('completed_at = ?'); params.push(status === 'completed' ? now : null);
    }
    if (!sets.length) throw new Error('没有可更新的字段');
    sets.push('updated_at = ?'); params.push(now);
    this.db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params, existing.id);
    return this.getTask(existing.id);
  }

  deleteTask(id) {
    const existing = this.getTask(id);
    if (!existing) throw new Error(`任务 #${id} 不存在`);
    this.db.prepare('DELETE FROM tasks WHERE id = ?').run(existing.id);
    return existing;
  }

  // ---------------------------------------------------------------- notes

  createNote({ title = '', content, tags = [] } = {}) {
    const cleanContent = cleanText(content, 5000);
    if (!cleanContent) throw new Error('笔记内容不能为空');
    const firstLine = cleanContent.split('\n')[0].replace(/^#+\s*/, '');
    const autoTitle = firstLine.replace(/[。.!！?？；;]+$/u, '');
    const cleanTitle = cleanText(title, 80).replace(/[。.!！]+$/u, '') || (autoTitle.length > 28 ? `${autoTitle.slice(0, 28)}…` : autoTitle);
    const tagList = normalizeNoteTags(tags);
    const now = nowIso();
    const result = this.db.prepare(`
      INSERT INTO notes (title, content, tags_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(cleanTitle, cleanContent, JSON.stringify(tagList), now, now);
    return this.getNote(Number(result.lastInsertRowid));
  }

  getNote(id) {
    return mapNote(this.db.prepare('SELECT * FROM notes WHERE id = ?').get(Number(id)));
  }

  searchNotes({ query = '', limit = 10 } = {}) {
    const lim = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const term = String(query || '').trim().slice(0, 60);
    if (!term) {
      return this.db.prepare('SELECT * FROM notes ORDER BY updated_at DESC LIMIT ?').all(lim).map(mapNote);
    }
    const like = `%${term}%`;
    return this.db.prepare(`
      SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? OR tags_json LIKE ?
      ORDER BY updated_at DESC LIMIT ?
    `).all(like, like, like, lim).map(mapNote);
  }

  updateNote(id, patch = {}) {
    const existing = this.getNote(id);
    if (!existing) throw new Error(`笔记 #${id} 不存在`);
    const sets = [];
    const params = [];
    if (patch.title !== undefined) {
      const title = cleanText(patch.title, 80).replace(/[。.!！]+$/u, '');
      if (!title) throw new Error('笔记标题不能为空');
      sets.push('title = ?'); params.push(title);
    }
    if (patch.content !== undefined) {
      const content = cleanText(patch.content, 5000);
      if (!content) throw new Error('笔记内容不能为空');
      sets.push('content = ?'); params.push(content);
    }
    if (patch.tags !== undefined) {
      sets.push('tags_json = ?'); params.push(JSON.stringify(normalizeNoteTags(patch.tags)));
    }
    if (!sets.length) throw new Error('没有可更新的字段');
    sets.push('updated_at = ?'); params.push(nowIso());
    this.db.prepare(`UPDATE notes SET ${sets.join(', ')} WHERE id = ?`).run(...params, existing.id);
    return this.getNote(existing.id);
  }

  deleteNote(id) {
    const existing = this.getNote(id);
    if (!existing) throw new Error(`笔记 #${id} 不存在`);
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(existing.id);
    return existing;
  }

  /**
   * Beta：按北京时间自然日汇总过去 N 天（含今天）的学习记录。
   * 纯读操作，不做任何写入；没有记录时返回可解释的零值报告。
   */
  getStudyReport({ days = 7, now = new Date() } = {}) {
    const windowDays = Math.min(Math.max(Math.round(Number(days)) || 7, 1), 90);
    const endDate = now instanceof Date ? now : new Date(now);
    if (Number.isNaN(endDate.getTime())) throw new Error('学习报告的结束时间无效');
    const firstDay = startOfShanghaiDay(new Date(endDate.getTime() - (windowDays - 1) * 24 * 60 * 60 * 1000));
    const since = firstDay.toISOString();
    const until = endDate.toISOString();
    const completedTasks = this.db.prepare(`
      SELECT id, title, priority, completed_at FROM tasks
      WHERE status = 'completed' AND completed_at IS NOT NULL AND completed_at >= ? AND completed_at <= ?
    `).all(since, until);
    const completedFocus = this.db.prepare(`
      SELECT id, minutes, started_at FROM focus_sessions
      WHERE status = 'completed' AND started_at >= ? AND started_at <= ?
    `).all(since, until);
    const interruptedFocus = this.db.prepare(`
      SELECT COUNT(*) AS count FROM focus_sessions
      WHERE status = 'interrupted' AND started_at >= ? AND started_at <= ?
    `).get(since, until);
    const newNotes = this.db.prepare('SELECT id, created_at FROM notes WHERE created_at >= ? AND created_at <= ?').all(since, until);
    const newPlans = this.db.prepare('SELECT id, created_at FROM plans WHERE created_at >= ? AND created_at <= ?').all(since, until);
    const openRow = this.db.prepare("SELECT COUNT(*) AS count FROM tasks WHERE status IN ('todo', 'doing')").get();
    const overdueRow = this.db.prepare(`
      SELECT COUNT(*) AS count FROM tasks
      WHERE status IN ('todo', 'doing') AND due_at IS NOT NULL AND due_at < ?
    `).get(until);
    const focusMinutes = completedFocus.reduce((sum, row) => sum + Number(row.minutes), 0);
    const activeDays = new Set([
      ...completedTasks.map((row) => dateKey(new Date(row.completed_at))),
      ...completedFocus.map((row) => dateKey(new Date(row.started_at))),
      ...newNotes.map((row) => dateKey(new Date(row.created_at))),
      ...newPlans.map((row) => dateKey(new Date(row.created_at))),
    ]).size;
    const report = {
      days: windowDays,
      from: dateKey(firstDay),
      to: dateKey(endDate),
      tasks_completed: completedTasks.length,
      high_priority_completed: completedTasks.filter((row) => row.priority === 'high').length,
      focus_minutes: focusMinutes,
      focus_sessions: completedFocus.length,
      focus_interrupted: Number(interruptedFocus.count),
      notes_created: newNotes.length,
      plans_created: newPlans.length,
      active_days: activeDays,
      open_tasks: Number(openRow.count),
      overdue_tasks: Number(overdueRow.count),
    };
    const activity = completedTasks.length + completedFocus.length + newNotes.length + newPlans.length;
    const summary = activity === 0
      ? `过去 ${windowDays} 天还没有学习记录。${report.open_tasks > 0 ? `目前有 ${report.open_tasks} 项待办` : '从一堆待办开始'}，先完成一项小任务或开一个番茄钟，下一次报告就有数据了。`
      : `过去 ${windowDays} 天：完成 ${report.tasks_completed} 项任务${report.high_priority_completed ? `（高优先级 ${report.high_priority_completed} 项）` : ''}，完成专注 ${report.focus_minutes} 分钟（${report.focus_sessions} 次），新增 ${report.notes_created} 条笔记，生成 ${report.plans_created} 份学习计划。${report.overdue_tasks > 0 ? `目前还有 ${report.open_tasks} 项待办，其中 ${report.overdue_tasks} 项已逾期，建议先处理最紧急的一项。` : report.open_tasks > 0 ? `目前还有 ${report.open_tasks} 项待办，暂无逾期。` : '当前没有待办，可以安排下一个学习目标。'}`;
    return { report, summary };
  }

  // ---------------------------------------------------------------- plans

  savePlan({ title, start_date, days, hours_per_day, plan }) {
    const now = nowIso();
    const result = this.db.prepare(`
      INSERT INTO plans (title, start_date, days, hours_per_day, content_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(cleanText(title, 120) || '学习计划', start_date, days, hours_per_day, JSON.stringify(plan), now);
    return this.getPlan(Number(result.lastInsertRowid));
  }

  getPlan(id) {
    const row = this.db.prepare('SELECT * FROM plans WHERE id = ?').get(Number(id));
    if (!row) return null;
    return {
      id: Number(row.id),
      title: row.title,
      start_date: row.start_date,
      days: Number(row.days),
      hours_per_day: Number(row.hours_per_day),
      content: safeJson(row.content_json, {}),
      created_at: row.created_at,
    };
  }

  // ---------------------------------------------------------------- focus

  startFocus({ task_id = null, minutes = 25 } = {}) {
    const mins = Math.round(Number(minutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 180) throw new Error('专注时长需在 1~180 分钟之间');
    let taskId = null;
    if (task_id !== null && task_id !== undefined && task_id !== '') {
      const task = this.getTask(task_id);
      if (!task) throw new Error(`任务 #${task_id} 不存在`);
      taskId = task.id;
    }
    const now = nowIso();
    const result = this.db.prepare(`
      INSERT INTO focus_sessions (task_id, minutes, status, started_at) VALUES (?, ?, 'running', ?)
    `).run(taskId, mins, now);
    return this.getFocus(Number(result.lastInsertRowid));
  }

  getFocus(id) {
    const row = this.db.prepare('SELECT * FROM focus_sessions WHERE id = ?').get(Number(id));
    if (!row) return null;
    return { ...row, id: Number(row.id), task_id: row.task_id ? Number(row.task_id) : null, minutes: Number(row.minutes) };
  }

  finishFocus(id, completed = true) {
    const existing = this.getFocus(id);
    if (!existing) throw new Error(`专注记录 #${id} 不存在`);
    if (existing.status !== 'running') return existing;
    const now = nowIso();
    this.db.prepare('UPDATE focus_sessions SET status = ?, ended_at = ? WHERE id = ?')
      .run(completed ? 'completed' : 'interrupted', now, existing.id);
    return this.getFocus(existing.id);
  }

  // ---------------------------------------------------------------- preferences

  setPreference(key, value) {
    const cleanKey = cleanText(key, 40);
    if (!cleanKey) throw new Error('偏好项名称不能为空');
    const cleanValue = cleanText(typeof value === 'object' ? JSON.stringify(value) : value, 300);
    this.db.prepare(`
      INSERT INTO preferences (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(cleanKey, cleanValue, nowIso());
    return { key: cleanKey, value: cleanValue };
  }

  getPreference(key, fallback = null) {
    const row = this.db.prepare('SELECT value FROM preferences WHERE key = ?').get(String(key));
    return row ? row.value : fallback;
  }

  getPreferences() {
    const rows = this.db.prepare('SELECT key, value FROM preferences ORDER BY key').all();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  // ---------------------------------------------------------------- conversations

  ensureSession(sessionId) {
    const id = String(sessionId || 'default').slice(0, 80);
    const now = nowIso();
    this.db.prepare(`
      INSERT INTO sessions (id, context_json, created_at, updated_at)
      VALUES (?, '{}', ?, ?) ON CONFLICT(id) DO NOTHING
    `).run(id, now, now);
    return id;
  }

  getSessionContext(sessionId) {
    const id = this.ensureSession(sessionId);
    const row = this.db.prepare('SELECT context_json FROM sessions WHERE id = ?').get(id);
    return safeJson(row?.context_json, {});
  }

  setSessionContext(sessionId, context) {
    const id = this.ensureSession(sessionId);
    this.db.prepare('UPDATE sessions SET context_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(context || {}), nowIso(), id);
  }

  addMessage(sessionId, { role, content, mode = null, actions = [] }) {
    const id = this.ensureSession(sessionId);
    const result = this.db.prepare(`
      INSERT INTO messages (session_id, role, content, mode, actions_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, role, String(content), mode, JSON.stringify(actions || []), nowIso());
    return {
      id: Number(result.lastInsertRowid),
      session_id: id,
      role,
      content: String(content),
      mode,
      actions: actions || [],
      created_at: nowIso(),
    };
  }

  getMessages(sessionId, limit = 30) {
    const id = this.ensureSession(sessionId);
    const lim = Math.min(Math.max(Number(limit) || 30, 1), 200);
    const rows = this.db.prepare(`
      SELECT * FROM (
        SELECT * FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT ?
      ) ORDER BY id ASC
    `).all(id, lim);
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      actions: safeJson(row.actions_json, []),
    }));
  }
}
