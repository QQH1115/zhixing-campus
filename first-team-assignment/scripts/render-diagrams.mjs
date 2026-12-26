/**
 * 把 diagrams_src/*.mmd 渲染为可放进 Word / 博客的 PNG。
 * 依赖：playwright-core（已在主项目 devDependencies 中）与本机 Edge；mermaid 通过环境变量 MERMAID_JS 指定。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PROJECT = path.resolve(ROOT, '..');
const SRC = path.join(ROOT, 'diagrams_src');
const OUT = path.join(ROOT, 'assets');
const TMP = path.join(ROOT, '.render-tmp');
const MERMAID_JS = process.env.MERMAID_JS || path.resolve(PROJECT, '..', '.diagram-tools', 'node_modules', 'mermaid', 'dist', 'mermaid.min.js');
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
fs.copyFileSync(MERMAID_JS, path.join(TMP, 'mermaid.min.js'));

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--disable-gpu', '--no-first-run', '--disable-extensions'],
});

const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.mmd')).sort();
try {
  for (const file of files) {
    const source = fs.readFileSync(path.join(SRC, file), 'utf8');
    const html = [
      '<!doctype html><html><head><meta charset="utf-8">',
      '<style>',
      'html,body{margin:0;padding:0;background:#ffffff;}',
      '#wrap{display:inline-block;padding:26px 30px;background:#ffffff;}',
      '#diagram{display:inline-block;}',
      '.mermaid svg{max-width:none!important;height:auto!important;}',
      '*{font-family:"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif!important;}',
      '</style></head><body><div id="wrap"><div id="diagram" class="mermaid"></div></div>',
      '<script src="./mermaid.min.js"></script>',
      '<script>',
      `const source = ${JSON.stringify(source)};`,
      'mermaid.initialize({',
      "  startOnLoad: false, securityLevel: 'loose', theme: 'base',",
      "  themeVariables: { fontFamily: 'Microsoft YaHei, PingFang SC, sans-serif', fontSize: '18px', primaryColor: '#e3f0eb', primaryTextColor: '#173f3d', primaryBorderColor: '#2b776a', secondaryColor: '#fff3e4', secondaryTextColor: '#173f3d', secondaryBorderColor: '#e36a3d', tertiaryColor: '#fbf7ef', tertiaryTextColor: '#173f3d', tertiaryBorderColor: '#d7a343', lineColor: '#2b776a', textColor: '#223937', mainBkg: '#e3f0eb', nodeBorder: '#2b776a', clusterBkg: '#fbf8f1', clusterBorder: '#d8c9b4', edgeLabelBackground: '#fffdf8', noteBkgColor: '#fbf1d9', noteBorderColor: '#d7a343', noteTextColor: '#223937' },",
      "  flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis', nodeSpacing: 36, rankSpacing: 45, padding: 14 },",
      "  mindmap: { useMaxWidth: false, padding: 16 },",
      "  class: { useMaxWidth: false, padding: 12 },",
      '});',
      'const holder = document.getElementById("diagram");',
      'mermaid.render("svg-" + Math.random().toString(36).slice(2), source).then(({svg}) => { holder.innerHTML = svg; const s = holder.querySelector("svg"); const vb = s.viewBox.baseVal; const scale = source.includes("classDiagram") ? 1.25 : 1; s.style.width = (vb.width * scale) + "px"; s.style.height = "auto"; document.documentElement.dataset.done = "1"; }).catch((e) => { holder.textContent = "RENDER_ERROR: " + (e && e.message || e); document.documentElement.dataset.done = "error"; });',
      '</script></body></html>',
    ].join('\n');
    const page = await browser.newPage({ viewport: { width: 2400, height: 1800 }, deviceScaleFactor: 1.5 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const htmlPath = path.join(TMP, `${file}.html`);
    fs.writeFileSync(htmlPath, html, 'utf8');
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
    await page.waitForFunction(() => ['1', 'error'].includes(document.documentElement.dataset.done), null, { timeout: 20000 });
    const state = await page.evaluate(() => document.documentElement.dataset.done);
    if (state !== '1') {
      console.error(`[FAIL] ${file}:`, await page.locator('#diagram').innerText(), errors);
      process.exitCode = 1;
      await page.close();
      continue;
    }
    await page.waitForTimeout(200);
    const targetName = file.replace(/^\d+-/, '').replace(/\.mmd$/, '.png');
    const el = page.locator('#wrap');
    const box = await el.boundingBox();
    await el.screenshot({ path: path.join(OUT, targetName) });
    console.log(`[OK] ${file} -> assets/${targetName} (${Math.round(box.width)} x ${Math.round(box.height)})`);
    await page.close();
  }
} finally {
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
