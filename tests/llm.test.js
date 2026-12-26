import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { createRuntime } from '../src/runtime.js';
import { startMockLlmServer, completionMessage, makeTempDir } from './helpers.js';

const NOW = new Date('2026-12-21T04:00:00.000Z');

async function makeRuntime(mockUrl) {
  const tempDir = makeTempDir('test-llm-');
  const config = loadConfig({
    dbPath: path.join(tempDir, 'llm.db'),
    mcpTransport: 'memory',
    llm: { apiKey: 'test-key-not-real', baseUrl: mockUrl, model: 'mock-model', timeoutMs: 5000, maxSteps: 4, forceLocal: false },
    weather: { baseUrl: 'http://127.0.0.1:9', timeoutMs: 1000, defaultCity: '广州' },
  });
  const runtime = await createRuntime({ config, now: () => NOW, logger: { warn() {}, error() {}, log() {} } });
  return {
    runtime,
    async cleanup() {
      await runtime.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

test('LLM 模式：工具定义来自 MCP，Function Calling 两轮循环后把结果写入 SQLite', async () => {
  const mock = await startMockLlmServer((body, count) => {
    if (count === 1) {
      return completionMessage({
        role: 'assistant',
        content: null,
        tool_calls: [{
          id: 'call_add_1',
          type: 'function',
          function: {
            name: 'add_task',
            arguments: JSON.stringify({ title: '提交软件工程实验报告', due_at: '2026-12-22T07:00:00.000Z', priority: 'high' }),
          },
        }],
      });
    }
    return completionMessage({ role: 'assistant', content: '已经帮你记下「提交软件工程实验报告」，截止时间是明天下午3点，继续保持节奏。' });
  });
  const { runtime, cleanup } = await makeRuntime(mock.baseUrl);
  try {
    assert.equal(runtime.agent.modeInfo().mode, 'llm');
    const res = await runtime.agent.chat({ sessionId: 'llm-ok', message: '请帮我记一下：明天下午3点前提交软件工程实验报告，优先级高' });
    assert.equal(res.mode, 'llm');
    assert.match(res.reply, /已经帮你记下/);
    assert.equal(res.actions.length, 1);
    assert.equal(res.actions[0].tool, 'add_task');
    assert.equal(res.actions[0].ok, true);
    assert.equal(res.usage.total_tokens, 60);
    assert.equal(res.notice, null);

    const tasks = runtime.store.listTasks({ status: 'open' });
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].title, '提交软件工程实验报告');
    assert.equal(tasks[0].due_at, '2026-12-22T07:00:00.000Z');
    assert.equal(tasks[0].priority, 'high');
    const stored = runtime.agent.getSession('llm-ok');
    assert.equal(stored.messages.length, 2);
    assert.equal(stored.messages[1].mode, 'llm');
    assert.equal(stored.messages[1].actions[0].tool, 'add_task');
    assert.equal(stored.context.last_task_id, tasks[0].id);
    assert.equal(mock.requests.length, 2);

    const first = mock.requests[0];
    assert.equal(first.url, '/v1/chat/completions');
    assert.equal(first.headers.authorization, 'Bearer test-key-not-real');
    assert.equal(first.body.model, 'mock-model');
    assert.equal(first.body.tools.length, 13);
    const toolNames = first.body.tools.map((t) => t.function.name);
    assert.ok(toolNames.includes('generate_study_plan'));
    assert.ok(toolNames.includes('get_weather'));
    assert.equal(first.body.messages[0].role, 'system');
    assert.match(first.body.messages[0].content, /2026年12月21日/);
    assert.match(first.body.messages[0].content, /MCP 工具/);
    assert.equal(first.body.messages.at(-1).role, 'user');

    const second = mock.requests[1];
    assert.ok(second.body.messages.some((m) => m.role === 'assistant' && m.tool_calls?.[0]?.id === 'call_add_1'));
    const toolMessage = second.body.messages.find((m) => m.role === 'tool' && m.tool_call_id === 'call_add_1');
    assert.ok(toolMessage);
    const toolPayload = JSON.parse(toolMessage.content);
    assert.equal(toolPayload.task.title, '提交软件工程实验报告');
    assert.ok(toolPayload.task.id);
  } finally {
    await cleanup();
    await mock.close();
  }
});

test('LLM 接口失败且尚未执行工具时，自动降级到本地引擎并给出提示', async () => {
  const mock = await startMockLlmServer(() => ({ status: 500, body: { error: { message: 'mock upstream is down' } } }));
  const { runtime, cleanup } = await makeRuntime(mock.baseUrl);
  try {
    const res = await runtime.agent.chat({ sessionId: 'llm-fallback', message: '记一下：明天下午3点前提交实验报告' });
    assert.equal(res.mode, 'local-fallback');
    assert.match(res.notice, /本地规划引擎/);
    assert.match(res.reply, /已记下/);
    assert.equal(res.actions.some((a) => a.tool === 'add_task' && a.ok), true);
    assert.equal(runtime.store.listTasks({ status: 'open' }).length, 1);
    assert.ok(mock.requests.length >= 1);
  } finally {
    await cleanup();
    await mock.close();
  }
});

test('LLM 在执行工具后断开，不重复执行副作用，而是保留结果并说明中断', async () => {
  const mock = await startMockLlmServer((body, count) => {
    if (count === 1) {
      return completionMessage({
        role: 'assistant',
        content: null,
        tool_calls: [{
          id: 'call_add_partial',
          type: 'function',
          function: { name: 'add_task', arguments: JSON.stringify({ title: '只应被添加一次的任务' }) },
        }],
      });
    }
    return { status: 500, body: { error: { message: 'connection dropped after tool call' } } };
  });
  const { runtime, cleanup } = await makeRuntime(mock.baseUrl);
  try {
    const res = await runtime.agent.chat({ sessionId: 'llm-partial', message: '记一下：只应被添加一次的任务' });
    assert.equal(res.mode, 'llm-error');
    assert.equal(res.actions.length, 1);
    assert.equal(res.actions[0].tool, 'add_task');
    assert.match(res.reply, /已添加/);
    assert.match(res.reply, /没有自动重试/);
    assert.match(res.notice, /未自动重试/);
    const tasks = runtime.store.listTasks({ status: 'open' });
    assert.equal(tasks.length, 1, '不能因为降级而重复添加任务');
    assert.equal(tasks[0].title, '只应被添加一次的任务');
    assert.equal(res.tasks.length, 1);
  } finally {
    await cleanup();
    await mock.close();
  }
});
