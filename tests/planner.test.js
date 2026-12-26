import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyPlan } from '../src/planner.js';

const NOW = new Date('2026-12-21T04:00:00.000Z');
const TASKS = [
  { id: 1, title: '提交软件工程实验报告', due_at: '2026-12-22T07:00:00.000Z', priority: 'high', status: 'todo' },
  { id: 2, title: '完成高数第三章习题', due_at: '2026-12-23T12:00:00.000Z', priority: 'medium', status: 'todo' },
  { id: 3, title: '开组会', due_at: '2026-12-28T02:00:00.000Z', priority: 'medium', status: 'todo' },
];

test('按截止时间和优先级排期，时间块首尾相接且不重叠', () => {
  const plan = buildStudyPlan({ tasks: TASKS, days: 3, hoursPerDay: 2, now: NOW });
  assert.equal(plan.empty, false);
  assert.equal(plan.days, 3);
  assert.equal(plan.hours_per_day, 2);
  assert.equal(plan.total_scheduled_minutes, 210);

  const day0 = plan.day_plans[0];
  assert.equal(day0.blocks.length, 2);
  assert.equal(day0.blocks[0].task_id, 1);
  assert.equal(day0.blocks[0].start, '19:00');
  assert.equal(day0.blocks[0].end, '20:30');
  assert.equal(day0.blocks[0].minutes, 90);
  assert.equal(day0.blocks[1].start, '20:30');
  assert.equal(day0.blocks[1].end, '21:00');

  const day1 = plan.day_plans[1];
  assert.equal(day1.blocks[0].task_id, 2);
  assert.equal(day1.blocks[0].start, '19:00');
  assert.equal(day1.blocks[0].end, '19:30');
  assert.equal(day1.blocks[1].start, '19:30');
  assert.equal(day1.blocks[1].task_id, 3);

  for (const day of plan.day_plans) {
    for (let i = 1; i < day.blocks.length; i += 1) {
      assert.ok(day.blocks[i].start >= day.blocks[i - 1].end, '同一学习日的时间块不应重叠');
    }
    assert.ok(day.total_minutes <= 120);
  }
  assert.equal(plan.warnings.length, 0);
});

test('容量不足时把剩余任务列入 unscheduled 并给出提示', () => {
  const plan = buildStudyPlan({
    tasks: [
      { id: 1, title: '任务一', due_at: null, priority: 'high', status: 'todo' },
      { id: 2, title: '任务二', due_at: null, priority: 'high', status: 'todo' },
      { id: 3, title: '任务三', due_at: null, priority: 'low', status: 'todo' },
    ],
    days: 1,
    hoursPerDay: 1,
    now: NOW,
  });
  assert.equal(plan.days, 1);
  assert.ok(plan.unscheduled.length >= 1);
  assert.ok(plan.warnings.some((w) => w.includes('未排入')));
  assert.ok(plan.total_scheduled_minutes <= 60);
});

test('没有待办时返回空计划提示', () => {
  const plan = buildStudyPlan({ tasks: [], days: 3, hoursPerDay: 2, now: NOW });
  assert.equal(plan.empty, true);
  assert.match(plan.note, /没有待办任务/);
  assert.equal(plan.day_plans.length, 3);
  assert.equal(plan.total_scheduled_minutes, 0);
});

test('支持指定开始日期与晚间时段', () => {
  const plan = buildStudyPlan({ tasks: TASKS, days: 2, hoursPerDay: 1.5, focus: 'evening', startDate: new Date('2026-12-22T00:00:00.000Z'), now: NOW });
  assert.equal(plan.start_date, '2026-12-22');
  assert.equal(plan.end_date, '2026-12-23');
  assert.equal(plan.day_plans[0].blocks[0].start, '19:00');
  assert.ok(plan.day_plans[0].total_minutes <= 90);
});
