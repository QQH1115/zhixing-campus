/**
 * 用本机 Edge 无头模式验收静态原型并生成博客/文档截图。
 * 运行：node second-team-assignment/scripts/capture-prototype.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');          // second-team-assignment
const PROJECT = path.resolve(ROOT, '..');       // zhixing-campus-agent (static root)
const ASSETS = path.join(ROOT, 'assets');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(PROJECT, '.' + pathname);
    if (!file.startsWith(PROJECT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not Found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  } catch {
    res.writeHead(500); res.end('Error');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/second-team-assignment/prototype/`;
fs.mkdirSync(ASSETS, { recursive: true });

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--disable-gpu', '--no-first-run', '--disable-extensions'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' });
await context.addInitScript(() => { try { localStorage.clear(); } catch { /* ignore */ } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText || ''}`));

async function shot(name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ASSETS, name) });
  console.log('[shot]', name);
}

try {
  // 1. 原型首页
  await page.goto(base + 'index.html', { waitUntil: 'networkidle' });
  await shot('prototype-home.png');

  // 2. 用户端：模拟添加任务
  await page.goto(base + 'user/index.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#input');
  await page.waitForTimeout(700);
  await page.locator('#input').fill('帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length >= 1, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const addReply = await page.locator('#messages .message.assistant:not(.typing-message)').last().locator('.assistant-text').innerText();
  console.log('[user add reply]', addReply.replace(/\n/g, ' / ').slice(0, 150));
  await shot('prototype-user-workbench.png');

  // 3. 用户端：生成学习计划卡
  await page.locator('#input').fill('帮我制定 3 天复习计划，每天 2 小时');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length >= 2, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  const planReply = await page.locator('#messages .message.assistant:not(.typing-message)').last().locator('.assistant-text').innerText();
  console.log('[user plan reply]', planReply.replace(/\n/g, ' / ').slice(0, 180));
  const planCards = await page.locator('.plan-card').count();
  console.log('[user plan cards]', planCards);
  await shot('prototype-user-plan.png');

  // 4. 用户端小检查：天气、搜索笔记、番茄钟
  await page.locator('#input').fill('广州明天会下雨吗？');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length >= 3, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  const weatherCards = await page.locator('.weather-card').count();
  await page.locator('#input').fill('搜索最近笔记');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length >= 4, null, { timeout: 15000 });
  await page.waitForTimeout(300);
  await page.locator('#input').fill('开始 25 分钟番茄钟，写实验报告');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length >= 5, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  const timerRunning = await page.locator('#timerCard').evaluate((el) => el.classList.contains('running'));
  console.log('[user checks]', JSON.stringify({ planCards, weatherCards, timerRunning, taskItems: await page.locator('.task-item').count() }));

  // 5. 管理端概览
  await page.goto(base + 'admin/index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await shot('prototype-admin-overview.png');
  await page.locator('.admin-nav-item[data-view="tools"]').click();
  await page.waitForTimeout(350);
  await shot('prototype-admin-tools.png');
  await page.locator('.admin-nav-item[data-view="model"]').click();
  await page.waitForTimeout(350);
  await shot('prototype-admin-model.png');
  await page.locator('.admin-nav-item[data-view="logs"]').click();
  await page.waitForTimeout(350);
  await shot('prototype-admin-logs.png');

  // 5.1 管理端交互小检查：工具开关、备份新增、日志筛选、模型切换、设置保存
  await page.locator('.admin-nav-item[data-view="tools"]').click();
  await page.locator('#toolTable tbody tr').first().locator('.switch').click();
  const enabledAfterToggle = await page.locator('#enabledToolCount').innerText();
  await page.locator('#toolTable tbody tr').first().locator('.switch').click();
  const enabledAfterRestore = await page.locator('#enabledToolCount').innerText();
  await page.locator('.admin-nav-item[data-view="backup"]').click();
  const backupBefore = await page.locator('#backupTable tbody tr').count();
  await page.locator('#createBackup').click();
  const backupAfter = await page.locator('#backupTable tbody tr').count();
  await page.locator('.admin-nav-item[data-view="logs"]').click();
  await page.locator('#logMode').selectOption('LOCAL');
  const localLogs = await page.locator('#logTable tbody tr:visible').count();
  await page.locator('.admin-nav-item[data-view="model"]').click();
  await page.locator('.mode-card[data-mode="local"]').click();
  const localStatus = await page.locator('#cloudStatus').innerText();
  await page.locator('.mode-card[data-mode="cloud"]').click();
  await page.locator('.admin-nav-item[data-view="settings"]').click();
  await page.locator('#userName').fill('小知');
  await page.locator('#saveSettings').click();
  const settingsHint = await page.locator('#settingsHint').innerText();
  console.log('[admin interactions]', JSON.stringify({ enabledAfterToggle, enabledAfterRestore, backupBefore, backupAfter, localLogs, localStatus, settingsHint: settingsHint.slice(0, 30) }));

  // 6. 响应式溢出检查
  const overflows = [];
  for (const [label, url] of [['landing', base + 'index.html'], ['user', base + 'user/index.html'], ['admin', base + 'admin/index.html']]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(350);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    overflows.push({ label, ...m, ok: m.sw <= m.cw + 1 });
  }
  console.log('[responsive]', JSON.stringify(overflows));
  console.log('[browser errors]', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
} catch (error) {
  console.error('[capture failed]', error.message);
  console.error('[browser errors]', errors.length ? errors : 'none');
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
