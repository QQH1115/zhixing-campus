import { addDays, getShanghaiParts } from './calendar.js';

const WEATHER_ZH = {
  113: '晴', 116: '多云', 119: '多云', 122: '阴', 143: '薄雾', 176: '局部有阵雨', 179: '局部有雪',
  182: '局部有雨夹雪', 185: '局部有冻毛毛雨', 200: '可能有雷阵雨', 227: '风吹雪', 230: '暴风雪',
  248: '雾', 260: '冻雾', 263: '局部小毛毛雨', 266: '小毛毛雨', 281: '冻毛毛雨', 284: '强冻毛毛雨',
  293: '局部小雨', 296: '小雨', 299: '间歇性中雨', 302: '中雨', 305: '间歇性大雨', 308: '大雨',
  311: '小冻雨', 314: '中到大冻雨', 317: '小雨夹雪', 320: '中到大雨夹雪', 323: '局部小雪',
  326: '小雪', 329: '局部中雪', 332: '中雪', 335: '局部大雪', 338: '大雪', 350: '冰粒',
  353: '小阵雨', 356: '中到大阵雨', 359: '暴雨', 362: '小雨夹雪阵雨', 365: '中到大雨夹雪阵雨',
  368: '小阵雪', 371: '中到大阵雪', 374: '小冰粒阵雨', 377: '中到大冰粒阵雨',
  386: '局部雷阵雨', 389: '中到大雷阵雨', 392: '局部雷阵雪', 395: '中到大雷阵雪',
};

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function firstValue(list, fallback = '') {
  return Array.isArray(list) && list[0]?.value ? String(list[0].value) : fallback;
}

function describe(code, fallbackText) {
  if (WEATHER_ZH[Number(code)]) return WEATHER_ZH[Number(code)];
  const text = String(fallbackText || '').toLowerCase();
  const rules = [
    ['thunder', '雷阵雨'], ['heavy rain', '大雨'], ['moderate rain', '中雨'], ['light rain', '小雨'],
    ['rain shower', '阵雨'], ['drizzle', '毛毛雨'], ['freezing rain', '冻雨'], ['sleet', '雨夹雪'],
    ['heavy snow', '大雪'], ['moderate snow', '中雪'], ['light snow', '小雪'], ['snow', '雪'],
    ['ice pellets', '冰粒'], ['blizzard', '暴风雪'], ['fog', '雾'], ['mist', '薄雾'], ['haze', '霾'],
    ['smoke', '烟霾'], ['overcast', '阴'], ['partly cloudy', '多云'], ['cloudy', '多云'], ['sunny', '晴'], ['clear', '晴'],
  ];
  for (const [needle, zh] of rules) {
    if (text.includes(needle)) return zh;
  }
  return fallbackText ? String(fallbackText).trim() : '天气状况未知';
}

function maxRain(hourly = []) {
  return hourly.reduce((best, h) => Math.max(best, num(h.chanceofrain, 0)), 0);
}

export function weatherSuggestion({ chanceOfRain, maxC, minC }) {
  if (chanceOfRain >= 50) return '降水概率较高，记得带伞，把学习计划安排在室内更稳妥。';
  if (maxC >= 33) return '气温偏高，注意补水和防晒，避免午后长时间户外活动。';
  if (minC <= 5) return '气温较低，出门注意保暖，学习前可以先热身。';
  return '天气比较适合学习与出行，学累了不妨到户外走一走。';
}

/**
 * 调用 wttr.in 的 JSON 接口，返回归一化后的天气信息。
 * 可用 config.weather.baseUrl 指向镜像或本地 mock 服务，便于测试。
 */
export async function fetchWeather({ city, when = 'today', config, fetchImpl = globalThis.fetch, now = new Date() }) {
  const safeCity = String(city || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 40);
  if (!safeCity) throw new Error('请告诉我你想查询的城市');
  const targetWhen = when === 'tomorrow' ? 'tomorrow' : 'today';
  const base = config.weather.baseUrl.replace(/\/+$/, '');
  const url = `${base}/${encodeURIComponent(safeCity)}?format=j1&lang=zh`;
  let payload;
  try {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': 'zhixing-campus-agent/1.0', Accept: 'application/json' },
      signal: AbortSignal.timeout(config.weather.timeoutMs || 8000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    payload = await response.json();
  } catch (error) {
    throw new Error(`天气服务暂时不可用（${error.name === 'TimeoutError' ? '请求超时' : error.message}），请稍后再试`);
  }

  const current = payload?.current_condition?.[0];
  const forecast = Array.isArray(payload?.weather) ? payload.weather : [];
  if (!current || !forecast.length) throw new Error('天气服务返回的数据不完整，请稍后再试');

  const todayKey = getShanghaiParts(now).dateKey;
  const targetKey = when === 'tomorrow' ? getShanghaiParts(addDays(now, 1)).dateKey : todayKey;
  const day = forecast.find((w) => w.date === targetKey) || (targetWhen === 'tomorrow' ? forecast[1] : forecast[0]) || forecast[0];
  const midday = day.hourly?.[4] || day.hourly?.[day.hourly.length - 1] || {};
  const condition = targetWhen === 'today'
    ? describe(current.weatherCode, firstValue(current.lang_zh, firstValue(current.weatherDesc, '未知')))
    : describe(midday.weatherCode, firstValue(midday.lang_zh, firstValue(midday.weatherDesc, '未知')));

  const tempC = targetWhen === 'today' ? num(current.temp_C) : num(midday.tempC, num(day.avgtempC));
  const feelsLikeC = targetWhen === 'today' ? num(current.FeelsLikeC, tempC) : num(midday.FeelsLikeC, tempC);
  const maxC = num(day.maxtempC, tempC);
  const minC = num(day.mintempC, tempC);
  const chanceOfRain = maxRain(day.hourly);
  const area = firstValue(payload.nearest_area?.[0]?.areaName, safeCity);

  return {
    city: safeCity,
    area,
    when: targetWhen,
    label: targetWhen === 'today' ? '今天' : '明天',
    date: day.date || targetKey,
    condition,
    tempC,
    feelsLikeC,
    minC,
    maxC,
    chanceOfRain,
    humidity: targetWhen === 'today' ? num(current.humidity) : num(midday.humidity),
    windSpeedKmph: targetWhen === 'today' ? num(current.windspeedKmph) : num(midday.windspeedKmph),
    suggestion: weatherSuggestion({ chanceOfRain, maxC, minC }),
    source: 'wttr.in',
    fetched_at: new Date().toISOString(),
  };
}
