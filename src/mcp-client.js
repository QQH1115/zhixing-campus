import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * MCP 客户端：以子进程 + stdio 启动 MCP Server，通过标准 tools/list、tools/call 调用工具。
 * Web 进程本身不直接执行工具逻辑，保证“LLM / 规则引擎 → MCP Client → MCP Server → SQLite/API”链路真实存在。
 */
export class McpToolClient {
  constructor(config, { serverPath = path.join(HERE, 'mcp-server.js') } = {}) {
    this.config = config;
    this.serverPath = serverPath;
    this.client = null;
    this.transport = null;
    this.tools = [];
    this.lastStderr = '';
  }

  async connect() {
    if (this.client) return this.tools;
    const env = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (typeof value === 'string') env[key] = value;
    }
    env.ZHIXING_DB = this.config.dbPath;
    env.WEATHER_API_BASE = this.config.weather.baseUrl;
    env.WEATHER_TIMEOUT_MS = String(this.config.weather.timeoutMs);
    env.DEFAULT_CITY = this.config.weather.defaultCity;

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [this.serverPath],
      env,
      stderr: 'pipe',
      cwd: path.resolve(HERE, '..'),
    });
    transport.stderr?.on('data', (chunk) => {
      this.lastStderr = `${this.lastStderr}${chunk.toString()}`.slice(-4000);
    });
    const client = new Client({ name: 'zhixing-web-agent', version: '1.1.0-beta.1' });
    let connectedClient = client;
    let connectedTransport = transport;
    let fallback = null;

    try {
      if (this.config.mcpTransport === 'memory') {
        const error = new Error('MCP_TRANSPORT=memory');
        error.code = 'EPERM';
        throw error;
      }
      await client.connect(transport);
    } catch (error) {
      if (error.code !== 'EPERM' || this.config.mcpTransport !== 'stdio' && this.config.mcpTransport !== 'memory') throw error;
      // 某些沙箱/受限 Windows 环境不允许子进程管道；自动回退到官方 SDK 的 InMemoryTransport，
      // 仍然完整走 MCP 的 initialize / tools/list / tools/call 协议，而不是绕过工具层。
      const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
      const { createZhixingMcpServer } = await import('./mcp-server.js');
      const { Store } = await import('./db.js');
      const memoryStore = new Store(this.config.dbPath);
      const memoryServer = createZhixingMcpServer({ store: memoryStore, config: this.config });
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      await memoryServer.connect(serverSide);
      connectedClient = new Client({ name: 'zhixing-web-agent-memory', version: '1.1.0-beta.1' });
      await connectedClient.connect(clientSide);
      connectedTransport = clientSide;
      fallback = { server: memoryServer, store: memoryStore };
    }

    this.transport = connectedTransport;
    this.client = connectedClient;
    this.fallback = fallback;
    const listed = await connectedClient.listTools();
    this.tools = listed.tools || [];
    return this.tools;
  }

  async callTool(name, args = {}) {
    if (!this.client) throw new Error('MCP 客户端尚未连接');
    let result;
    try {
      result = await this.client.callTool({ name, arguments: args });
    } catch (error) {
      return { ok: false, data: null, error: error?.message || String(error), raw: null };
    }
    const text = (result.content || [])
      .filter((item) => item.type === 'text')
      .map((item) => item.text)
      .join('\n');
    let data = null;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { text };
    }
    const ok = !result.isError;
    return {
      ok,
      data: ok ? data : null,
      error: ok ? null : (data?.error || text || 'MCP 工具调用失败'),
      raw: result,
    };
  }

  async close() {
    if (!this.client) return;
    try {
      await this.client.close();
    } catch {
      // 进程可能已经退出，忽略关闭阶段的异常。
    }
    this.client = null;
    this.transport = null;
    if (this.fallback) {
      try { await this.fallback.server.close(); } catch { /* ignore */ }
      try { this.fallback.store.close(); } catch { /* ignore */ }
      this.fallback = null;
    }
  }
}
