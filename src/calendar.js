/**
 * 中文时间解析与展示工具。全部按北京时间（UTC+8）理解自然语言。
 * 中国不实行夏令时，因此固定偏移量足够稳定。
 */

export const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const CN_DIGITS = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

/** 把全角数字、冒号等转为半角，且保持字符串长度不变（“：”与“:”均为 1 个码元）。 */
export function normalizeDigits(input) {
  return String(input ?? '').replace(/[０-９：／]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code === 0xff1a) return ':';
    if (code === 0xff0f) return '/';
    return String.fromCharCode(code - 0xfee0);
  });
}

export function parseChineseNumber(input) {
  const text = String(input).trim();
  if (/^\d+$/.test(text)) return Number(text);
  if (text === '十') return 10;
  if (text.includes('十')) {
    const [left, right] = text.split('十');
    const tens = left ? CN_DIGITS[left] : 1;
    const ones = right ? CN_DIGITS[right] : 0;
    if (tens === undefined || ones === undefined) return Number.NaN;
    return tens * 10 + ones;
  }
  if (text.length === 1 && CN_DIGITS[text] !== undefined) return CN_DIGITS[text];
  return Number.NaN;
}

export function getShanghaiParts(date = new Date()) {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  const weekday = shifted.getUTCDay() || 7;
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday,
    weekdayName: WEEKDAY_NAMES[weekday],
    dateKey: `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`,
    timeText: `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`,
  };
}

/** 将北京时间的年月日时分转换为真实 UTC Date。 */
export function shanghaiToUtc({ year, month, day, hour = 0, minute = 0, second = 0 }) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - SHANGHAI_OFFSET_MS);
}

export function dateKeyToUtc(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!m) return null;
  return shanghaiToUtc({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) });
}

export function startOfShanghaiDay(date = new Date()) {
  const p = getShanghaiParts(date);
  return shanghaiToUtc({ year: p.year, month: p.month, day: p.day });
}

export function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * 60000);
}

export function dateKey(date) {
  return getShanghaiParts(date).dateKey;
}

export function weekdayName(date) {
  return getShanghaiParts(date).weekdayName;
}

