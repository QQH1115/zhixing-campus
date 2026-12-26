/**
 * 可选的开发验证脚本：用本机 Edge 的无头模式跑一遍真实浏览器流程并生成 README 截图。
 * 需要先启动 npm start，再执行 node scripts/visual-check.js（需要已安装 devDependencies 中的 playwright-core）。
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.VISUAL_BASE_URL || 'http://127.0.0.1:3100';
const OUT = path.join(ROOT, 'docs', 'screenshots');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--disable-gpu', '--no-first-run', '--disable-extensions'],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 980 },
  locale: 'zh-CN',
  timezoneId: 'Asia/Shanghai',
});
const page = await context.newPage();
const errors = [];
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

const transcripts = [];
async function shot(name) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, name) });
}

async function send(text, { screenshot = null, timeout = 30000 } = {}) {
  const before = await page.locator('#messages .message.assistant:not(.typing-message)').count();
  await page.locator('#input').fill(text);
  await page.locator('#sendBtn').click();
  await page.waitForFunction(
    (n) => document.querySelectorAll('#messages .message.assistant:not(.typing-message)').length > n,
    before,
    { timeout },
  );
  await page.waitForFunction(() => !document.querySelector('#sendBtn').disabled, null, { timeout });
  const node = page.locator('#messages .message.assistant:not(.typing-message)').last();
  const reply = (await node.locator('.assistant-text').innerText()).trim();
  transcripts.push({ question: text, reply });
  process.stdout.write(`\n[问] ${text}\n[答] ${reply.slice(0, 320).replace(/\n/g, '\n     ')}${reply.length > 320 ? '…' : ''}\n`);
  if (screenshot) await shot(screenshot);
  return reply;
}

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1100);
  await shot('01-home.png');

  await send('帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高');
  await send('帮我添加一个任务：后天晚上8点前完成高数第三章习题，优先级中');
  await send('提醒我下周一上午10点开组会');
  await send('帮我制定 3 天复习计划，每天 2 小时', { screenshot: '02-study-plan.png' });
  await send('记笔记：泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。');
  await send('搜索笔记 泰勒');
  await send('广州明天会下雨吗？', { screenshot: '03-weather.png' });
  await send('开始 25 分钟番茄钟，写实验报告', { screenshot: '04-focus-timer.png' });

  const summary = await page.evaluate(() => ({
    title: document.title,
    mode: document.querySelector('#modeLabel')?.textContent,
    toolCount: document.querySelector('#toolCount')?.textContent,
    open: document.querySelector('#statOpen')?.textContent,
    done: document.querySelector('#statDone')?.textContent,
    today: document.querySelector('#statToday')?.textContent,
    taskCount: document.querySelectorAll('.task-item').length,
    planCards: document.querySelectorAll('.plan-card').length,
    weatherCards: document.querySelectorAll('.weather-card').length,
    timer: document.querySelector('#timerTime')?.textContent,
    timerRunning: document.querySelector('#timerCard')?.classList.contains('running'),
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    chatOverflow: document.querySelector('#chatScroll').scrollHeight > document.querySelector('#chatScroll').clientHeight,
  }));
  console.log('\n[页面摘要]', JSON.stringify(summary, null, 2));

  // 小屏横向溢出检查（只检查布局，不改数据）
  for (const [w, h] of [[1024, 768], [820, 1000], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
    }));
    console.log(`[响应式 ${w}×${h}]`, JSON.stringify(overflow));
    if (w === 390) await page.screenshot({ path: path.join(OUT, '05-mobile.png'), fullPage: true });
  }

  fs.writeFileSync(path.join(OUT, 'demo-transcript.json'), JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, transcripts }, null, 2));
  console.log('\n[浏览器错误]', errors.length ? errors : '无');
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
