import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createRuntime } from '../src/runtime.js';
import { createHttpServer } from '../src/app.js';
import { startMockWeatherServer, makeTempDir } from './helpers.js';

const NOW = new Date('2026-12-21T04:00:00.000Z');
let runtime;
let server;
let base;
let tempDir;
let weatherMock;

before(async () => {
  tempDir = makeTempDir('test-http-');
  weatherMock = await startMockWeatherServer();
  const config = loadConfig({
    dbPath: path.join(tempDir, 'http.db'),
    mcpTransport: 'memory',
    llm: { apiKey: '', forceLocal: true },
    weather: { baseUrl: weatherMock.url, timeoutMs: 3000, defaultCity: '广州' },
  });
  runtime = await createRuntime({ config, now: () => NOW, logger: { error() {}, warn() {}, log() {} } });
  server = createHttpServer({
    config,
    agent: runtime.agent,
    tools: runtime.tools,
    store: runtime.store,
    now: () => NOW,
    logger: { error() {}, warn() {}, log() {} },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await runtime.close();
  await weatherMock.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const json = async (pathname, options = {}) => {
  const response = await fetch(base + pathname, options);
  const data = await response.json();
  return { response, data };
};

test('健康检查、首页与静态资源可访问，并带基础安全响应头', async () => {
  const { response, data } = await json('/api/health');
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.modeInfo.mode, 'local');
  assert.equal(data.modeInfo.tools, 16);
  assert.equal(data.tools.length, 16);
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');

  const html = await fetch(base + '/');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-type'), /text\/html/);
  const text = await html.text();
  assert.match(text, /知行 · 校园学习智能体/);
  assert.match(text, /welcomeSuggestions/);
  const css = await fetch(base + '/styles.css');
  assert.equal(css.status, 200);
  assert.match(await css.text(), /--accent: #e36a3d/);
  assert.equal((await fetch(base + '/favicon.svg')).status, 200);
});

test('静态文件与 API 对不存在、非法方法和路径穿越给出正确状态码', async () => {
  assert.equal((await fetch(base + '/no-such-file.js')).status, 404);
  assert.equal((await fetch(base + '/api/no-such-api')).status, 404);
  const postRoot = await fetch(base + '/', { method: 'POST' });
  assert.equal(postRoot.status, 405);
  const traversal = await fetch(base + '/..%2f..%2fpackage.json');
  assert.equal([403, 404].includes(traversal.status), true);
  const body = await traversal.text();
  assert.equal(body.includes('"@modelcontextprotocol/sdk"'), false);
});

test('POST /api/chat 完成一次对话并持久化消息与工具轨迹', async () => {
  const { response, data } = await json('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: 'http-session-1', message: '帮我记一下：明天下午3点前提交实验报告，优先级高' }),
  });
  assert.equal(response.status, 200);
  assert.equal(data.sessionId, 'http-session-1');
  assert.equal(data.mode, 'local');
  assert.match(data.reply, /已记下/);
  assert.equal(data.actions[0].tool, 'add_task');
  assert.equal(data.tasks.length, 1);
  assert.equal(data.stats.open, 1);
  assert.equal(data.modeInfo.tools, 16);

  const session = await json('/api/session/http-session-1');
  assert.equal(session.response.status, 200);
  assert.equal(session.data.messages.length, 2);
  assert.equal(session.data.messages[0].role, 'user');
  assert.equal(session.data.messages[1].actions[0].tool, 'add_task');
  assert.ok(session.data.context.last_task_id);
});

test('POST /api/chat 对空消息、超长消息、坏 JSON 返回 400', async () => {
  const empty = await json('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'bad', message: '   ' }) });
  assert.equal(empty.response.status, 400);
  assert.match(empty.data.error, /不能为空/);
  const tooLong = await json('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'bad', message: '啊'.repeat(2001) }) });
  assert.equal(tooLong.response.status, 400);
  assert.match(tooLong.data.error, /2000/);
  const bad = await fetch(base + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
  assert.equal(bad.status, 400);
  assert.match((await bad.json()).error, /JSON/);
  const huge = await fetch(base + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'bad', message: 'x'.repeat(70000) }) });
  assert.equal(huge.status, 413);
  assert.match((await huge.json()).error, /过大/);
});

test('任务看板 REST：手动新增、修改、筛选与删除', async () => {
  const created = await json('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '手动添加的任务', due_at: '2026-12-24T10:00:00.000Z', priority: 'high', course: '操作系统' }),
  });
  assert.equal(created.response.status, 201);
  const id = created.data.task.id;
  assert.equal(created.data.task.title, '手动添加的任务');
  assert.equal(created.data.task.course, '操作系统');
  assert.equal(created.data.stats.open, 2);

  const patched = await json(`/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'completed', title: '手动任务已改名' }),
  });
  assert.equal(patched.response.status, 200);
  assert.equal(patched.data.task.status, 'completed');
  assert.equal(patched.data.task.title, '手动任务已改名');
  assert.equal(patched.data.task.priority, 'high', '未传入的字段保持不变');

  const completed = await json('/api/tasks?status=completed');
  assert.ok(completed.data.tasks.some((t) => t.id === id));
  assert.equal((await json('/api/tasks?status=open')).data.tasks.some((t) => t.id === id), false);

  const removed = await json(`/api/tasks/${id}`, { method: 'DELETE' });
  assert.equal(removed.response.status, 200);
  assert.equal(removed.data.deleted, true);
  assert.equal(removed.data.stats.completed, 0);
  assert.equal((await json(`/api/tasks/${id}`, { method: 'DELETE' })).response.status, 404);
});

test('偏好读取与专注结束接口', async () => {
  const prefs = await json('/api/preferences');
  assert.equal(prefs.response.status, 200);
  assert.deepEqual(prefs.data.preferences, {});

  const started = await runtime.tools.callTool('start_focus', { minutes: 25 });
  assert.equal(started.ok, true);
  const focusId = started.data.focus.id;
  const ended = await json(`/api/focus/${focusId}/finish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ completed: true }),
  });
  assert.equal(ended.response.status, 200);
  assert.equal(ended.data.focus.status, 'completed');
});
