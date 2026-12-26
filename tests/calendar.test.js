import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDue,
  parseChineseDateTime,
  stripTimeExpressions,
} from '../src/calendar.js';

// 2026-12-21 12:00 北京时间，周一
const NOW = new Date('2026-12-21T04:00:00.000Z');

test('解析明天下午的截止时间，并给出可剔除的时间片段', () => {
  const parsed = parseChineseDateTime('明天下午3点前提交实验报告', NOW);
  assert.ok(parsed);
  assert.equal(parsed.iso, '2026-12-22T07:00:00.000Z');
  assert.equal(parsed.hasDate, true);
  assert.equal(parsed.hasTime, true);
  assert.deepEqual(parsed.matches, ['明天', '下午3点']);
  assert.equal(stripTimeExpressions('明天下午3点前提交实验报告', parsed), '提交实验报告');
});

test('解析周五晚上、下周一的默认时刻', () => {
  const friday = parseChineseDateTime('周五晚上前交高数作业', NOW);
  assert.equal(friday.iso, '2026-12-25T12:00:00.000Z'); // 20:00
  assert.equal(stripTimeExpressions('周五晚上前交高数作业', friday), '交高数作业');

  const nextMonday = parseChineseDateTime('下周一上午10点开组会', NOW);
  assert.equal(nextMonday.iso, '2026-12-28T02:00:00.000Z');
  assert.equal(nextMonday.hasTime, true);
});

test('解析后天晚上、今晚、N 天后和月日', () => {
  assert.equal(parseChineseDateTime('后天晚上8点前完成习题', NOW).iso, '2026-12-23T12:00:00.000Z');
  assert.equal(parseChineseDateTime('今晚', NOW).iso, '2026-12-21T12:00:00.000Z');
  assert.equal(parseChineseDateTime('3天后交报告', NOW).iso, '2026-12-24T15:59:00.000Z');
  assert.equal(parseChineseDateTime('两天后提醒我', NOW).iso, '2026-12-23T15:59:00.000Z');
  assert.equal(parseChineseDateTime('12月25日交实验', NOW).iso, '2026-12-25T15:59:00.000Z');
  // 已经过去的月日自动理解为下一年
  assert.equal(parseChineseDateTime('12月20日', NOW).iso, '2027-12-20T15:59:00.000Z');
});

test('只给时刻且今天已过，则顺延到明天', () => {
  const afternoon = parseChineseDateTime('今天下午3点', NOW);
  assert.equal(afternoon.iso, '2026-12-21T07:00:00.000Z');
  const morning = parseChineseDateTime('上午9点', NOW);
  assert.equal(morning.iso, '2026-12-22T01:00:00.000Z');
  const laterToday = parseChineseDateTime('晚上8点', NOW);
  assert.equal(laterToday.iso, '2026-12-21T12:00:00.000Z');
});

test('没有时间表达时返回 null', () => {
  assert.equal(parseChineseDateTime('整理高数第三章错题', NOW), null);
  assert.equal(parseChineseDateTime('复习第三章', NOW), null);
});

test('formatDue 给出适合看板的相对日期与紧迫色调', () => {
  assert.equal(formatDue('2026-12-21T12:00:00.000Z', NOW).text, '今天 20:00');
  assert.equal(formatDue('2026-12-22T07:00:00.000Z', NOW).text, '明天 15:00');
  assert.equal(formatDue('2026-12-22T07:00:00.000Z', NOW).tone, 'soon');
  assert.equal(formatDue('2026-12-20T07:00:00.000Z', NOW).tone, 'overdue');
  assert.equal(formatDue(null, NOW).tone, 'none');
});
