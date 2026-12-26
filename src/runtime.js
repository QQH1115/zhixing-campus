import { loadConfig } from './config.js';
import { Store } from './db.js';
import { McpToolClient } from './mcp-client.js';
import { LocalAgent } from './local-agent.js';
import { LlmAgent } from './llm-agent.js';
import { AgentService } from './agent.js';

/**
 * 组装运行时：Store + MCP Client（stdio）+ 本地/LLM 双引擎 + 编排层。
 */
export async function createRuntime({ config = loadConfig(), store, tools, now = () => new Date(), logger = console, connect = true } = {}) {
  const ownStore = !store;
  const ownTools = !tools;
  const actualStore = store || new Store(config.dbPath);
  const actualTools = tools || new McpToolClient(config);
  try {
    if (ownTools && connect) await actualTools.connect();
    const localAgent = new LocalAgent({ tools: actualTools, config, now });
    const llmAgent = new LlmAgent({ tools: actualTools, config, now });
    const agent = new AgentService({ store: actualStore, tools: actualTools, config, localAgent, llmAgent, now, logger });
    return {
      config,
      store: actualStore,
      tools: actualTools,
      localAgent,
      llmAgent,
      agent,
      async close() {
        if (ownTools) await actualTools.close();
        if (ownStore) actualStore.close();
      },
    };
  } catch (error) {
    if (ownTools) await actualTools.close();
    if (ownStore) actualStore.close();
    throw error;
  }
}
