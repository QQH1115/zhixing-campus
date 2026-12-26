/* 高保真用户端原型 —— 纯前端模拟 API。
 * 不连接真实数据库、不发送网络请求；刷新页面即恢复演示数据。
 */
(() => {
  'use strict';
  const realFetch = window.fetch.bind(window);
  const DAY = 86400000;
  const nowIso = () => new Date().toISOString();
  const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const at = (d, h, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).toISOString();
  const today = startOfDay();
  const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const PRIORITY = { high: '高', medium: '中', low: '低' };
  const TOOL_LABEL = {
    add_task: '添加任务', list_tasks: '查看任务', update_task: '更新任务', delete_task: '删除任务',
    generate_study_plan: '生成学习计划', get_weather: '查询天气', save_note: '保存笔记', search_notes: '搜索笔记',
    start_focus: '开始专注', finish_focus: '结束专注', set_preference: '记住偏好', get_preferences: '读取偏好',
  };

  let seq = 10;
  let tasks = [
    { id: 1, title: '复习线性代数', due_at: at(addDays(today, 1), 20), priority: 'high', status: 'todo', course: '线性代数', created_at: nowIso(), updated_at: nowIso(), completed_at: null },
    { id: 2, title: '完成高数第三章习题', due_at: at(addDays(today, 2), 20), priority: 'medium', status: 'todo', course: '高等数学', created_at: nowIso(), updated_at: nowIso(), completed_at: null },
    { id: 3, title: '开组会', due_at: at(addDays(today, 7), 10), priority: 'medium', status: 'todo', course: null, created_at: nowIso(), updated_at: nowIso(), completed_at: null },
  ];
  let notes = [
    { id: 1, title: '泰勒公式的余项', content: '泰勒公式的余项可以用拉格朗日余项或佩亚诺余项表示。', tags: ['高数', '公式'], created_at: nowIso(), updated_at: nowIso() },
    { id: 2, title: '软件工程复习要点', content: '软件生命周期、需求工程、UML 用例图、活动图、类图、时序图、协作图、ER 图。', tags: ['软件工程'], created_at: nowIso(), updated_at: nowIso() },
  ];
  let preferences = { city: '广州', name: '同学', daily_hours: '2' };
  let focusSeq = 1;
  let focusRecords = new Map();
  const messageStore = new Map();
  let sessionSeq = 1;

  function fmtDue(iso) {
    if (!iso) return { text: '未设截止', short: '未设截止', tone: 'none', dateKey: null, time: null };
    const due = new Date(iso);
    const diff = Math.round((startOfDay(due) - today) / DAY);
    const dayText = diff === 0 ? '今天' : diff === 1 ? '明天' : diff === 2 ? '后天' : diff === -1 ? '昨天' : `${due.getMonth() + 1}月${due.getDate()}日 ${WEEK[due.getDay()]}`;
    const hh = String(due.getHours()).padStart(2, '0');
    const mm = String(due.getMinutes()).padStart(2, '0');
    const time = `${hh}:${mm}`;
    let tone = 'later';
    if (due.getTime() < Date.now()) tone = 'overdue';
    else if (diff === 0) tone = 'today';
    else if (diff <= 2) tone = 'soon';
    return { text: `${dayText}${time === '23:59' ? '' : ' ' + time}`, short: `${dayText}${time === '23:59' ? '' : ' ' + time}`, tone, dateKey: iso.slice(0, 10), time };
  }
  function decorate(task) {
    return { ...task, due_info: fmtDue(task.due_at), priority_label: PRIORITY[task.priority] || '中' };
  }
  function stats() {
    const open = tasks.filter((t) => t.status !== 'completed');
    const completed = tasks.filter((t) => t.status === 'completed');
    const todayEnd = addDays(today, 1).getTime();
    return {
      open: open.length, completed: completed.length, total: tasks.length,
      overdue: open.filter((t) => t.due_at && new Date(t.due_at).getTime() < Date.now()).length,
      due_today: open.filter((t) => t.due_at && new Date(t.due_at).getTime() >= today.getTime() && new Date(t.due_at).getTime() < todayEnd).length,
    };
  }
  const modeInfo = { mode: 'llm', label: '云端模型 + MCP', model: 'deepseek-chat', tools: 13, forceLocal: false };
  function openTasks() {
    return [...tasks].filter((t) => t.status !== 'completed').sort((a, b) => {
      const ad = a.due_at ? new Date(a.due_at).getTime() : Infinity;
      const bd = b.due_at ? new Date(b.due_at).getTime() : Infinity;
      if (ad !== bd) return ad - bd;
      return ({ high: 0, medium: 1, low: 2 }[a.priority] ?? 1) - ({ high: 0, medium: 1, low: 2 }[b.priority] ?? 1);
    });
  }
  function snapshot() { return openTasks().map(decorate); }
  function summary(tool, data) {
    switch (tool) {
      case 'add_task': return `已添加 #${data.task.id}「${data.task.title}」${data.task.due_info?.text ? ' · ' + data.task.due_info.text : ''}`;
      case 'list_tasks': return `查看任务 · 共 ${data.count} 项`;
      case 'update_task': return `已更新 #${data.task.id}「${data.task.title}」${data.task.status === 'completed' ? ' · 已完成' : ''}`;
      case 'generate_study_plan': return `生成 ${data.plan.days} 天学习计划 · 已排 ${data.plan.total_scheduled_minutes} 分钟`;
      case 'get_weather': return `${data.weather.city}${data.weather.label}：${data.weather.condition}，${data.weather.tempC}℃，降水概率 ${data.weather.chanceOfRain}%`;
      case 'save_note': return `已保存笔记「${data.note.title}」`;
      case 'search_notes': return `找到 ${data.count} 条笔记`;
      case 'start_focus': return `开始 ${data.focus.minutes} 分钟专注${data.focus.task ? ' · ' + data.focus.task.title : ''}`;
      default: return '执行完成';
    }
  }
  function action(tool, args, data) {
    return { tool, label: TOOL_LABEL[tool] || tool, summary: summary(tool, data), ok: true, error: null, data, args: args || {} };
  }
  function addTask(input) {
    const task = {
      id: ++seq, title: String(input.title || '').slice(0, 200), due_at: input.due_at || null,
      priority: ['high', 'medium', 'low'].includes(input.priority) ? input.priority : 'medium',
      status: 'todo', course: input.course || null, created_at: nowIso(), updated_at: nowIso(), completed_at: null,
    };
    tasks.push(task);
    return task;
  }
  function updateTask(id, patch) {
    const task = tasks.find((t) => t.id === Number(id));
    if (!task) throw new Error(`任务 #${id} 不存在`);
    for (const key of ['title', 'due_at', 'priority', 'course']) if (patch[key] !== undefined) task[key] = patch[key] || null;
    if (patch.status) {
      task.status = patch.status;
      task.completed_at = patch.status === 'completed' ? nowIso() : null;
    }
    task.updated_at = nowIso();
    return task;
  }
  function weekdayOf(d) { return WEEK[d.getDay()]; }
  function minsToHHMM(m) {
    const w = ((m % 1440) + 1440) % 1440;
    return `${String(Math.floor(w / 60)).padStart(2, '0')}:${String(w % 60).padStart(2, '0')}`;
  }
  function buildPlan(days, hoursPerDay) {
    const safeDays = Math.min(14, Math.max(1, Math.round(days || 3)));
    const safeHours = Math.min(12, Math.max(0.5, Number(hoursPerDay) || 2));
    const daily = Math.round((safeHours * 60) / 5) * 5;
    const blockCount = Math.max(1, Math.min(4, Math.round(daily / 60)));
    const blockMinutes = Math.max(20, Math.floor(daily / blockCount / 5) * 5);
    const queue = openTasks().map((t) => ({ ...t, remaining: t.priority === 'high' ? 90 : t.priority === 'medium' ? 60 : 45 }));
    const startDay = addDays(today, 0);
    const dayPlans = [];
    for (let d = 0; d < safeDays; d += 1) {
      const date = addDays(startDay, d);
      const day = { date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, weekday: weekdayOf(date), label: `${date.getMonth() + 1}月${date.getDate()}日 ${weekdayOf(date)}`, shortLabel: `${date.getMonth() + 1}月${date.getDate()}日`, start_at: date.toISOString(), blocks: [], total_minutes: 0 };
      for (let b = 0; b < blockCount; b += 1) {
        const startOffset = 19 * 60 + b * blockMinutes;
        let used = 0;
        while (used < blockMinutes && queue.length) {
          const task = queue[0];
          const take = Math.min(task.remaining, blockMinutes - used);
          const startMin = startOffset + used;
          day.blocks.push({
            id: `${task.id}-${d}-${b}-${used}`, task_id: task.id, title: task.title, priority: task.priority,
            due_at: task.due_at, course: task.course, minutes: take, start: minsToHHMM(startMin), end: minsToHHMM(startMin + take),
            start_at: at(date, 0, startMin), end_at: at(date, 0, startMin + take), reason: `${PRIORITY[task.priority]}优先级`,
          });
          day.total_minutes += take;
          used += take;
          task.remaining -= take;
          if (task.remaining <= 0) queue.shift();
        }
      }
      // 合并相邻的同一任务时间块
      const merged = [];
      for (const block of day.blocks) {
        const prev = merged[merged.length - 1];
        if (prev && prev.task_id === block.task_id && prev.end === block.start) {
          prev.end = block.end; prev.minutes += block.minutes; prev.end_at = block.end_at;
        } else merged.push({ ...block });
      }
      day.blocks = merged;
      dayPlans.push(day);
    }
    const total = dayPlans.reduce((s, d) => s + d.total_minutes, 0);
    const unscheduled = queue.map((t) => ({ task_id: t.id, title: t.title, remaining_minutes: t.remaining, scheduled_minutes: 0 }));
    const sourceCount = openTasks().length;
    return {
      id: ++seq, title: `${safeDays}天学习计划`, start_date: `${startDay.getFullYear()}-${String(startDay.getMonth() + 1).padStart(2, '0')}-${String(startDay.getDate()).padStart(2, '0')}`,
      end_date: dayPlans[dayPlans.length - 1].date, days: safeDays, hours_per_day: safeHours,
      total_scheduled_minutes: total, task_count: sourceCount, scheduled_task_count: sourceCount - unscheduled.length,
      day_plans: dayPlans, unscheduled, warnings: [], empty: sourceCount === 0,
      note: sourceCount === 0 ? '当前没有待办任务，先添加任务后再生成计划会更有针对性。' : '', created_at: nowIso(),
    };
  }
  function withDue(task) { return decorate(task); }

  function parseTaskFromText(text) {
    let body = text.replace(/^.*?(?:任务|记一下|记下|提醒我|添加|新建)\s*[:：]?/u, '').trim();
    body = body.replace(/^(?:一个|一条|一项|个|条|项)?\s*(?:待办事项|待办任务|待办|任务|日程|提醒)?\s*[:：]?\s*/u, '').trim();
    let dueAt = null;
    let priority = 'medium';
    if (/优先级高|高优先级|非常重要|很紧急|加急/.test(body) || /优先级\s*(?:为|是)?高/.test(body)) priority = 'high';
    else if (/优先级低|低优先级|不急|不着急/.test(body)) priority = 'low';
    body = body.replace(/[，,、\s]*优先级\s*[:：]?\s*(?:为|是)?\s*[高中低][^，,。]*/u, '').replace(/[，,、\s]*(?:高优先级|中优先级|低优先级|很重要|不急)[，,、\s]*/u, '');
    const d = addDays(today, /后天/.test(body) ? 2 : /下周一/.test(body) ? 7 : /明天/.test(body) ? 1 : 0);
    if (/明天|后天|今天/.test(body)) {
      let h = 23, m = 59;
      if (/下午3点|下午三点|15[:：]00/.test(body)) { h = 15; m = 0; }
      else if (/晚上8点|晚上八点|20[:：]00/.test(body)) { h = 20; m = 0; }
      else if (/上午10点|上午十点|10[:：]00/.test(body)) { h = 10; m = 0; }
      else if (/中午12点/.test(body)) { h = 12; m = 0; }
      dueAt = at(d, h, m);
      body = body.replace(/(?:今天|明天|后天)\s*(?:上午|下午|中午|晚上|早上)?\s*(?:\d{1,2}|[一二两三四五六七八九十]+)\s*点\s*(?:半|\d{1,2}分?)?\s*(?:前|之前)?/u, '');
    } else if (/下周一/.test(body)) {
      dueAt = at(d, 10, 0);
      body = body.replace(/下周一\s*(?:上午|下午)?\s*(?:\d{1,2}|[一二两三四五六七八九十]+)\s*点\s*(?:半|\d{1,2}分?)?\s*(?:前|之前)?/u, '');
    } else {
      const timeOnly = /(?:今晚|晚上|下午|上午|中午)?\s*(?:\d{1,2})\s*点\s*(?:前|之前)?/.exec(body);
      if (timeOnly) {
        let h = Number((timeOnly[0].match(/\d{1,2}/) || ['20'])[0]);
        if (/下午|晚上|今晚/.test(timeOnly[0]) && h < 12) h += 12;
        if (h >= 0 && h < 24) dueAt = at(d, h, 0);
        body = body.replace(timeOnly[0], '');
      }
    }
    body = body.replace(/[，,\s]+$/u, '').replace(/^[，,：:\s]+/u, '').replace(/[。.!！]+$/u, '').trim();
    return { title: body || '新任务', due_at: dueAt, priority };
  }

  function formatPlanReply(plan) {
    if (plan.empty) return '你的任务清单现在还是空的，先告诉我几项任务，我再帮你排成可执行的计划。';
    const activeDays = plan.day_plans.filter((d) => d.blocks.length).length;
    return `已生成《${plan.title}》：${plan.start_date} 至 ${plan.end_date}，每天约 ${plan.hours_per_day} 小时，共排入 ${plan.total_scheduled_minutes} 分钟。\n安排思路：按截止时间和优先级排序，先做更紧急的任务，任务之间预留了休息切换时间。${activeDays} 天里已排入 ${plan.scheduled_task_count} 项任务，其余时段留白。\n完整时间块见下方计划卡；如果觉得太松或太满，可以对我说“把每天时长改成 3 小时”。`;
  }

  function weather(text) {
    const cityMatch = /([\u4e00-\u9fa5]{2,8}?)(?:明天|今天|的)?(?:天气|会下雨|气温|下雨)/u.exec(text);
    let city = cityMatch ? cityMatch[1].replace(/查一下|看看|帮我|问一下/g, '') : '';
    if (!city || ['明天', '今天', '天气', '气温'].includes(city)) city = preferences.city || '广州';
    const tomorrow = /明天/.test(text);
    return {
      city, area: city, when: tomorrow ? 'tomorrow' : 'today', label: tomorrow ? '明天' : '今天',
      date: tomorrow ? at(addDays(today, 1), 0, 0).slice(0, 10) : at(today, 0, 0).slice(0, 10),
      condition: tomorrow ? '霾' : '晴', tempC: tomorrow ? 14 : 20, feelsLikeC: tomorrow ? 14 : 19,
      minC: tomorrow ? 8 : 12, maxC: tomorrow ? 16 : 22, chanceOfRain: tomorrow ? 18 : 10,
      humidity: 53, windSpeedKmph: 6, suggestion: '天气比较适合学习与出行，学累了不妨到户外走一走。', source: 'wttr.in',
    };
  }

  function simulateChat(sessionId, message) {
    const text = String(message || '').trim();
    const actions = [];
    const suggestions = ['查看我的待办', '帮我制定 3 天学习计划', '广州明天会下雨吗？'];
    let reply = '';
    let plan = null;
    let focus = null;

    if (/^(你好|嗨|hello|hi|在吗|早上好|下午好|晚上好)/i.test(text)) {
      reply = '你好呀，我是知行，你的校园学习搭子。我可以把一句话变成待办、提醒截止时间、生成学习计划，也能查天气、存笔记和开番茄钟。\n试试对我说：“明天下午3点前提交软件工程实验报告，优先级高”。';
    } else if (/你能做什么|帮助|怎么用/.test(text)) {
      reply = '我是知行，一名“能说会做”的校园学习智能体。你可以直接吩咐我：\n· 记任务：“明天下午3点前提交实验报告，优先级高”\n· 管任务：“查看待办”“完成任务 #1”“把实验报告改到周五”\n· 排计划：“帮我制定 3 天复习计划，每天 2 小时”\n· 记笔记 / 搜笔记 / 查天气 / 开番茄钟。\n说“它”时，我会结合上一轮对话理解你指的是哪个任务。';
    } else if (/学习计划|复习计划|制定.*计划|排.*计划/.test(text)) {
      const dm = /(\d+)\s*天/.exec(text);
      const hm = /(?:每天|每日|一天)\s*(?:学习|复习)?\s*(\d+(?:\.\d+)?)\s*(?:个)?(?:小时|h)/.exec(text);
      plan = buildPlan(dm ? Number(dm[1]) : 3, hm ? Number(hm[1]) : Number(preferences.daily_hours || 2));
      reply = formatPlanReply(plan);
      if (!plan.empty) {
        const args = { days: plan.days, hours_per_day: plan.hours_per_day, focus: 'auto' };
        actions.push(action('generate_study_plan', args, { plan }));
        suggestions.splice(0, 3, '查看我的待办', '开始 25 分钟番茄钟', '把计划改成每天 3 小时');
      }
    } else if (/记笔记|记录笔记|保存笔记/.test(text)) {
      const content = text.replace(/^.*?(?:记笔记|记录笔记|保存笔记)\s*[:：]?/u, '').trim() || '课堂灵感';
      const title = content.split('\n')[0].replace(/[。.!！]+$/u, '').slice(0, 28);
      const note = { id: ++seq, title, content, tags: [], created_at: nowIso(), updated_at: nowIso() };
      notes.unshift(note);
      reply = `已收进笔记库：「${note.title}」。之后说“搜索笔记 关键词”就能找到。`;
      actions.push(action('save_note', { content }, { note }));
    } else if (/笔记/.test(text) && /搜索|搜|查|找|查看|最近/.test(text)) {
      let q = text.replace(/^.*?笔记\s*/u, '').replace(/^(搜索|查找|查|找|一下|关键词|关于)/u, '').replace(/(?:相关|的)?笔记.*$/u, '').trim();
      const found = q ? notes.filter((n) => n.title.includes(q) || n.content.includes(q) || n.tags.some((t) => t.includes(q))) : notes;
      reply = found.length ? `${q ? `找到 ${found.length} 条与「${q}」相关的笔记：` : `最近的 ${found.length} 条笔记：`}\n` + found.map((n) => `#${n.id}「${n.title}」\n${n.content.slice(0, 80)}`).join('\n\n') : `没有找到包含「${q}」的笔记。要不要换个关键词，或者先记一条？`;
      actions.push(action('search_notes', { query: q }, { notes: found, count: found.length }));
      suggestions.splice(0, 3, '记笔记：高数第三章 泰勒公式', '查看我的待办', '广州明天会下雨吗？');
    } else if (/天气|下雨|气温|温度/.test(text)) {
      const w = weather(text);
      reply = `${w.city}${w.label}天气：${w.condition}，${w.tempC}℃（体感 ${w.feelsLikeC}℃，全天 ${w.minC}~${w.maxC}℃），降水概率 ${w.chanceOfRain}%，湿度 ${w.humidity}%，风速 ${w.windSpeedKmph} km/h。\n${w.suggestion}`;
      actions.push(action('get_weather', { city: w.city, when: w.when }, { weather: w, used_default_city: false }));
      suggestions.splice(0, 3, `${w.city}明天会下雨吗`, '帮我制定 3 天复习计划', '查看我的待办');
    } else if (/番茄钟|专注|倒计时/.test(text)) {
      const mm = /(\d{1,3})\s*分钟/.exec(text);
      const minutes = mm ? Number(mm[1]) : 25;
      let task = null;
      if (/实验报告/.test(text)) task = openTasks().find((t) => t.title.includes('实验报告')) || null;
      else if (/高数|数学/.test(text)) task = openTasks().find((t) => t.title.includes('高数')) || null;
      const rec = { id: focusSeq++, minutes, status: 'running', started_at: nowIso(), ended_at: null, task: task ? decorate(task) : null };
      focusRecords.set(rec.id, rec);
      focus = rec;
      reply = `好，${minutes} 分钟专注开始${task ? `，任务是「${task.title}」` : ''}。右侧计时器已经启动，先放下手机，专心做这一件事吧。`;
      actions.push(action('start_focus', { minutes, ...(task ? { task_id: task.id } : {}) }, { focus: rec }));
      suggestions.splice(0, 3, '查看我的待办', '帮我制定 3 天学习计划', '搜索最近笔记');
    } else if (/查看.*待办|我的待办|有哪些任务|什么任务/.test(text)) {
      const list = snapshot();
      reply = list.length ? `你有 ${list.length} 项未完成任务：\n` + list.map((t, i) => `${i + 1}. #${t.id}「${t.title}」· ${t.due_info.text} · ${t.priority_label}优先级`).join('\n') : '待办清单是空的，正好轻松一下。想加任务的话，直接告诉我就行。';
      actions.push(action('list_tasks', { status: 'open' }, { tasks: list, count: list.length }));
    } else if (/已完成|完成了|标记为已完成|完成任务/.test(text)) {
      const task = openTasks().find((t) => /实验报告/.test(text) ? t.title.includes('实验报告') : /高数/.test(text) ? t.title.includes('高数') : t.id === 1);
      if (task) {
        const updated = updateTask(task.id, { status: 'completed' });
        reply = `太棒了！已完成 #${updated.id}「${updated.title}」，给它画上一个勾。\n如果还有下一项，告诉我，我们接着推进。`;
        actions.push(action('update_task', { id: task.id, status: 'completed' }, { task: withDue(updated) }));
      } else reply = '没有找到对应的未完成任务。';
    } else if (/记一下|添加|新建|提醒我|明天|后天|今晚|下周一|下午.*点|晚上.*点/.test(text)) {
      const input = parseTaskFromText(text);
      const created = addTask(input);
      const decorated = withDue(created);
      reply = `已记下 #${created.id}「${created.title}」。${created.due_at ? `\n截止时间：${fmtDue(created.due_at).text}（${PRIORITY[created.priority]}优先级）。` : '\n暂时没有截止时间，需要的话可以补充一句截止时间。'}`;
      actions.push(action('add_task', input, { task: decorated }));
      suggestions.splice(0, 3, '查看我的待办', '帮我制定 3 天学习计划', `把任务 #${created.id} 优先级改为高`);
    } else {
      reply = '这是高保真原型的模拟对话。我的强项是：记任务、管任务、排学习计划、记/搜笔记、查天气和开番茄钟。你可以点击上方的快捷示例，或换一种更明确的任务说法。';
    }

    const history = messageStore.get(sessionId) || [];
    history.push({ id: ++seq, role: 'user', content: text, created_at: nowIso() });
    history.push({ id: ++seq, role: 'assistant', content: reply, mode: 'llm', actions, created_at: nowIso() });
    messageStore.set(sessionId, history);
    return {
      sessionId, reply, mode: 'llm', actions, suggestions, plan, focus, notice: null, usage: { total_tokens: 368 },
      messageId: seq, tasks: snapshot(), stats: stats(), modeInfo,
    };
  }

  async function handleApi(pathname, searchParams, method, body) {
    if (pathname === '/api/health' && method === 'GET') {
      return { ok: true, name: '知行 · 校园学习智能体（原型）', version: '1.0.0-prototype', modeInfo, serverTime: nowIso(), tools: [] };
    }
    if (pathname === '/api/preferences' && method === 'GET') return { preferences: { ...preferences } };
    const sessionMatch = /^\/api\/session\/([A-Za-z0-9_-]{1,80})$/.exec(pathname);
    if (sessionMatch && method === 'GET') {
      const sid = sessionMatch[1];
      const messages = messageStore.get(sid) || [];
      return { sessionId: sid, messages, tasks: snapshot(), stats: stats(), modeInfo, context: {} };
    }
    if (pathname === '/api/chat' && method === 'POST') {
      return simulateChat(String(body.sessionId || 'prototype'), String(body.message || ''));
    }
    if (pathname === '/api/tasks' && method === 'GET') {
      const status = searchParams.get('status') || 'open';
      let list = tasks;
      if (status === 'open') list = tasks.filter((t) => t.status !== 'completed');
      else if (status !== 'all') list = tasks.filter((t) => t.status === status);
      return { tasks: list.map(decorate), stats: stats() };
    }
    if (pathname === '/api/tasks' && method === 'POST') {
      const created = addTask(body);
      return { status: 201, data: { task: decorate(created), tasks: snapshot(), stats: stats() } };
    }
    const taskMatch = /^\/api\/tasks\/(\d{1,9})$/.exec(pathname);
    if (taskMatch && method === 'PATCH') {
      const updated = updateTask(Number(taskMatch[1]), body);
      return { task: decorate(updated), tasks: snapshot(), stats: stats() };
    }
    if (taskMatch && method === 'DELETE') {
      const id = Number(taskMatch[1]);
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx < 0) return { status: 404, data: { error: `任务 #${id} 不存在` } };
      const [deleted] = tasks.splice(idx, 1);
      return { deleted: true, task: decorate(deleted), tasks: snapshot(), stats: stats() };
    }
    const focusMatch = /^\/api\/focus\/(\d{1,9})\/finish$/.exec(pathname);
    if (focusMatch && method === 'POST') {
      const rec = focusRecords.get(Number(focusMatch[1]));
      if (!rec) return { status: 404, data: { error: '专注记录不存在' } };
      rec.status = body.completed === false ? 'interrupted' : 'completed';
      rec.ended_at = nowIso();
      return { focus: rec };
    }
    if (pathname === '/api/notes' && method === 'GET') {
      const q = searchParams.get('query') || '';
      const list = q ? notes.filter((n) => n.title.includes(q) || n.content.includes(q)) : notes;
      return { notes: list, count: list.length };
    }
    return { status: 404, data: { error: '原型未定义该接口' } };
  }

  window.fetch = async (input, options = {}) => {
    const raw = typeof input === 'string' ? input : input.url;
    const u = new URL(raw, 'http://prototype.local');
    if (!u.pathname.startsWith('/api/')) return realFetch(input, options);
    const method = (options.method || 'GET').toUpperCase();
    let body = {};
    try { body = options.body ? JSON.parse(options.body) : {}; } catch { body = {}; }
    let out = await handleApi(u.pathname, u.searchParams, method, body);
    let status = 200;
    if (out && typeof out.status === 'number' && out.data) { status = out.status; out = out.data; }
    return new Response(JSON.stringify(out), { status, headers: { 'Content-Type': 'application/json' } });
  };

  document.addEventListener('DOMContentLoaded', () => {
    const copy = document.querySelector('.brand-copy span');
    if (copy) copy.textContent = 'PROTOTYPE · CAMPUS AGENT';
    const nav = document.querySelector('.side-nav');
    if (nav) {
      const link = document.createElement('a');
      link.href = '../admin/index.html';
      link.className = 'nav-item';
      link.style.textDecoration = 'none';
      link.innerHTML = '<span class="nav-glyph">⚙</span><span class="nav-text"><b>后台管理原型</b><small>模型、工具与数据运维</small></span>';
      nav.appendChild(link);
      const back = document.createElement('a');
      back.href = '../index.html';
      back.className = 'nav-item';
      back.style.textDecoration = 'none';
      back.innerHTML = '<span class="nav-glyph">◱</span><span class="nav-text"><b>原型导航</b><small>返回原型首页</small></span>';
      nav.appendChild(back);
    }
  });
})();
