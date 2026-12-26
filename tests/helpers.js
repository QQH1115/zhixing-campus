import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from '../src/config.js';

/** 在项目的 data/ 下创建测试专用临时目录；调用方在 after 中删除。 */
export function makeTempDir(prefix) {
  const base = path.join(PROJECT_ROOT, 'data');
  fs.mkdirSync(base, { recursive: true });
  return fs.mkdtempSync(path.join(base, prefix));
}

function makeHourly({ code = 113, text = 'Sunny', temp = '18', rain = '5' } = {}) {
  return Array.from({ length: 8 }, (_, i) => ({
    time: String(i * 300),
    tempC: String(Number(temp) + (i === 4 ? 2 : 0)),
    FeelsLikeC: String(Number(temp) + (i === 4 ? 1 : 0)),
    weatherCode: String(code),
    lang_zh: [{ value: text }],
    weatherDesc: [{ value: text }],
    chanceofrain: String(rain),
    humidity: '60',
    windspeedKmph: '8',
  }));
}

export const WEATHER_FIXTURE = {
  current_condition: [{
    temp_C: '20', FeelsLikeC: '19', humidity: '60', windspeedKmph: '8',
    weatherCode: '113', lang_zh: [{ value: '晴' }], weatherDesc: [{ value: 'Sunny' }],
  }],
  nearest_area: [{ areaName: [{ value: '广州' }] }],
  weather: [
    {
      date: '2026-12-21', maxtempC: '22', mintempC: '12', avgtempC: '17',
      hourly: makeHourly({ code: 113, text: 'Sunny', temp: '18', rain: '10' }),
    },
    {
      date: '2026-12-22', maxtempC: '16', mintempC: '8', avgtempC: '12',
      hourly: makeHourly({ code: 999, text: 'Smoky haze', temp: '13', rain: '18' }).map((h, i) => (i === 4 ? { ...h, tempC: '14', FeelsLikeC: '14' } : h)),
    },
  ],
};

/** 本地 wttr.in 兼容 mock，避免自动化测试依赖外网。 */
export async function startMockWeatherServer() {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(WEATHER_FIXTURE));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

/** 本地 OpenAI Chat Completions 兼容 mock。 */
export async function startMockLlmServer(handler) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = {};
    try { body = JSON.parse(raw || '{}'); } catch { /* keep empty */ }
    requests.push({ url: req.url, headers: req.headers, body });
    const reply = await handler(body, requests.length, req);
    const status = reply?.status || 200;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(reply?.body ?? reply));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export function completionMessage(message, usage = { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 }) {
  return { status: 200, body: { id: 'mock-completion', object: 'chat.completion', choices: [{ index: 0, message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }], usage } };
}
