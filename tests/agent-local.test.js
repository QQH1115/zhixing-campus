import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createRuntime } from '../src/runtime.js';
import { startMockWeatherServer, makeTempDir } from './helpers.js';

// 2026-12-21 12:00 北京时间，周一
const NOW = new Date('2026-12-21T04:00:00.000Z');
let runtime;
let weatherMock;
let tempDir;
let sessionCounter = 0;

before(async () => {
  tempDir = makeTempDir('test-agent-');
  weatherMock = await startMockWeatherServer();
  const config = loadConfig({
    dbPath: path.join(tempDir, 'agent.db'),
    mcpTransport: 'memory',
    llm: { apiKey: '', forceLocal: true },
    weather: { baseUrl: weatherMock.url, timeoutMs: 3000, defaultCity: '广州' },
  });
  runtime = await createRuntime({ config, now: () => NOW });
});

after(async () => {
  await runtime?.close();
  await weatherMock?.close();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
});

const newSession = () => `s${++sessionCounter}`;
const chat = (message, sessionId) => runtime.agent.chat({ sessionId, message });
const actionOf = (res, tool) => res.actions.find((a) => a.tool === tool);

test('本地引擎：自然语言添加任务，保留优先级与相对时间', async () => {
  const sid = newSession();
  const res = await chat('帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高', sid);
  assert.equal(res.mode, 'local');
  assert.match(res.reply, /已记下 #\d+「提交软件工程实验报告」/);
  assert.match(res.reply, /12月22日 周二 15:00/);
  const added = actionOf(res, 'add_task');
  assert.equal(added.ok, true);
  const task = added.data.task;
  assert.equal(task.title, '提交软件工程实验报告');
  assert.equal(task.priority, 'high');
  assert.equal(task.due_at, '2026-12-22T07:00:00.000Z');
  assert.equal(res.tasks.length, 1);
  assert.equal(res.stats.open, 1);
  assert.equal(runtime.store.getSessionContext(sid).last_task_id, task.id);
});

test('本地引擎：没有“添加”动词的待办陈述也能识别', async () => {
  const sid = newSession();
  const res = await chat('明天下午3点前提交概率论作业', sid);
  const added = actionOf(res, 'add_task');
  assert.ok(added, `未识别为添加任务：${res.reply}`);
  assert.equal(added.data.task.title, '提交概率论作业');
  assert.equal(added.data.task.due_at, '2026-12-22T07:00:00.000Z');
});

test('本地引擎：查看待办、按代词完成、显式编号操作', async () => {
  const sid = newSession();
  const first = await chat('帮我记一下：后天晚上8点前完成高数第三章习题，优先级中', sid);
  const firstTask = actionOf(first, 'add_task').data.task;
  assert.equal(firstTask.title, '完成高数第三章习题');
  assert.equal(firstTask.due_at, '2026-12-23T12:00:00.000Z');

  const listed = await chat('查看我的待办', sid);
  assert.ok(actionOf(listed, 'list_tasks').ok);
  assert.match(listed.reply, /未完成任务/);
  assert.match(listed.reply, /高数第三章习题/);

  const done = await chat('完成它', sid);
  assert.match(done.reply, /已完成/);
  assert.equal(actionOf(done, 'update_task').data.task.status, 'completed');
  assert.equal(runtime.store.getTask(firstTask.id).status, 'completed');

  const completedList = await chat('我完成了哪些任务？', sid);
  assert.equal(actionOf(completedList, 'list_tasks').args.status, 'completed');
  assert.match(completedList.reply, /高数第三章习题/);

  const again = await chat(`完成任务 #${firstTask.id}`, sid);
  assert.match(again.reply, /已经是完成状态/);
});

test('本地引擎：用上下文“它”修改优先级、截止时间、标题和状态', async () => {
  const sid = newSession();
  const added = await chat('记一下：复习线性代数', sid);
  const task = actionOf(added, 'add_task').data.task;
  assert.equal(task.due_at, null);

  const priority = await chat('把它的优先级改为高', sid);
  assert.match(priority.reply, /优先级设为高优先级/);
  assert.equal(runtime.store.getTask(task.id).priority, 'high');

  const due = await chat('把它的截止时间改到周五下午5点', sid);
  assert.match(due.reply, /截止时间改为 12月25日 周五 17:00/);
  assert.equal(runtime.store.getTask(task.id).due_at, '2026-12-25T09:00:00.000Z');

  const renamed = await chat('把它的标题改为复习线性代数特征值', sid);
  assert.equal(runtime.store.getTask(task.id).title, '复习线性代数特征值');

  const doing = await chat(`把任务 #${task.id} 标记为进行中`, sid);
  assert.equal(runtime.store.getTask(task.id).status, 'doing');
  assert.equal(runtime.store.getTask(task.id).priority, 'high');

  const cleared = await chat('取消它的截止时间', sid);
  assert.equal(runtime.store.getTask(task.id).due_at, null);
  assert.match(cleared.reply, /已清除截止时间/);
});

test('本地引擎：按标题模糊定位任务、删除任务并同步看板', async () => {
  const sid = newSession();
  const added = await chat('提醒我整理英语作文', sid);
  const task = actionOf(added, 'add_task').data.task;
  const moved = await chat('把英语作文改到明天上午9点', sid);
  assert.equal(actionOf(moved, 'update_task').data.task.id, task.id);
  assert.equal(runtime.store.getTask(task.id).due_at, '2026-12-22T01:00:00.000Z');

  const res = await chat(`删除任务 #${task.id}`, sid);
  assert.match(res.reply, /已删除/);
  assert.equal(runtime.store.getTask(task.id), null);
});

test('本地引擎：生成学习计划卡片并持久化计划', async () => {
  const sid = newSession();
  await chat('帮我添加一个任务：本周五下午5点前提交课程设计报告，优先级高', sid);
  await chat('帮我添加一个任务：本周四晚上8点前复习计算机网络第三章，优先级中', sid);
  const res = await chat('帮我制定 3 天复习计划，每天 2 小时', sid);
  const planAction = actionOf(res, 'generate_study_plan');
  assert.equal(planAction.ok, true);
  assert.equal(planAction.args.days, 3);
  assert.equal(planAction.args.hours_per_day, 2);
  assert.ok(res.plan);
  assert.equal(res.plan.days, 3);
  assert.equal(res.plan.empty, false);
  assert.ok(res.plan.day_plans.some((d) => d.blocks.length > 0));
  assert.equal(res.plan.total_scheduled_minutes, planAction.data.plan.total_scheduled_minutes);
  assert.match(res.reply, /完整时间块见下方计划卡/);
  assert.equal(runtime.store.getSessionContext(sid).last_plan_id, res.plan.id);
  assert.equal(runtime.store.getPlan(res.plan.id).days, 3);
});

test('本地引擎：记住默认每日时长和常用城市，并用于后续计划/天气', async () => {
  const sid = newSession();
  const pref = await chat('以后默认每天学习 3 小时', sid);
  assert.equal(actionOf(pref, 'set_preference').data.preference.key, 'daily_hours');
  assert.equal(runtime.store.getPreference('daily_hours'), '3');

  const plan = await chat('帮我制定 2 天复习计划', sid);
  const generated = actionOf(plan, 'generate_study_plan');
  assert.equal(generated.args.hours_per_day, 3);
  assert.equal(plan.plan.hours_per_day, 3);
  assert.ok(plan.actions.some((a) => a.tool === 'get_preferences'));

  const city = await chat('记住我常住深圳', sid);
  assert.equal(actionOf(city, 'set_preference').data.preference.value, '深圳');
  const weather = await chat('明天天气怎么样？', sid);
  const weatherAction = actionOf(weather, 'get_weather');
  assert.equal(weatherAction.ok, true);
  assert.equal(weatherAction.data.weather.city, '深圳');
  assert.equal(weatherAction.data.weather.when, 'tomorrow');
  assert.match(weather.reply, /深圳明天天气：霾，14℃/);
  assert.match(weather.reply, /降水概率 18%/);
});

test('本地引擎：保存与搜索笔记', async () => {
  const sid = newSession();
  const saved = await chat('记笔记：泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。', sid);
  assert.equal(actionOf(saved, 'save_note').ok, true);
  assert.match(saved.reply, /已收进笔记库/);
  const found = await chat('搜索笔记 泰勒', sid);
  assert.equal(actionOf(found, 'search_notes').args.query, '泰勒');
  assert.match(found.reply, /找到 1 条/);
  assert.match(found.reply, /拉格朗日余项/);
  const none = await chat('搜索笔记 量子力学', sid);
  assert.match(none.reply, /没有找到/);
});

test('Beta 本地引擎：修改笔记标题/内容/标签并删除', async () => {
  const sid = newSession();
  const saved = await chat('记笔记：矩阵相似对角化的条件是它有 n 个线性无关的特征向量。', sid);
  const note = actionOf(saved, 'save_note').data.note;

  const renamed = await chat(`把笔记 #${note.id} 的标题改为 线代复习要点`, sid);
  assert.equal(actionOf(renamed, 'update_note').ok, true);
  assert.equal(runtime.store.getNote(note.id).title, '线代复习要点');
  assert.match(renamed.reply, /已更新笔记/);

  const re正文 = await chat(`修改笔记 #${note.id} 内容为 特征值与特征向量是期末考试重点。`, sid);
  assert.equal(actionOf(re正文, 'update_note').ok, true);
  assert.match(runtime.store.getNote(note.id).content, /特征值与特征向量是期末考试重点/);

  const retagged = await chat(`把笔记 #${note.id} 标签改为 线代、期末`, sid);
  assert.equal(actionOf(retagged, 'update_note').ok, true);
  assert.deepEqual(runtime.store.getNote(note.id).tags, ['线代', '期末']);

  const removed = await chat(`删除笔记 #${note.id}`, sid);
  assert.equal(actionOf(removed, 'delete_note').ok, true);
  assert.equal(runtime.store.getNote(note.id), null);
  assert.match(removed.reply, /已删除笔记/);

  const missing = await chat(`删除笔记 #${note.id}`, sid);
  assert.match(missing.reply, /笔记没有删除成功/);
});

test('Beta 本地引擎：一句话生成学习报告并支持天数范围', async () => {
  const sid = newSession();
  const res = await chat('生成我的学习报告', sid);
  const action = actionOf(res, 'get_study_report');
  assert.equal(action.ok, true);
  assert.equal(action.args.days, 7);
  assert.match(res.reply, /学习报告 · 近 7 天/);
  assert.match(res.reply, /完成 \d+ 项任务/);

  const month = await chat('看看最近 30 天的学习情况', sid);
  assert.equal(actionOf(month, 'get_study_report').args.days, 30);
  assert.match(month.reply, /近 30 天/);
});

test('本地引擎：番茄钟解析时长并绑定任务', async () => {
  const sid = newSession();
  await chat('提醒我背单词', sid);
  const res = await chat('开始 25 分钟番茄钟，背单词', sid);
  const focusAction = actionOf(res, 'start_focus');
  assert.equal(focusAction.ok, true);
  assert.equal(focusAction.args.minutes, 25);
  assert.ok(focusAction.args.task_id);
  assert.equal(res.focus.minutes, 25);
  assert.equal(res.focus.task.title, '背单词');
  assert.match(res.reply, /任务是「背单词」/);

  // “番茄钟 + 完成某任务”是常见的口语，不应被误判为“完成任务”的意图
  await chat('提醒我练英语听力', sid);
  const before = runtime.store.listTasks({ status: 'open' }).find((t) => t.title === '练英语听力');
  const second = await chat('开始 15 分钟番茄钟，完成英语听力', sid);
  const secondFocus = actionOf(second, 'start_focus');
  assert.equal(secondFocus.ok, true);
  assert.equal(secondFocus.args.minutes, 15);
  assert.equal(secondFocus.args.task_id, before.id);
  assert.equal(runtime.store.getTask(before.id).status, 'todo', '番茄钟不应把任务误标为已完成');
});

test('本地引擎：问候、帮助与兜底不会调用工具', async () => {
  const sid = newSession();
  const hi = await chat('你好', sid);
  assert.match(hi.reply, /我是知行/);
  assert.equal(hi.actions.length, 0);
  const help = await chat('你能做什么？', sid);
  assert.match(help.reply, /记任务/);
  assert.match(help.reply, /排计划/);
  const unknown = await chat('帮我分析一下黑洞热力学', sid);
  assert.match(unknown.reply, /本地模式/);
  assert.equal(unknown.actions.length, 0);
});

test('对话记忆：消息、工具轨迹、上下文都随会话持久化', async () => {
  const sid = newSession();
  await chat('记一下：读书笔记要整理第三章', sid);
  const session = runtime.agent.getSession(sid);
  assert.equal(session.messages.length, 2);
  assert.equal(session.messages[0].role, 'user');
  assert.equal(session.messages[1].role, 'assistant');
  assert.equal(session.messages[1].actions[0].tool, 'add_task');
  assert.ok(session.context.last_task_id);

  const second = await chat('把它的优先级改为高', sid);
  assert.equal(runtime.store.getTask(session.context.last_task_id).priority, 'high');
  assert.equal(actionOf(second, 'update_task').ok, true);
});
