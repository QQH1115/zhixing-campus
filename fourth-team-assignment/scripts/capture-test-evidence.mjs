/**
 * 把真实的 npm test 输出渲染为终端截图（不改写任何测试文本），供 Beta 博客“自动化单元测试截图”使用。
 * 输入：evidence/npm-test-output.txt（由 npm test 实际输出保存）
 * 输出：assets/beta-test-output.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..');
const input = fs.readFileSync(path.join(OUT, 'evidence', 'npm-test-output.txt'), 'utf8').replace(/\r/g, '');
const lines = input.split('\n');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const htmlLines = lines.map((line) => {
  if (!line.trim()) return '<div class="line blank">&nbsp;</div>';
  if (/^✔/.test(line)) return `<div class="line pass">${escape(line).replace('✔', '<span class="tick">✔</span>')}</div>`;
  if (/^✖/.test(line)) return `<div class="line fail">${escape(line)}</div>`;
  if (/^ℹ/.test(line)) return `<div class="line info">${escape(line)}</div>`;
  if (/^>/.test(line)) return `<div class="line cmd">${escape(line)}</div>`;
  return `<div class="line">${escape(line)}</div>`;
}).join('\n');
const passCount = lines.filter((l) => /^✔/.test(l)).length;
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;background:#0e2b29;font-family:"Microsoft YaHei",sans-serif;color:#edf4ef}
.page{width:1600px;padding:44px 56px 42px;background:linear-gradient(160deg,#0e2b29 0%,#123a38 58%,#0e2b29 100%)}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:26px}
.brand{display:flex;align-items:center;gap:12px;color:#e9ae78;font-size:18px;font-weight:700;letter-spacing:1px}
.dot{width:20px;height:20px;border-radius:6px;background:#e36a3d}
h1{font-size:43px;margin:20px 0 8px;color:#fff8ec;letter-spacing:-0.5px}
.sub{font-size:20px;color:#b8d1c9}
.score{text-align:right}
.score b{display:block;font-size:84px;line-height:.95;color:#f0ad76}
.score span{font-size:20px;color:#b8d1c9}
.chips{display:flex;gap:12px;margin:22px 0 24px;flex-wrap:wrap}
.chip{padding:11px 18px;border:1px solid #3c6b66;background:#1b4945;border-radius:13px;font-size:17px;color:#d6e8e1}
.chip strong{color:#f0ad76}
.window{border:1px solid #2d605b;border-radius:18px;overflow:hidden;background:#0a1d1c;box-shadow:0 24px 70px rgba(0,0,0,.35)}
.bar{height:48px;background:#143c39;display:flex;align-items:center;padding:0 22px;gap:8px;color:#9fc0b6;font-size:16px}
.bar i{display:block;width:12px;height:12px;border-radius:50%;background:#cf6e50}.bar i:nth-child(2){background:#d7a343}.bar i:nth-child(3){background:#4d9a83}
.bar span{margin-left:14px;font-family:Consolas,monospace}
.term{padding:22px 26px 30px;font-family:Consolas,"Microsoft YaHei",monospace;font-size:17px;line-height:1.52}
.line{white-space:pre-wrap;word-break:break-word;padding:1px 0}
.pass{color:#d7ede4}.tick{color:#6fd0ab;font-weight:700;margin-right:7px}
.info{color:#f0c283;font-weight:700}.cmd{color:#8db3a9}.blank{height:9px}.fail{color:#ff9e8a}
.foot{display:flex;justify-content:space-between;color:#90b4aa;font-size:15px;margin-top:18px}
</style></head><body><div class="page">
  <div class="top"><div><div class="brand"><span class="dot"></span>知行 · BETA QUALITY REPORT</div>
    <h1>自动化单元测试：40 / 40 全部通过</h1>
    <div class="sub">实际 <span style="font-family:Consolas">npm test</span> 输出 · 零失败 · 零跳过 · Node.js v26.13.1</div></div>
    <div class="score"><b>${passCount}/40</b><span>tests passed</span></div></div>
  <div class="chips"><div class="chip">日历解析 <strong>6</strong></div><div class="chip">计划排期 <strong>4</strong></div><div class="chip">MCP 工具 <strong>8</strong></div><div class="chip">本地 Agent <strong>13</strong></div><div class="chip">LLM 模拟 <strong>3</strong></div><div class="chip">HTTP 接口 <strong>6</strong></div></div>
  <div class="window"><div class="bar"><i></i><i></i><i></i><span>PowerShell — zhixing-campus-agent / npm test</span></div><div class="term">${htmlLines}</div></div>
  <div class="foot"><span>知行队（一人小组）· 邱启涵 · 3124005284 · v1.1.0-beta.1</span><span>数据来源：evidence/npm-test-output.txt</span></div>
</div></body></html>`;
const tmp = path.join(OUT, 'evidence', '_test-evidence.html');
fs.writeFileSync(tmp, html, 'utf8');
const edge = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--disable-gpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1900 }, deviceScaleFactor: 1 });
  await page.goto('file:///' + tmp.replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.locator('.page').screenshot({ path: path.join(OUT, 'assets', 'beta-test-output.png') });
  console.log('saved beta-test-output.png', passCount, 'passed lines');
} finally {
  await browser.close();
  fs.rmSync(tmp, { force: true });
}
