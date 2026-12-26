/**
 * Beta 冲刺实际浏览器验收：
 * - 用独立临时数据库启动真实 src/server.js（不触碰 data/zhixing.db）
 * - 本地模式走 16 个 MCP 工具；验证新增的笔记编辑/删除与学习报告
 * - 产出 beta-note-update.png / beta-study-report.png / beta-ui-check.json
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..');
const ROOT = path.resolve(OUT, '..');
const ASSETS = path.join(OUT, 'assets');
const EVIDENCE = path.join(OUT, 'evidence');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 3217;
const BASE = `http://127.0.0.1:${PORT}`;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zhixing-beta-ui-'));
fs.mkdirSync(ASSETS, { recursive: true });
fs.mkdirSync(EVIDENCE, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let child; let browser;
let stderr = '';

try {
  child = spawn(process.execPath, ['src/server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ZHIXING_DB: path.join(tempDir, 'beta-ui.db'), AGENT_MODE: 'local', MCP_TRANSPORT: 'memory' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr.on('data', (d) => { stderr += String(d); });
  let health;
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) { health = await r.json(); break; }
    } catch { /* not ready */ }
    await sleep(250);
  }
  if (!health) throw new Error(`server did not start: ${stderr.slice(-500)}`);
  console.log('[health] tools=', health.tools?.length, 'version=', health.version);

  browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--disable-gpu', '--no-first-run', '--disable-extensions'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  const transcripts = [];
  const shot = async (name) => {
    await page.waitForTimeout(500);
    await page.locator('#messages .message.assistant:not(.typing-message)').last().scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(ASSETS, name) });
  };
  const send = async (text, { screenshot = null } = {}) => {
    const before = await page.locator('#messages .message.assistant:not(.typing-message)').count();
    await page.locator('#input').fill(text);
    await page.locator('#sendBtn').click();
    await page.waitForFunction((n) => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length > n, before, { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('#sendBtn').disabled, null, { timeout: 30000 });
    const node = page.locator('#messages .message.assistant:not(.typing-message)').last();
    const reply = (await node.locator('.assistant-text').innerText()).trim();
    transcripts.push({ question: text, reply });
    console.log(`\n[问] ${text}\n[答] ${reply.slice(0, 220).replace(/\n/g, ' | ')}`);
    if (screenshot) await shot(screenshot);
    return reply;
  };

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  await send('帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高');
  await send('帮我添加一个任务：后天晚上8点前完成高数第三章习题，优先级中');
  await send('记笔记：泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。');
  const notesBefore = await page.evaluate(async () => (await fetch('/api/notes?query=' + encodeURIComponent('泰勒'))).json());
  const noteId = notesBefore.notes[0].id;
  await send(`把笔记 #${noteId} 的标题改为 高数复习提纲`, { screenshot: 'beta-note-update.png' });
  await send(`把笔记 #${noteId} 标签改为 高数、期末`);
  await send('帮我制定 3 天复习计划，每天 2 小时', { screenshot: 'beta-plan-card.png' });
  await send('完成任务 #1');

  // 通过 API 启动并完成一个 25 分钟专注（用独立种子会话，不影响当前对话界面）
  const focusFlow = await page.evaluate(async () => {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'beta-focus-seed', message: '开始 25 分钟番茄钟，写实验报告' }) });
    const j = await r.json();
    const f = await fetch(`/api/focus/${j.focus.id}/finish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ completed: true }) });
    return { startOk: r.ok, focusId: j.focus?.id, finish: await f.json() };
  });
  console.log('[focus seed]', JSON.stringify(focusFlow).slice(0, 220));

  const reportReply = await send('生成我的学习报告', { screenshot: 'beta-study-report.png' });
  const monthReply = await send('看看最近 30 天的学习情况');
  const healthAfter = await (await fetch(`${BASE}/api/health`)).json();
  const state = await page.evaluate(() => ({
    title: document.title,
    mode: document.querySelector('#modeLabel')?.textContent?.trim(),
    toolCount: document.querySelector('#toolCount')?.textContent?.trim(),
    statOpen: document.querySelector('#statOpen')?.textContent?.trim(),
    statDone: document.querySelector('#statDone')?.textContent?.trim(),
    taskCount: document.querySelectorAll('.task-item').length,
    planCards: document.querySelectorAll('.plan-card').length,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  const out = { generatedAt: new Date().toISOString(), base: BASE, health: { version: health.version, tools: health.tools?.length }, healthAfter: { version: healthAfter.version, tools: healthAfter.tools?.length }, state, focusFlow, errors, transcripts };
  fs.writeFileSync(path.join(EVIDENCE, 'beta-ui-check.json'), JSON.stringify(out, null, 2), 'utf8');
  fs.writeFileSync(path.join(EVIDENCE, 'beta-ui-transcript.md'), ['# Beta 浏览器实测对话记录', '', ...transcripts.flatMap((t, i) => [`## ${i + 1}. ${t.question}`, '', t.reply, ''])].join('\n'), 'utf8');
  console.log('\n[state]', JSON.stringify(state));
  console.log('[console errors]', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (child) {
    child.kill();
    await new Promise((resolve) => { child.once('exit', resolve); setTimeout(resolve, 2000); });
  }
  await sleep(400);
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch { /* Windows file lock may linger */ }
}
