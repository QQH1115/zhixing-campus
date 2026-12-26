/**
 * 渲染 second-team-assignment/diagrams_src/*.mmd -> assets/*.png
 * 依赖：主项目 devDependencies 的 playwright-core、本机 Edge，以及 Mermaid（MERMAID_JS 或临时安装的 mermaid 包）。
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
const SCALE = {
  '01-usecase.mmd': 1.12, '02-activity-task-plan.mmd': 1.15, '05-sequence-plan.mmd': 1.12,
  '06-sequence-llm.mmd': 1.12, '07-collaboration-llm.mmd': 1.1, '08-deployment.mmd': 1.05,
  '09-er-diagram.mmd': 1.05, '10-state-task.mmd': 1.1,
};

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TMP, { recursive: true });
fs.copyFileSync(MERMAID_JS, path.join(TMP, 'mermaid.min.js'));
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--disable-gpu', '--no-first-run', '--disable-extensions'] });
try {
  for (const file of fs.readdirSync(SRC).filter((f) => f.endsWith('.mmd')).sort()) {
    const source = fs.readFileSync(path.join(SRC, file), 'utf8');
    const scale = SCALE[file] || 1;
    const html = [
      '<!doctype html><html><head><meta charset="utf-8"><style>',
      'html,body{margin:0;background:#fff}#wrap{display:inline-block;padding:26px 30px;background:#fff}',
      '.mermaid svg{max-width:none!important;height:auto!important}*{font-family:"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif!important}',
      '</style></head><body><div id="wrap"><div id="diagram" class="mermaid"></div></div><script src="./mermaid.min.js"></script><script>',
      `const source = ${JSON.stringify(source)};`,
      "mermaid.initialize({startOnLoad:false,securityLevel:'loose',theme:'base',themeVariables:{fontFamily:'Microsoft YaHei, PingFang SC, sans-serif',fontSize:'18px',primaryColor:'#e3f0eb',primaryTextColor:'#173f3d',primaryBorderColor:'#2b776a',secondaryColor:'#fff3e4',secondaryTextColor:'#173f3d',secondaryBorderColor:'#e36a3d',tertiaryColor:'#fbf7ef',tertiaryTextColor:'#173f3d',tertiaryBorderColor:'#d7a343',lineColor:'#2b776a',textColor:'#223937',mainBkg:'#e3f0eb',nodeBorder:'#2b776a',clusterBkg:'#fbf8f1',clusterBorder:'#d8c9b4',edgeLabelBackground:'#fffdf8',noteBkgColor:'#fbf1d9',noteBorderColor:'#d7a343',noteTextColor:'#223937',actorBkg:'#e3f0eb',actorBorder:'#2b776a',signalColor:'#2b776a',labelBoxBkgColor:'#fff3e4',labelBoxBorderColor:'#e36a3d'},flowchart:{useMaxWidth:false,htmlLabels:true,curve:'basis',nodeSpacing:48,rankSpacing:58,padding:14},sequence:{useMaxWidth:false,mirrorActors:false,actorMargin:40,messageMargin:32,noteMargin:10},er:{useMaxWidth:false,layoutDirection:'TB'},state:{useMaxWidth:false}});",
      `mermaid.render('svg-'+Math.random().toString(36).slice(2),source).then(({svg})=>{const h=document.getElementById('diagram');h.innerHTML=svg;const s=h.querySelector('svg');const vb=s.viewBox.baseVal;s.style.width=(vb.width*${scale})+'px';s.style.height='auto';document.documentElement.dataset.done='1';}).catch(e=>{document.getElementById('diagram').textContent='RENDER_ERROR: '+(e&&e.message||e);document.documentElement.dataset.done='error';});`,
      '</script></body></html>',
    ].join('\n');
    const page = await browser.newPage({ viewport: { width: 2600, height: 1900 }, deviceScaleFactor: 1.5 });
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
    } else {
      await page.waitForTimeout(200);
      const name = file.replace(/^\d+-/, '').replace(/\.mmd$/, '.png');
      const box = await page.locator('#wrap').boundingBox();
      await page.locator('#wrap').screenshot({ path: path.join(OUT, name) });
      console.log(`[OK] ${file} -> assets/${name} (${Math.round(box.width)} x ${Math.round(box.height)})`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
