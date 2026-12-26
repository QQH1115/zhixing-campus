import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decorateTask } from './agent.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.resolve(HERE, '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

async function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let finished = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (finished) return;
      size += chunk.length;
      if (size > limit) {
        finished = true;
        reject(Object.assign(new Error('请求体过大'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (finished) return;
      finished = true;
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求体不是合法的 JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', (error) => {
      if (finished) return;
      finished = true;
      reject(error);
    });
  });
}

function normalizeTaskInput(body) {
  const input = {};
  if (body.title !== undefined) input.title = String(body.title).trim().slice(0, 200);
  if (body.priority !== undefined) input.priority = body.priority;
  if (body.course !== undefined) input.course = body.course ? String(body.course).trim().slice(0, 40) : null;
  if (body.due_at !== undefined) {
    if (body.due_at === null || body.due_at === '') input.due_at = null;
    else {
      const due = new Date(body.due_at);
      if (Number.isNaN(due.getTime())) throw Object.assign(new Error('截止时间格式不正确'), { statusCode: 400 });
      input.due_at = due.toISOString();
    }
  }
  if (body.status !== undefined) input.status = body.status;
  return input;
}

/**
 * 创建 HTTP 服务（不自动监听端口）。REST API 与静态前端都在这里。
 */
export function createHttpServer({ config, agent, tools, store, now = () => new Date(), logger = console, publicDir = DEFAULT_PUBLIC_DIR }) {
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'");

    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return sendText(res, 400, 'Bad Request');
    }
    const pathname = url.pathname;
    const method = req.method || 'GET';

    try {
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          name: '知行 · 校园学习智能体',
          version: '1.1.0-beta.1',
          modeInfo: agent.modeInfo(),
          serverTime: now().toISOString(),
          tools: tools.tools.map((t) => ({ name: t.name, title: t.title || t.annotations?.title || t.name })),
        });
      }

      if (pathname === '/api/chat' && method === 'POST') {
        const body = await readJson(req);
        const result = await agent.chat({ sessionId: body.sessionId, message: body.message });
        return sendJson(res, 200, result);
      }

      const sessionMatch = /^\/api\/session\/([A-Za-z0-9_-]{1,80})$/.exec(pathname);
      if (sessionMatch && method === 'GET') {
        return sendJson(res, 200, agent.getSession(sessionMatch[1]));
      }

      if (pathname === '/api/tasks' && method === 'GET') {
        const status = url.searchParams.get('status') || 'open';
        const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 100, 1), 500);
        const tasks = store.listTasks({ status, limit }).map((t) => decorateTask(t, now()));
        return sendJson(res, 200, { tasks, stats: agent.stats() });
      }

      if (pathname === '/api/tasks' && method === 'POST') {
        const body = await readJson(req);
        const input = normalizeTaskInput(body);
        if (!input.title) throw Object.assign(new Error('任务标题不能为空'), { statusCode: 400 });
        if (input.due_at && !input.due_at) throw Object.assign(new Error('截止时间不合法'), { statusCode: 400 });
        const result = await tools.callTool('add_task', input);
        if (!result.ok) throw Object.assign(new Error(result.error || '添加任务失败'), { statusCode: 400 });
        return sendJson(res, 201, { task: decorateTask(result.data.task, now()), tasks: agent.snapshotTasks(), stats: agent.stats() });
      }

      const taskMatch = /^\/api\/tasks\/(\d{1,9})$/.exec(pathname);
      if (taskMatch && method === 'PATCH') {
        const id = Number(taskMatch[1]);
        const patch = normalizeTaskInput(await readJson(req));
        if (patch.title === '') throw Object.assign(new Error('任务标题不能为空'), { statusCode: 400 });
        const result = await tools.callTool('update_task', { id, ...patch });
        if (!result.ok) throw Object.assign(new Error(result.error || '更新任务失败'), { statusCode: 400 });
        return sendJson(res, 200, { task: decorateTask(result.data.task, now()), tasks: agent.snapshotTasks(), stats: agent.stats() });
      }

      if (taskMatch && method === 'DELETE') {
        const id = Number(taskMatch[1]);
        const result = await tools.callTool('delete_task', { id });
        if (!result.ok) throw Object.assign(new Error(result.error || '删除任务失败'), { statusCode: 404 });
        return sendJson(res, 200, { deleted: true, task: result.data.task, tasks: agent.snapshotTasks(), stats: agent.stats() });
      }

      const focusMatch = /^\/api\/focus\/(\d{1,9})\/finish$/.exec(pathname);
      if (focusMatch && method === 'POST') {
        const body = await readJson(req);
        const result = await tools.callTool('finish_focus', { id: Number(focusMatch[1]), completed: body.completed !== false });
        if (!result.ok) throw Object.assign(new Error(result.error || '结束专注失败'), { statusCode: 400 });
        return sendJson(res, 200, { focus: result.data.focus });
      }

      if (pathname === '/api/notes' && method === 'GET') {
        const query = url.searchParams.get('query') || '';
        const result = await tools.callTool('search_notes', { query, limit: 20 });
        if (!result.ok) throw Object.assign(new Error(result.error || '读取笔记失败'), { statusCode: 500 });
        return sendJson(res, 200, result.data);
      }

      if (pathname === '/api/preferences' && method === 'GET') {
        return sendJson(res, 200, { preferences: store.getPreferences() });
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: '接口不存在' });
      }

      if (method !== 'GET' && method !== 'HEAD') {
        return sendText(res, 405, 'Method Not Allowed');
      }

      // 静态资源
      let decoded;
      try {
        decoded = decodeURIComponent(pathname);
      } catch {
        return sendText(res, 400, 'Bad Request');
      }
      const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
      const fullPath = path.resolve(publicDir, relative);
      if (fullPath !== publicDir && !fullPath.startsWith(publicDir + path.sep)) {
        return sendText(res, 403, 'Forbidden');
      }
      let stat;
      try {
        stat = await fsp.stat(fullPath);
      } catch {
        return sendText(res, 404, 'Not Found');
      }
      if (!stat.isFile()) return sendText(res, 404, 'Not Found');
      const ext = path.extname(fullPath).toLowerCase();
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      };
      res.writeHead(200, headers);
      if (method === 'HEAD') return res.end();
      const stream = fs.createReadStream(fullPath);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return undefined;
    } catch (error) {
      const status = error.statusCode && Number.isInteger(error.statusCode) ? error.statusCode : 500;
      if (status >= 500) logger.error?.('[http] 未处理异常：', error);
      if (res.headersSent) return res.destroy();
      return sendJson(res, status, { error: error.message || '服务器内部错误' });
    }
  });
  return server;
}

export { readJson, normalizeTaskInput };
