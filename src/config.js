import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function numberFrom(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * 读取运行配置。显式传入的 overrides 优先于环境变量，便于测试时隔离数据库与端口。
 */
export function loadConfig(overrides = {}) {
  const env = process.env;
  const deepseekKey = env.DEEPSEEK_API_KEY || '';
  const genericKey = env.LLM_API_KEY || env.OPENAI_API_KEY || '';
  const apiKey = deepseekKey || genericKey;

  const defaultBaseUrl = deepseekKey ? 'https://api.deepseek.com' : 'https://api.openai.com/v1';
  const defaultModel = deepseekKey ? 'deepseek-chat' : 'gpt-4o-mini';

  const base = {
    host: env.HOST || '127.0.0.1',
    port: numberFrom(env.PORT, 3000),
    dbPath: env.ZHIXING_DB || path.join(PROJECT_ROOT, 'data', 'zhixing.db'),
    timeZone: 'Asia/Shanghai',
    mcpTransport: env.MCP_TRANSPORT === 'memory' ? 'memory' : 'stdio',
    llm: {
      apiKey,
      baseUrl: (env.LLM_BASE_URL || defaultBaseUrl).replace(/\/+$/, ''),
      model: env.LLM_MODEL || defaultModel,
      timeoutMs: numberFrom(env.LLM_TIMEOUT_MS, 45000),
      maxSteps: numberFrom(env.LLM_MAX_STEPS, 6),
      forceLocal: env.AGENT_MODE === 'local',
    },
    weather: {
      baseUrl: (env.WEATHER_API_BASE || 'https://wttr.in').replace(/\/+$/, ''),
      timeoutMs: numberFrom(env.WEATHER_TIMEOUT_MS, 8000),
      defaultCity: env.DEFAULT_CITY || '广州',
    },
  };

  return {
    ...base,
    ...overrides,
    llm: { ...base.llm, ...(overrides.llm || {}) },
    weather: { ...base.weather, ...(overrides.weather || {}) },
  };
}
