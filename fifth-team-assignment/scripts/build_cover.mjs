/** 生成期末团队总结博客封面（1600×900）。依赖 playwright-core + 本机 Edge。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '..');
const ASSETS = path.join(OUT, 'assets');
const edge = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const toc = (p) => 'file:///' + p.replace(/\\/g, '/');
const logo = toc(path.join(ASSETS, 'logo.png'));
const shot = toc(path.join(ASSETS, 'beta-study-report.png'));
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0;width:1600px;height:900px;overflow:hidden}
.cover{position:relative;width:1600px;height:900px;background:#0f3031;color:#fff8ec;font-family:"Microsoft YaHei",sans-serif;padding:64px 76px;overflow:hidden}
.cover:before{content:"";position:absolute;left:0;top:0;width:14px;height:100%;background:#e36a3d}
.cover:after{content:"";position:absolute;right:-200px;top:-260px;width:700px;height:700px;border:2px solid #23524f;border-radius:50%}
.brand{display:flex;align-items:center;gap:16px;color:#e9ae78;font-size:19px;font-weight:700;letter-spacing:1.5px}
.brand img{width:52px;height:52px;border-radius:14px;background:#fff}
.kicker{margin-top:68px;color:#e9ae78;font-size:24px;font-weight:700;letter-spacing:2px}
h1{font-size:258px;line-height:1.02;margin:10px 0 0 -8px;color:#fff8ec;letter-spacing:4px;text-shadow:5px 5px 0 #1c4a47}
.rule{width:96px;height:9px;background:#e36a3d;border-radius:5px;margin:24px 0 22px}
.sub{font-size:39px;font-weight:700;color:#e9ae78;letter-spacing:.5px}
.desc{margin-top:18px;font-size:21px;color:#bdd3cb;line-height:1.6}
.foot{position:absolute;left:78px;bottom:46px;color:#c9d8d3;font-size:19px;letter-spacing:.5px}
.shot{position:absolute;right:80px;top:148px;width:650px;transform:rotate(2.2deg);border-radius:20px;overflow:hidden;border:1px solid #4e7d75;box-shadow:0 34px 80px rgba(0,0,0,.45);background:#fbf8f1}
.shot img{display:block;width:100%}
.tag{position:absolute;right:716px;top:620px;background:#e36a3d;color:white;font-weight:700;font-size:19px;padding:13px 22px;border-radius:12px;transform:rotate(-3deg);box-shadow:0 10px 24px rgba(0,0,0,.25)}
.mini{position:absolute;left:78px;bottom:118px;display:flex;gap:12px}
.chip{border:1px solid #3c6b66;background:#1b4945;color:#cfe2da;padding:10px 15px;border-radius:12px;font-size:16px}
.chip b{color:#f1b27c;margin-right:4px}
</style></head><body><div class="cover">
 <div class="brand"><img src="${logo}" alt=""><span>知行 · CAMPUS AGENT｜2026 秋</span></div>
 <div class="kicker">软工实践团队总结 · 知行队（一人小组）</div>
 <h1>落地</h1>
 <div class="rule"></div>
 <div class="sub">让一句话，变成一张能执行的时间表</div>
 <div class="desc">从需求、原型、UML、ER，到一个真正会调用工具的校园智能体。<br/>不是“看起来完成”，而是能运行、能测试、能被验证。</div>
 <div class="mini"><div class="chip"><b>16</b>个 MCP 工具</div><div class="chip"><b>40/40</b>测试通过</div><div class="chip"><b>7</b>张 SQLite 表</div></div>
 <div class="shot"><img src="${shot}" alt=""></div>
 <div class="foot">知行队（一人小组）｜邱启涵 · 3124005284｜2026 年 12 月</div>
</div></body></html>`;
const tmp = path.join(OUT, 'assets', '_cover.html');
fs.writeFileSync(tmp, html, 'utf8');
const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--disable-gpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(toc(tmp), { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ASSETS, 'cover.png') });
  console.log('saved cover.png');
} finally {
  await browser.close();
  fs.rmSync(tmp, { force: true });
}
