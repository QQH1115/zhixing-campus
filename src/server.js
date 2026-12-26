import { loadConfig } from './config.js';
import { createRuntime } from './runtime.js';
import { createHttpServer } from './app.js';

async function main() {
  const config = loadConfig();
  const runtime = await createRuntime({ config });
  const server = createHttpServer({
    config,
    agent: runtime.agent,
    tools: runtime.tools,
    store: runtime.store,
    now: () => new Date(),
    logger: console,
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, resolve);
  });
  const address = server.address();
  const shownHost = config.host === '0.0.0.0' ? '127.0.0.1' : config.host;
  const info = runtime.agent.modeInfo();
  console.log('┌────────────────────────────────────────────────────┐');
  console.log('│  知行 · 校园学习智能体 已启动                      │');
  console.log('└────────────────────────────────────────────────────┘');
  console.log(`  访问地址：http://${shownHost}:${address.port}`);
  console.log(`  运行模式：${info.label}${info.model ? `（${info.model}）` : ''}`);
  console.log(`  MCP 工具：${info.tools} 个，数据库：${config.dbPath}`);
  console.log('  按 Ctrl+C 优雅退出');

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    console.log(`\n收到 ${signal}，正在关闭服务…`);
    await new Promise((resolve) => server.close(resolve));
    await runtime.close();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('启动失败：', error);
  process.exit(1);
});
