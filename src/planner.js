import {
  addDays,
  dateKey,
  formatTimeFromMinutes,
  getShanghaiParts,
  startOfShanghaiDay,
} from './calendar.js';

const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 };
const PRIORITY_LABEL = { high: '高优先级', medium: '普通', low: '低优先级' };

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function taskEstimate(task, now) {
  let minutes = task.priority === 'high' ? 90 : task.priority === 'medium' ? 60 : 45;
  if (task.due_at) {
    const diffHours = (new Date(task.due_at).getTime() - now.getTime()) / 3600000;
    if (diffHours <= 36) minutes = Math.min(90, minutes + 30);
  }
  return minutes;
}

function sortTasks(tasks, now) {
  return [...tasks].sort((a, b) => {
    const aOverdue = a.due_at && new Date(a.due_at).getTime() < now.getTime() ? 0 : 1;
    const bOverdue = b.due_at && new Date(b.due_at).getTime() < now.getTime() ? 0 : 1;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;
    const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY;
    const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue - bDue;
    const weight = (PRIORITY_WEIGHT[a.priority] ?? 1) - (PRIORITY_WEIGHT[b.priority] ?? 1);
    if (weight !== 0) return weight;
    return a.id - b.id;
  });
}

function planStartMinutes(dayStart, now, mode, dateParts) {
  if (mode === 'morning') return 9 * 60;
  if (mode === 'afternoon') return 14 * 60;
  if (mode === 'evening') return 19 * 60;
  const weekend = dateParts.weekday >= 6;
  const preferred = weekend ? 9 * 60 : 19 * 60;
  if (dayStart.getTime() + preferred * 60000 > now.getTime()) return preferred;
  // 如果今天已经过了默认开始时间，就从下一个整点/半点开始。
  const nowParts = getShanghaiParts(now);
  const minutesNow = nowParts.hour * 60 + nowParts.minute;
  const nextHalfHour = Math.ceil((minutesNow + 1) / 30) * 30;
  return Math.min(nextHalfHour, 23 * 60);
}

function blockTime(dayStart, startOffsetMinutes, offsetInBlock, duration) {
  return {
    start: formatTimeFromMinutes(startOffsetMinutes + offsetInBlock),
    end: formatTimeFromMinutes(startOffsetMinutes + offsetInBlock + duration),
    start_at: new Date(dayStart.getTime() + (startOffsetMinutes + offsetInBlock) * 60000).toISOString(),
    end_at: new Date(dayStart.getTime() + (startOffsetMinutes + offsetInBlock + duration) * 60000).toISOString(),
  };
}

/**
 * 将待办任务按“截止时间 → 优先级”排序，切分到每天的若干专注时段中。
 * 纯函数，不访问数据库，便于单元测试。
 */
