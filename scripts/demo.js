/**
 * 无需 API Key 的命令行演示：使用独立的临时数据库，走完整「自然语言 → MCP → SQLite/API」链路。
 * 运行：npm run demo
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createRuntime } from '../src/runtime.js';

const dataDir = path.join(PROJECT_ROOT, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const demoDir = fs.mkdtempSync(path.join(dataDir, 'demo-'));
const config = loadConfig({
  dbPath: path.join(demoDir, 'demo.db'),
  llm: { apiKey: '', forceLocal: true },
});
const runtime = await createRuntime({ config, logger: { warn() {}, error() {}, log() {} } });

const conversation = [
  '帮我添加一个任务：明天下午3点前提交软件工程实验报告，优先级高',
  '提醒我后天晚上8点前完成高数第三章习题',
  '帮我制定 3 天复习计划，每天 2 小时',
  '记笔记：泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。',
  '搜索笔记 泰勒',
  '广州明天会下雨吗？',
  '开始 25 分钟番茄钟，复习高数',
  '把实验报告标记为已完成',
  '查看我的待办',
];

console.log('知行 · 校园学习智能体 —— 命令行演示');
console.log(`运行模式：${runtime.agent.modeInfo().label}；MCP 传输：${runtime.tools.fallback ? 'InMemory（受限环境自动回退）' : 'stdio（独立子进程）'}`);
console.log('='.repeat(72));

try {
  let index = 0;
  for (const message of conversation) {
    index += 1;
    const result = await runtime.agent.chat({ sessionId: 'demo', message });
    console.log(`\n[第 ${index} 轮 · 用户] ${message}`);
    console.log(`[知行] ${result.reply.replace(/\n/g, '\n       ')}`);
    const toolNames = result.actions.map((a) => `${a.label}${a.ok ? ' ✓' : ' ✗'}`).join(' → ');
    if (toolNames) console.log(`[工具] ${toolNames}`);
    if (result.plan && !result.plan.empty) {
      console.log('[计划详情]');
      for (const day of result.plan.day_plans) {
        console.log(`  ${day.label}`);
        if (!day.blocks.length) console.log('    （留白）');
        for (const block of day.blocks) console.log(`    ${block.start}–${block.end}  ${block.title}（${block.minutes} 分钟）`);
      }
    }
    if (result.focus) console.log(`[专注计时] #${result.focus.id} ${result.focus.minutes} 分钟，任务：${result.focus.task?.title || '未绑定'}`);
  }
  console.log('\n' + '='.repeat(72));
  console.log('演示结束：', JSON.stringify(runtime.agent.stats()));
} finally {
  await runtime.close();
  fs.rmSync(demoDir, { recursive: true, force: true });
}