export function formatTimeFromMinutes(totalMinutes) {
  const rounded = Math.round(Number(totalMinutes) || 0);
  const wrapped = ((rounded % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

/** 解析 YYYY-MM-DD，若非法返回 null。 */
export function isValidDateKey(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) return false;
  const check = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return check.getUTCFullYear() === Number(m[1]) && check.getUTCMonth() + 1 === Number(m[2]) && check.getUTCDate() === Number(m[3]);
}

function findDateCandidates(text, now) {
  const nowParts = getShanghaiParts(now);
  const todayStart = startOfShanghaiDay(now);
  const candidates = [];

  const push = (match, date, kind) => {
    candidates.push({ index: match.index, end: match.index + match[0].length, text: match[0], date, kind });
  };

  for (const match of text.matchAll(/(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*[日号]?/g)) {
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    const date = shanghaiToUtc({ year, month, day });
    const check = getShanghaiParts(date);
    if (check.year === year && check.month === month && check.day === day) push(match, date, 'full-date');
  }

  for (const match of text.matchAll(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/g)) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    let year = nowParts.year;
    let date = shanghaiToUtc({ year, month, day });
    let check = getShanghaiParts(date);
    if (check.month !== month || check.day !== day) continue;
    if (date.getTime() < todayStart.getTime()) {
      year += 1;
      date = shanghaiToUtc({ year, month, day });
      check = getShanghaiParts(date);
      if (check.month !== month || check.day !== day) continue;
    }
    push(match, date, 'month-day');
  }

  const dayWords = [
    ['大后天', 3], ['后天', 2], ['明天', 1], ['明日', 1], ['明晚', 1], ['明早', 1],
    ['今天', 0], ['今日', 0], ['今晚', 0], ['今早', 0],
  ];
  for (const [word, delta] of dayWords) {
    let from = 0;
    while (true) {
      const index = text.indexOf(word, from);
      if (index < 0) break;
      const fake = { index, 0: word, length: word.length };
      fake.index = index;
      push({ index, 0: word }, addDays(todayStart, delta), 'day-word');
      from = index + word.length;
    }
  }

  for (const match of text.matchAll(/(下|本|这)?(?:周|星期|礼拜)([一二三四五六日天1-7])/g)) {
    const prefix = match[1] || '';
    const raw = match[2];
    const target = raw === '日' || raw === '天' ? 7 : (/[1-7]/.test(raw) ? Number(raw) : '一二三四五六'.indexOf(raw) + 1);
    const current = nowParts.weekday;
    const delta = prefix === '下' ? (7 - current + target) : ((target - current + 7) % 7);
    push(match, addDays(todayStart, delta), 'weekday');
  }

  for (const match of text.matchAll(/([0-9]+|[一二两三四五六七八九十]+)\s*天(?:后|以后|之后)/g)) {
    const n = parseChineseNumber(match[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 3650) push(match, addDays(todayStart, n), 'relative-days');
  }

  for (const match of text.matchAll(/(本|这)?周末/g)) {
    const delta = (6 - nowParts.weekday + 7) % 7;
    push(match, addDays(todayStart, delta), 'weekend');
  }

  // 去掉被更长匹配覆盖的片段（例如“2026年12月25日”里的“12月25日”），并按出现位置排序。
  candidates.sort((a, b) => a.index - b.index || (b.end - b.index) - (a.end - a.index));
  const filtered = [];
  for (const c of candidates) {
    if (filtered.some((x) => c.index >= x.index && c.end <= x.end)) continue;
    filtered.push(c);
  }
  filtered.sort((a, b) => a.index - b.index);
  return filtered;
}

function findTimeCandidates(text, dateToken) {
  const results = [];
  const timeRegex = /(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|今晚|明晚)?\s*(\d{1,2}|[零〇一二两三四五六七八九十]{1,3})\s*(?:(?::)\s*(\d{1,2})|(?:点|时)(?:(半)|(\d{1,2})\s*分?|([零〇一二两三四五六七八九十]{1,3})\s*分?)?)/g;
  for (const match of text.matchAll(timeRegex)) {
    const period = match[1] || '';
    let hour = parseChineseNumber(match[2]);
    const minuteText = match[3] ?? match[5] ?? match[7];
    let minute = match[4] ? 30 : (minuteText !== undefined ? parseChineseNumber(minuteText) : 0);
    if (!Number.isFinite(hour) || !Number.isFinite(minute) || hour > 24 || minute > 59) continue;
    if (hour === 24) hour = 0;
    if (/下午|傍晚|晚上|今晚|明晚/.test(period)) {
      if (hour < 12) hour += 12;
    } else if (/中午/.test(period)) {
      if (hour < 11) hour += 12;
    } else if (/凌晨/.test(period)) {
      if (hour === 12) hour = 0;
    } else if (!period) {
      // 中文里裸说 1~6 点通常指下午；如果日期词本身是“今晚/明晚”，也按晚上理解。
      if (hour >= 1 && hour <= 6) hour += 12;
      else if (hour < 12 && /今晚|明晚/.test(dateToken)) hour += 12;
    }
    results.push({
      index: match.index,
      end: match.index + match[0].length,
      text: match[0],
      hour,
      minute,
      period,
    });
  }
  return results;
}

function periodDefaultHour(period) {
  if (/凌晨/.test(period)) return { hour: 5, minute: 0 };
  if (/早上|早晨|上午|今早|明早/.test(period)) return { hour: 9, minute: 0 };
  if (/中午/.test(period)) return { hour: 12, minute: 0 };
  if (/下午/.test(period)) return { hour: 15, minute: 0 };
  if (/傍晚/.test(period)) return { hour: 18, minute: 0 };
  if (/晚上|今晚|明晚/.test(period)) return { hour: 20, minute: 0 };
  return { hour: 23, minute: 59 };
}

/**
 * 从一段中文里解析截止/提醒时间。
 * 返回 null 表示没有时间表达；否则返回 date（UTC Date）以及用于从标题中剔除的匹配片段。
 */
export function parseChineseDateTime(input, now = new Date()) {
  const text = normalizeDigits(input);
  const dates = findDateCandidates(text, now);
  const firstDate = dates[0] || null;
  const times = findTimeCandidates(text, firstDate ? firstDate.text : '');
  const firstTime = times[0] || null;

  if (!firstDate && !firstTime) return null;

  let dayStart;
  if (firstDate) {
    dayStart = firstDate.date;
  } else {
    dayStart = startOfShanghaiDay(now);
  }

  const dateToken = firstDate ? firstDate.text : '';
  const periodFromText = /(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|今晚|明晚|今早|明早)/.exec(firstDate ? text : '')?.[1] ?? '';
  const explicitPeriod = firstTime?.period || periodFromText;
  let hour;
  let minute;
  if (firstTime) {
    ({ hour, minute } = firstTime);
  } else {
    ({ hour, minute } = periodDefaultHour(explicitPeriod));
  }

  let due = addMinutes(dayStart, hour * 60 + minute);
  // 只说了“3点”“下午”等，没说是哪一天：如果今天这个时刻已过，就顺延到明天。
  if (!firstDate && firstTime && due.getTime() <= now.getTime()) {
    due = addDays(due, 1);
  }

  const pieces = [];
  if (firstDate) pieces.push(firstDate.text);
  if (firstTime) pieces.push(firstTime.text);
  if (!firstTime && periodFromText && !firstDate?.text.includes(periodFromText)) pieces.push(periodFromText);

  return {
    date: due,
    iso: due.toISOString(),
    hasDate: Boolean(firstDate),
    hasTime: Boolean(firstTime),
    dateMatched: firstDate?.text || '',
    timeMatched: firstTime?.text || '',
    matches: pieces,
    period: explicitPeriod,
  };
}

/** 从文本中移除已经识别为时间表达的片段，并清理“前/之前/截止”等边角词。 */
export function stripTimeExpressions(text, parsed) {
  let out = normalizeDigits(text);
  if (!parsed) return out.trim();
  const pieces = [...new Set(parsed.matches.filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const piece of pieces) {
    const escaped = piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
    out = out.replace(new RegExp(`[，,、\\s]*(?:截止到?|在)?\\s*${escaped}(?:之前|以前|前|截止|到期)?`, 'g'), ' ');
  }
  out = out.replace(/[，,、\s]*(?:之前|以前|截止|到期)\s*[。.!！]?$/g, '');
  out = out.replace(/^[，,：:、\s]*(?:之前|以前|截止|到期)[，,：:、\s]*/g, '');
  return out.replace(/\s+/g, ' ').trim();
}

export function formatDue(iso, now = new Date()) {
  if (!iso) return { text: '未设截止', short: '未设截止', tone: 'none', dateKey: null, time: null };
  const due = new Date(iso);
  const p = getShanghaiParts(due);
  const today = startOfShanghaiDay(now);
  const dueDay = startOfShanghaiDay(due);
  const delta = Math.round((dueDay.getTime() - today.getTime()) / DAY_MS);
  let dayText;
  if (delta === 0) dayText = '今天';
  else if (delta === 1) dayText = '明天';
  else if (delta === 2) dayText = '后天';
  else if (delta === -1) dayText = '昨天';
  else dayText = `${p.month}月${p.day}日 ${p.weekdayName}`;

  const shortTime = p.timeText === '23:59' ? '' : ` ${p.timeText}`;
  const text = `${dayText}${shortTime}`;
  let tone = 'later';
  if (due.getTime() < now.getTime()) tone = 'overdue';
  else if (delta === 0) tone = 'today';
  else if (delta <= 2) tone = 'soon';
  return { text, short: text, tone, dateKey: p.dateKey, time: p.timeText };
}

export function formatDateTime(iso, now = new Date()) {
  if (!iso) return '未设置';
  const d = new Date(iso);
  const p = getShanghaiParts(d);
  const sameYear = p.year === getShanghaiParts(now).year;
  return `${sameYear ? '' : `${p.year}年`}${p.month}月${p.day}日 ${p.weekdayName} ${p.timeText}`;
}

export function formatDateTimeFull(iso) {
  if (!iso) return '未设置';
  const p = getShanghaiParts(new Date(iso));
  return `${p.year}年${p.month}月${p.day}日 ${p.weekdayName} ${p.timeText}`;
}

export function relativeDayLabel(dateKeyValue, now = new Date()) {
  const dueDay = dateKeyToUtc(dateKeyValue);
  if (!dueDay) return dateKeyValue;
  const today = startOfShanghaiDay(now);
  const delta = Math.round((dueDay.getTime() - today.getTime()) / DAY_MS);
  const p = getShanghaiParts(dueDay);
  if (delta === 0) return '今天';
  if (delta === 1) return '明天';
  if (delta === 2) return '后天';
  return `${p.month}月${p.day}日 ${p.weekdayName}`;
}