export function buildStudyPlan({ tasks, days = 3, hoursPerDay = 2, startDate, focus = 'auto', now = new Date() }) {
  const safeDays = Math.round(clamp(days, 1, 14, 3));
  const safeHours = clamp(hoursPerDay, 0.5, 12, 2);
  const start = startDate || startOfShanghaiDay(now);
  const totalDailyMinutes = Math.round((safeHours * 60) / 5) * 5;
  const blocksPerDay = Math.max(1, Math.min(4, Math.round(totalDailyMinutes / 60)));
  const blockMinutes = Math.max(20, Math.floor(totalDailyMinutes / blocksPerDay / 5) * 5);
  const mode = ['morning', 'afternoon', 'evening', 'auto'].includes(focus) ? focus : 'auto';

  const dayPlans = [];
  const slots = [];
  for (let d = 0; d < safeDays; d += 1) {
    const dayStart = addDays(start, d);
    const parts = getShanghaiParts(dayStart);
    const startOffset = planStartMinutes(dayStart, now, mode, parts);
    const day = {
      date: parts.dateKey,
      weekday: parts.weekdayName,
      label: `${parts.month}月${parts.day}日 ${parts.weekdayName}`,
      shortLabel: parts.month + '月' + parts.day + '日',
      start_at: dayStart.toISOString(),
      blocks: [],
      total_minutes: 0,
    };
    for (let b = 0; b < blocksPerDay; b += 1) {
      slots.push({ day, dayStart, startOffset: startOffset + b * blockMinutes, blockIndex: b, minutes: blockMinutes, used: 0 });
    }
    dayPlans.push(day);
  }

  const sorted = sortTasks(tasks, now);
  const unscheduled = [];
  let slotIndex = 0;
  let offsetInSlot = 0;

  for (const task of sorted) {
    let remaining = taskEstimate(task, now);
    const allocated = [];
    while (remaining > 0 && slotIndex < slots.length) {
      const slot = slots[slotIndex];
      const capacityLeft = slot.minutes - offsetInSlot;
      if (capacityLeft <= 0) {
        slotIndex += 1;
        offsetInSlot = 0;
        continue;
      }
      const take = Math.min(remaining, capacityLeft);
      const timing = blockTime(slot.dayStart, slot.startOffset, slot.used, take);
      const dueLabel = task.due_at ? getShanghaiParts(new Date(task.due_at)) : null;
      const block = {
        id: `${task.id}-${slot.day.date}-${slot.blockIndex}-${slot.used}`,
        task_id: task.id,
        title: task.title,
        course: task.course || null,
        priority: task.priority || 'medium',
        due_at: task.due_at || null,
        minutes: take,
        start: timing.start,
        end: timing.end,
        start_at: timing.start_at,
        end_at: timing.end_at,
        reason: `${PRIORITY_LABEL[task.priority] || '普通'}${dueLabel ? ` · ${dueLabel.month}月${dueLabel.day}日 ${dueLabel.timeText} 截止` : ' · 暂无截止时间'}`,
      };
      slot.day.blocks.push(block);
      slot.day.total_minutes += take;
      slot.used += take;
      allocated.push(block);
      remaining -= take;
      offsetInSlot += take;
      if (offsetInSlot >= slot.minutes) {
        slotIndex += 1;
        offsetInSlot = 0;
      } else if (remaining > 0) {
        // 当前任务跨入下一个时段（比如跨天）时，从新时段起点继续。
        slotIndex += 1;
        offsetInSlot = 0;
      }
    }
    if (remaining > 0) {
      unscheduled.push({
        task_id: task.id,
        title: task.title,
        remaining_minutes: remaining,
        scheduled_minutes: allocated.reduce((sum, b) => sum + b.minutes, 0),
      });
    }
  }

  // 同一任务在相邻时段连续进行时，合并为一个时间块，展示更清晰。
  for (const day of dayPlans) {
    const merged = [];
    for (const block of day.blocks) {
      const previous = merged[merged.length - 1];
      if (previous && previous.task_id === block.task_id && previous.end === block.start) {
        previous.end = block.end;
        previous.end_at = block.end_at;
        previous.minutes += block.minutes;
      } else {
        merged.push({ ...block });
      }
    }
    day.blocks = merged;
  }

  const warnings = [];
  for (const day of dayPlans) {
    for (const block of day.blocks) {
      if (block.due_at && new Date(block.end_at).getTime() > new Date(block.due_at).getTime()) {
        warnings.push(`「${block.title}」的计划时段晚于截止时间，建议提高每日学习时长，或优先完成它。`);
      }
    }
  }
  if (unscheduled.length) {
    warnings.push(`当前安排已满，仍有 ${unscheduled.length} 项任务未排入。可以增加天数或每日学习时长。`);
  }

  return {
    start_date: dateKey(addDays(start, 0)),
    end_date: dateKey(addDays(start, safeDays - 1)),
    days: safeDays,
    hours_per_day: safeHours,
    daily_minutes: totalDailyMinutes,
    total_scheduled_minutes: dayPlans.reduce((sum, d) => sum + d.total_minutes, 0),
    task_count: sorted.length,
    scheduled_task_count: sorted.length - unscheduled.length,
    focus: mode,
    day_plans: dayPlans,
    unscheduled,
    warnings: [...new Set(warnings)],
    generated_at: now.toISOString(),
    empty: sorted.length === 0,
    note: sorted.length === 0 ? '当前没有待办任务，先添加任务后再生成计划会更有针对性。' : '',
  };
}

/** 从 ISO 截止时间生成用于提醒的中文提示。 */
export function dueTone(dueAt, now = new Date()) {
  if (!dueAt) return 'none';
  if (new Date(dueAt).getTime() < now.getTime()) return 'overdue';
  if (startOfShanghaiDay(new Date(dueAt)).getTime() === startOfShanghaiDay(now).getTime()) return 'today';
  return 'later';
}
