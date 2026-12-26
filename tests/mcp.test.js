import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createRuntime } from '../src/runtime.js';
import { startMockWeatherServer, makeTempDir } from './helpers.js';

let runtime;
let weatherMock;
let tempDir;

before(async () => {
  tempDir = makeTempDir('test-mcp-');
  weatherMock = await startMockWeatherServer();
  const config = loadConfig({
    dbPath: path.join(tempDir, 'test.db'),
    mcpTransport: 'memory',
    llm: { apiKey: '', forceLocal: true },
    weather: { baseUrl: weatherMock.url, timeoutMs: 3000, defaultCity: '广州' },
  });
  runtime = await createRuntime({ config });
});

after(async () => {
  await runtime?.close();
  await weatherMock?.close();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

const call = (name, args = {}) => runtime.tools.callTool(name, args);

test('MCP tools/list 暴露 13 个工具，覆盖任务、计划、天气、笔记、专注与偏好', async () => {
  assert.equal(runtime.tools.fallback ? 'memory' : 'stdio', 'memory');
  const names = runtime.tools.tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    'add_task', 'delete_task', 'finish_focus', 'generate_study_plan', 'get_preferences', 'get_task', 'get_weather',
    'list_tasks', 'save_note', 'search_notes', 'set_preference', 'start_focus', 'update_task',
  ]);
  assert.ok(runtime.tools.tools.every((t) => t.description && t.inputSchema?.type === 'object'));
});

test('任务 CRUD：添加、查看、改优先级、完成、删除与错误分支', async () => {
  const added = await call('add_task', { title: '提交软件工程实验报告', due_at: '2026-12-22T07:00:00.000Z', priority: 'high', course: '软件工程' });
  assert.equal(added.ok, true);
  assert.equal(added.data.task.title, '提交软件工程实验报告');
  assert.equal(added.data.task.status, 'todo');
  assert.equal(added.data.task.due_label.includes('15:00'), true);
  const id = added.data.task.id;

  const listed = await call('list_tasks', { status: 'open' });
  assert.equal(listed.ok, true);
  assert.equal(listed.data.count, 1);
  assert.equal(listed.data.tasks[0].id, id);

  const updated = await call('update_task', { id, priority: 'low', status: 'completed' });
  assert.equal(updated.ok, true);
  assert.equal(updated.data.task.priority, 'low');
  assert.equal(updated.data.task.status, 'completed');
  assert.ok(updated.data.task.completed_at);

  const completed = await call('list_tasks', { status: 'completed' });
  assert.equal(completed.data.tasks.length, 1);
  assert.equal((await call('list_tasks', { status: 'open' })).data.count, 0);

  const deleted = await call('delete_task', { id });
  assert.equal(deleted.ok, true);
  assert.equal(deleted.data.deleted, true);
  assert.equal((await call('get_task', { id })).ok, false);

  assert.equal((await call('add_task', { title: '' })).ok, false);
  const missing = await call('update_task', { id: 99999, title: '不存在' });
  assert.equal(missing.ok, false);
  assert.match(missing.error, /不存在/);
});

test('笔记保存与关键词搜索', async () => {
  const saved = await call('save_note', { content: '泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。', tags: ['高数', '公式'] });
  assert.equal(saved.ok, true);
  assert.equal(saved.data.note.title, '泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示');
  assert.deepEqual(saved.data.note.tags, ['高数', '公式']);

  const found = await call('search_notes', { query: '泰勒' });
  assert.equal(found.data.count, 1);
  const none = await call('search_notes', { query: '不存在的关键词xyz' });
  assert.equal(none.data.count, 0);
});

test('长期偏好保存与读取', async () => {
  await call('set_preference', { key: 'name', value: '启涵' });
  const got = await call('get_preferences', {});
  assert.equal(got.data.preferences.name, '启涵');
  assert.equal((await call('set_preference', { key: 'bad key!', value: 'x' })).ok, false);
});

test('天气工具调用外部 API 并返回归一化数据与中文天气', async () => {
  const beforeCount = weatherMock.requests.length;
  const result = await call('get_weather', { city: '广州', when: 'tomorrow' });
  assert.equal(result.ok, true);
  const w = result.data.weather;
  assert.equal(w.city, '广州');
  assert.equal(w.when, 'tomorrow');
  assert.equal(w.label, '明天');
  assert.equal(w.tempC, 14);
  assert.equal(w.condition, '霾');
  assert.equal(w.chanceOfRain, 18);
  assert.equal(w.minC, 8);
  assert.equal(w.maxC, 16);
  assert.ok(w.suggestion.length > 0);
  assert.equal(weatherMock.requests.length, beforeCount + 1);
  assert.match(weatherMock.requests.at(-1), /Guangzhou|%E5%B9%BF%E5%B7%9E/);

  await call('set_preference', { key: 'city', value: '深圳' });
  const fallbackResult = await call('get_weather', { when: 'today' });
  assert.equal(fallbackResult.ok, true);
  assert.equal(fallbackResult.data.weather.city, '深圳');
  assert.equal(fallbackResult.data.used_default_city, true);
  assert.equal(fallbackResult.data.weather.tempC, 20);
});

test('学习计划工具把任务、截止时间和优先级排入计划并落库', async () => {
  await call('add_task', { title: '提交实验报告', due_at: '2026-12-22T07:00:00.000Z', priority: 'high' });
  await call('add_task', { title: '完成高数习题', due_at: '2026-12-23T12:00:00.000Z', priority: 'medium' });
  const result = await call('generate_study_plan', { days: 3, hours_per_day: 2, start_date: '2026-12-21', focus: 'auto' });
  assert.equal(result.ok, true);
  const plan = result.data.plan;
  assert.equal(plan.days, 3);
  assert.equal(plan.empty, false);
  assert.equal(plan.day_plans.length, 3);
  assert.ok(plan.total_scheduled_minutes > 0);
  assert.ok(plan.day_plans.some((d) => d.blocks.length > 0));
  assert.ok(plan.id > 0);
  assert.equal(runtime.store.listTasks({ status: 'open' }).length >= 2, true);
});

test('专注计时工具可关联任务并结束', async () => {
  const added = await call('add_task', { title: '整理错题本' });
  const started = await call('start_focus', { task_title: '错题本', minutes: 25 });
  assert.equal(started.ok, true);
  assert.equal(started.data.focus.minutes, 25);
  assert.equal(started.data.focus.task.id, added.data.task.id);
  assert.equal(started.data.focus.status, 'running');
  const ended = await call('finish_focus', { id: started.data.focus.id, completed: true });
  assert.equal(ended.ok, true);
  assert.equal(ended.data.focus.status, 'completed');
  assert.ok(ended.data.focus.ended_at);
});
