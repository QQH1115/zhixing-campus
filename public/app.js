(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const ICON = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const CIRC = 2 * Math.PI * 52;
  const STORAGE = {
    session: 'zhixing_session_id',
    name: 'zhixing_user_name',
    focus: 'zhixing_active_focus',
  };

  const els = {
    welcome: $('#welcome'),
    messages: $('#messages'),
    chatScroll: $('#chatScroll'),
    composer: $('#composer'),
    input: $('#input'),
    sendBtn: $('#sendBtn'),
    micBtn: $('#micBtn'),
    newChatBtn: $('#newChatBtn'),
    helpBtn: $('#helpBtn'),
    navPlanBtn: $('#navPlanBtn'),
    navNotesBtn: $('#navNotesBtn'),
    noticeBar: $('#noticeBar'),
    quickAddToggle: $('#quickAddToggle'),
    quickAddForm: $('#quickAddForm'),
    quickCancel: $('#quickCancel'),
    quickTitle: $('#quickTitle'),
    quickDue: $('#quickDue'),
    quickPriority: $('#quickPriority'),
    taskList: $('#taskList'),
    taskTabs: $$('.task-tab'),
    statOpen: $('#statOpen'),
    statToday: $('#statToday'),
    statDone: $('#statDone'),
    progressFill: $('#progressFill'),
    progressTrack: $('#progressTrack'),
    progressText: $('#progressText'),
    timerCard: $('#timerCard'),
    timerArc: $('#timerArc'),
    timerTime: $('#timerTime'),
    timerTitle: $('#timerTitle'),
    timerSub: $('#timerSub'),
    timerEndBtn: $('#timerEndBtn'),
    sidebarMode: $('#sidebarMode'),
    modeLabel: $('#modeLabel'),
    toolCount: $('#toolCount'),
    composerStatusText: $('#composerStatusText'),
    dateEyebrow: $('#dateEyebrow'),
    todayChip: $('#todayChip'),
    greeting: $('#greeting'),
    dailyQuote: $('#dailyQuote'),
    toast: $('#toast'),
  };

  const state = {
    sessionId: '',
    filter: 'open',
    tasks: [],
    stats: { open: 0, completed: 0, overdue: 0, due_today: 0, total: 0 },
    modeInfo: null,
    messages: [],
    sending: false,
    quickOpen: false,
    focus: null,
    focusTimer: null,
    focusStopping: false,
    recognition: null,
    listening: false,
    composing: false,
    userName: '同学',
    toastTimer: null,
  };

  const QUOTES = [
    '把大目标拆成今天能完成的一小步。',
    '不必一下子走很远，先让今天比昨天前进一步。',
    '专注不是把时间拉长，而是把一件事做深。',
    '记下来，是给未来的自己留一盏灯。',
    '完成比完美更接近进步。',
    '把“等会儿”换成“现在开始 25 分钟”。',
    '每一次认真投入，都在悄悄改变结果。',
    '先做最重要的一件事，其他的会跟着清晰起来。',
  ];

  // ------------------------------------------------------------------ utils

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* 隐私模式可能禁用本地存储，不影响对话 */ }
  }

  function storageRemove(key) {
    try { window.localStorage.removeItem(key); } catch { /* ignore */ }
  }

  function makeSessionId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function getShanghaiClock(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
    const year = get('year'); const month = get('month'); const day = get('day');
    const hour = get('hour'); const minute = get('minute');
    const weekdayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][weekdayIndex];
    return { year, month, day, hour, minute, weekday, weekdayIndex };
  }

  function formatDateKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!m) return key || '';
    return `${Number(m[2])}月${Number(m[3])}日`;
  }

  function autoGrow() {
    els.input.style.height = 'auto';
    const next = Math.min(els.input.scrollHeight, 132);
    els.input.style.height = `${next}px`;
  }

  function scrollToBottom(smooth = true) {
    requestAnimationFrame(() => {
      els.chatScroll.scrollTo({ top: els.chatScroll.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  async function api(path, options = {}) {
    const opts = { ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } };
    let response;
    try {
      response = await fetch(path, opts);
    } catch {
      throw new Error('无法连接到本地服务');
    }
    const text = await response.text();
    let data = {};
    if (text) {
      try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 200) }; }
    }
    if (!response.ok) {
      const error = new Error(data.error || `请求失败（${response.status}）`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function showToast(message, duration = 3200) {
    window.clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('show');
    state.toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), duration);
  }

  function showNotice(message) {
    if (!message) {
      els.noticeBar.hidden = true;
      els.noticeBar.textContent = '';
      return;
    }
    els.noticeBar.textContent = message;
    els.noticeBar.hidden = false;
  }

  // ------------------------------------------------------------------ header / quote

  function updateDateUI() {
    const c = getShanghaiClock();
    els.dateEyebrow.textContent = `${c.year}年${c.month}月${c.day}日 · ${c.weekday}`;
    els.todayChip.textContent = `${c.month}月${c.day}日 ${c.weekday}`;
    let greeting = '你好';
    if (c.hour >= 5 && c.hour < 11) greeting = '早上好';
    else if (c.hour >= 11 && c.hour < 13) greeting = '中午好';
    else if (c.hour >= 13 && c.hour < 18) greeting = '下午好';
    else if (c.hour >= 18 && c.hour < 23) greeting = '晚上好';
    else greeting = '夜深了';
    els.greeting.innerHTML = `${greeting}，<span>${escapeHtml(state.userName)}</span><i>。</i>`;
    const start = Date.UTC(c.year, 0, 1);
    const dayOfYear = Math.floor((Date.UTC(c.year, c.month - 1, c.day) - start) / 86400000);
    els.dailyQuote.textContent = QUOTES[dayOfYear % QUOTES.length];
  }

  function applyModeInfo(info) {
    if (!info) return;
    state.modeInfo = info;
    const isLlm = info.mode === 'llm';
    els.modeLabel.textContent = isLlm ? `云端模型 · ${info.model || '已连接'}` : '本地规划引擎 · 已就绪';
    els.sidebarMode.dataset.mode = isLlm ? 'llm' : 'local';
    els.toolCount.textContent = String(info.tools ?? '–');
    els.composerStatusText.textContent = `${isLlm ? `云端模型 +` : '本地规划 +'} ${info.tools ?? '–'} 个工具在线`;
  }

  function applyOfflineMode() {
    els.modeLabel.textContent = '服务未连接';
    els.sidebarMode.dataset.mode = 'loading';
    els.composerStatusText.textContent = '请确认本地服务已启动';
  }

  // ------------------------------------------------------------------ rendering: messages

  function renderActionTrace(actions) {
    if (!Array.isArray(actions) || !actions.length) return '';
    const rows = actions.map((action) => {
      const ok = action.ok !== false;
      return `<li class="trace-step ${ok ? 'ok' : 'fail'}">
        <span class="step-icon">${ok ? ICON('check') : '!'}</span>
        <span class="step-label">${escapeHtml(action.label || action.tool || '工具')}</span>
        <span class="step-summary">${escapeHtml(action.summary || action.error || '')}</span>
      </li>`;
    }).join('');
    return `<div class="action-trace">
      <div class="trace-head">${ICON('sparkle')}<span>执行轨迹 · TOOL CALLS</span><span class="trace-count">${actions.length} 步</span></div>
      <ol class="trace-list">${rows}</ol>
    </div>`;
  }

  function renderPlanCard(plan) {
    if (!plan || plan.empty || !Array.isArray(plan.day_plans)) return '';
    const daysHtml = plan.day_plans.map((day) => {
      const blocks = (day.blocks || []).map((block) => `
        <div class="plan-block priority-${escapeHtml(block.priority || 'medium')}" title="${escapeHtml(block.reason || '')}">
          <div class="plan-block-time">${escapeHtml(block.start)}<br>–${escapeHtml(block.end)}</div>
          <div class="plan-block-task">
            <strong>${escapeHtml(block.title)}</strong>
            <small>${escapeHtml(block.minutes)} 分钟${block.course ? ` · ${escapeHtml(block.course)}` : ''}</small>
          </div>
        </div>`).join('');
      return `<div class="plan-day ${blocks ? '' : 'empty'}">
        <div class="plan-day-head"><b>${escapeHtml(day.shortLabel || formatDateKey(day.date))}</b><span>${escapeHtml(day.weekday || '')}</span></div>
        ${blocks || '<p class="plan-rest">留白 · 休息或自由安排</p>'}
      </div>`;
    }).join('');
    const warnings = (plan.warnings || []).map((w) => escapeHtml(w)).join('<br>');
    return `<section class="result-card plan-card">
      <div class="plan-head">
        <div>
          <p class="card-kicker">STUDY PLAN · 学习计划</p>
          <h4>${escapeHtml(plan.title || '学习计划')}</h4>
          <p>${escapeHtml(formatDateKey(plan.start_date))} — ${escapeHtml(formatDateKey(plan.end_date))} · 每天约 ${escapeHtml(plan.hours_per_day)} 小时</p>
        </div>
        <div class="plan-totals">
          <div class="plan-total"><b>${escapeHtml(plan.days)}</b><span>天</span></div>
          <div class="plan-total"><b>${escapeHtml(plan.scheduled_task_count ?? plan.task_count ?? 0)}</b><span>项任务</span></div>
          <div class="plan-total"><b>${escapeHtml(plan.total_scheduled_minutes ?? 0)}</b><span>分钟</span></div>
        </div>
      </div>
      <div class="plan-days">${daysHtml}</div>
      ${warnings ? `<p class="plan-foot">${warnings}</p>` : ''}
    </section>`;
  }

  function renderWeatherCard(weather) {
    if (!weather) return '';
    return `<div class="weather-card">
      <div class="weather-temp">${escapeHtml(weather.tempC)}°</div>
      <div class="weather-main">
        <b>${escapeHtml(weather.city)} · ${escapeHtml(weather.label)} · ${escapeHtml(weather.condition)}</b>
        <span>体感 ${escapeHtml(weather.feelsLikeC)}℃ · 全天 ${escapeHtml(weather.minC)}~${escapeHtml(weather.maxC)}℃</span>
      </div>
      <div class="weather-facts">
        <span class="weather-fact">${ICON('cloud')}降水 ${escapeHtml(weather.chanceOfRain)}%</span>
        <span class="weather-fact">${ICON('wind')}${escapeHtml(weather.windSpeedKmph)} km/h</span>
      </div>
    </div>`;
  }

  function assistantExtras(actions) {
    const list = Array.isArray(actions) ? actions : [];
    const planAction = [...list].reverse().find((a) => a.tool === 'generate_study_plan' && a.ok && a.data?.plan);
    const weatherAction = [...list].reverse().find((a) => a.tool === 'get_weather' && a.ok && a.data?.weather);
    return {
      plan: planAction?.data?.plan || null,
      weather: weatherAction?.data?.weather || null,
    };
  }

  function modeLabelOf(mode) {
    if (mode === 'llm') return { text: '云端思考 · Function Calling', cls: 'llm' };
    if (mode === 'llm-error') return { text: '云端中断 · 已保留操作', cls: 'error' };
    if (mode === 'local-fallback') return { text: '本地兜底 · 自动降级', cls: '' };
    if (mode === 'error') return { text: '连接异常', cls: 'error' };
    return { text: '本地规划 · 规则引擎', cls: '' };
  }

  function buildAssistantElement(data, { followups = null } = {}) {
    const actions = Array.isArray(data.actions) ? data.actions : [];
    const extras = assistantExtras(actions);
    const plan = data.plan || extras.plan;
    const weather = extras.weather;
    const mode = data.mode || 'local';
    const modeTag = modeLabelOf(mode);
    const cardHtml = `${plan ? renderPlanCard(plan) : ''}${weather ? renderWeatherCard(weather) : ''}`;
    const traceHtml = renderActionTrace(actions);
    const noticeHtml = data.notice ? `<div class="assistant-notice">${escapeHtml(data.notice)}</div>` : '';
    const followHtml = Array.isArray(followups) && followups.length
      ? `<div class="followups">${followups.map((s) => `<button class="followup-btn" type="button" data-prompt="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}</div>`
      : '';
    const wrapper = document.createElement('div');
    wrapper.className = 'message assistant';
    wrapper.innerHTML = `
      <div class="assistant-avatar" aria-hidden="true">知</div>
      <div class="assistant-body">
        <div class="assistant-head">
          <span class="assistant-name">知行</span>
          <span class="mode-tag ${modeTag.cls}">${escapeHtml(modeTag.text)}</span>
          <button class="speak-btn" type="button" title="朗读这条回复" aria-label="朗读这条回复">${ICON('volume')}<span>朗读</span></button>
        </div>
        ${traceHtml}
        <div class="assistant-bubble ${cardHtml ? 'with-card' : ''}">
          <div class="assistant-text">${escapeHtml(data.reply || '')}</div>
          ${cardHtml}
        </div>
        ${noticeHtml}
        ${followHtml}
      </div>`;
    return wrapper;
  }

  function appendUserMessage(text) {
    const node = document.createElement('div');
    node.className = 'message user';
    node.innerHTML = `<div class="user-bubble">${escapeHtml(text)}</div>`;
    els.messages.appendChild(node);
    return node;
  }

  function appendAssistantMessage(data, options = {}) {
    const node = buildAssistantElement(data, options);
    els.messages.appendChild(node);
    scrollToBottom();
    return node;
  }

  function renderMessages() {
    els.messages.innerHTML = '';
    if (!state.messages.length) {
      els.welcome.hidden = false;
      return;
    }
    els.welcome.hidden = true;
    for (const message of state.messages) {
      if (message.role === 'user') {
        appendUserMessage(message.content);
      } else {
        appendAssistantMessage({
          reply: message.content,
          actions: message.actions || [],
          mode: message.mode,
        });
      }
    }
    requestAnimationFrame(() => { els.chatScroll.scrollTop = els.chatScroll.scrollHeight; });
  }

  function showTyping() {
    removeTyping();
    const node = document.createElement('div');
    node.className = 'message assistant typing-message';
    node.id = 'typingMessage';
    node.innerHTML = `
      <div class="assistant-avatar" aria-hidden="true">知</div>
      <div class="assistant-body">
        <div class="assistant-head"><span class="assistant-name">知行</span><span class="mode-tag">正在行动</span></div>
        <div class="typing-bubble"><span class="typing-dots"><span></span><span></span><span></span></span><span>正在理解意图、调用工具…</span></div>
      </div>`;
    els.messages.appendChild(node);
    scrollToBottom();
  }

  function removeTyping() {
    const existing = $('#typingMessage');
    if (existing) existing.remove();
  }

  // ------------------------------------------------------------------ rendering: dashboard

  function priorityName(priority) {
    return { high: '高', medium: '中', low: '低' }[priority] || '中';
  }

  function renderStats() {
    const stats = state.stats || {};
    const open = Number(stats.open) || 0;
    const completed = Number(stats.completed) || 0;
    const total = Number(stats.total) || open + completed;
    const dueToday = Number(stats.due_today) || 0;
    const overdue = Number(stats.overdue) || 0;
    els.statOpen.textContent = String(open);
    els.statToday.textContent = String(dueToday);
    els.statDone.textContent = String(completed);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    els.progressFill.style.width = `${pct}%`;
    els.progressTrack.setAttribute('aria-valuenow', String(pct));
    let text;
    if (total === 0) text = '今天还没有任务，告诉我你想完成什么。';
    else if (open === 0) text = '全部清空！给认真推进的自己一点掌声。';
    else if (overdue > 0) text = `有 ${overdue} 项已经超过截止时间，先从最紧急的一项开始吧。`;
    else if (dueToday > 0) text = `今天还有 ${dueToday} 项到期，专注完成一件是一件。`;
    else text = `已完成 ${completed} / ${total} 项，把下一步留给最重要的事。`;
    els.progressText.textContent = text;
  }

  function taskItemHtml(task) {
    const done = task.status === 'completed';
    const due = task.due_info || { text: '未设截止', tone: 'none' };
    const tone = due.tone || 'none';
    const overdueTag = tone === 'overdue' && !done ? ' · 已逾期' : '';
    const meta = [
      `<span class="meta-chip due-${escapeHtml(tone)}">${ICON('clock')}${escapeHtml(due.text)}${overdueTag}</span>`,
      `<span class="meta-chip prio-${escapeHtml(task.priority)}">${escapeHtml(priorityName(task.priority))}优先级</span>`,
      task.course ? `<span class="meta-chip course">${ICON('book')}${escapeHtml(task.course)}</span>` : '',
    ].join('');
    return `<article class="task-item ${done ? 'done' : ''} priority-${escapeHtml(task.priority)}" data-id="${escapeHtml(task.id)}">
      <button class="task-check" type="button" data-action="toggle" data-id="${escapeHtml(task.id)}" aria-pressed="${done}" aria-label="${done ? '恢复为待办' : '完成任务'}：${escapeHtml(task.title)}" title="${done ? '恢复为待办' : '标记完成'}">${ICON('check')}</button>
      <div class="task-main">
        <h4>${escapeHtml(task.title)}</h4>
        <div class="task-meta">${meta}</div>
      </div>
      <button class="task-delete" type="button" data-action="delete" data-id="${escapeHtml(task.id)}" aria-label="删除任务：${escapeHtml(task.title)}" title="删除任务">${ICON('trash')}</button>
    </article>`;
  }

  function renderTasks() {
    if (!state.tasks.length) {
      const completedView = state.filter === 'completed';
      els.taskList.innerHTML = `<div class="task-empty">
        <span class="empty-mark">${completedView ? ICON('check') : ICON('book')}</span>
        <b>${completedView ? '还没有完成记录' : '清单暂时是空的'}</b>
        <span>${completedView ? '每完成一项，它都会安静地躺在这里。' : '把第一件想做的事告诉我，<br>比如“帮我记一下：明天下午3点前提交实验报告”。'}</span>
      </div>`;
      return;
    }
    els.taskList.innerHTML = state.tasks.map(taskItemHtml).join('');
  }

  async function refreshTasks() {
    try {
      const data = await api(`/api/tasks?status=${encodeURIComponent(state.filter)}&limit=100`);
      state.tasks = data.tasks || [];
      state.stats = data.stats || state.stats;
      renderTasks();
      renderStats();
    } catch (error) {
      showToast(`刷新看板失败：${error.message}`);
    }
  }

  function setTaskTabs() {
    for (const button of els.taskTabs) {
      const active = button.dataset.filter === state.filter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    }
  }

  async function toggleTask(id, currentlyDone) {
    try {
      const nextStatus = currentlyDone ? 'todo' : 'completed';
      await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      showToast(nextStatus === 'completed' ? '太棒了，又完成一项 ✓' : '已恢复为待办');
      await refreshTasks();
    } catch (error) {
      showToast(`操作失败：${error.message}`);
    }
  }

  async function deleteTask(id) {
    const task = state.tasks.find((t) => String(t.id) === String(id));
    const title = task?.title || `任务 #${id}`;
    if (!window.confirm(`确定要删除「${title}」吗？\n删除后不会出现在后续的学习计划里。`)) return;
    try {
      await api(`/api/tasks/${id}`, { method: 'DELETE' });
      showToast(`已删除「${title}」`);
      await refreshTasks();
    } catch (error) {
      showToast(`删除失败：${error.message}`);
    }
  }

  function setQuickAdd(open) {
    state.quickOpen = Boolean(open);
    els.quickAddForm.hidden = !state.quickOpen;
    els.quickAddToggle.setAttribute('aria-expanded', String(state.quickOpen));
    if (state.quickOpen) window.setTimeout(() => els.quickTitle.focus(), 60);
  }

  async function submitQuickAdd(event) {
    event.preventDefault();
    const title = els.quickTitle.value.trim();
    if (!title) { els.quickTitle.focus(); return; }
    const payload = { title, priority: els.quickPriority.value };
    if (els.quickDue.value) {
      const due = new Date(els.quickDue.value);
      if (Number.isNaN(due.getTime())) { showToast('截止时间格式不正确'); return; }
      payload.due_at = due.toISOString();
    }
    try {
      await api('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
      els.quickAddForm.reset();
      setQuickAdd(false);
      showToast(`已添加「${title}」`);
      if (state.filter !== 'open') {
        state.filter = 'open';
        setTaskTabs();
      }
      await refreshTasks();
    } catch (error) {
      showToast(`添加失败：${error.message}`);
    }
  }

  // ------------------------------------------------------------------ focus timer

  function resetTimerUI() {
    els.timerCard.classList.remove('running');
    els.timerTime.textContent = '25:00';
    els.timerArc.style.strokeDashoffset = String(CIRC);
    els.timerTitle.textContent = '给一件事，25 分钟';
    els.timerSub.textContent = '说“开始 25 分钟番茄钟”就能启动。';
    els.timerEndBtn.hidden = true;
  }

  function persistFocus() {
    if (state.focus) storageSet(STORAGE.focus, JSON.stringify(state.focus));
    else storageRemove(STORAGE.focus);
  }

  function tickFocus() {
    if (!state.focus) return;
    const total = state.focus.minutes * 60000;
    const remain = Math.max(0, total - (Date.now() - state.focus.startedMs));
    const mm = Math.floor(remain / 60000);
    const ss = Math.floor((remain % 60000) / 1000);
    els.timerTime.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    const progress = Math.min(1, Math.max(0, 1 - remain / total));
    els.timerArc.style.strokeDashoffset = String(CIRC * (1 - progress));
    if (remain <= 0) stopFocus(true);
  }

  function startFocus(focus) {
    if (!focus) return;
    const startedMs = Date.parse(focus.started_at || '') || Date.now();
    state.focus = {
      id: focus.id,
      minutes: Math.max(1, Number(focus.minutes) || 25),
      started_at: new Date(startedMs).toISOString(),
      startedMs,
      task: focus.task || null,
    };
    persistFocus();
    els.timerCard.classList.add('running');
    els.timerEndBtn.hidden = false;
    els.timerTitle.textContent = state.focus.task?.title || '专注时间';
    els.timerSub.textContent = `${state.focus.minutes} 分钟专注进行中 · 只做这一件事`;
    window.clearInterval(state.focusTimer);
    state.focusTimer = window.setInterval(tickFocus, 500);
    tickFocus();
  }

  async function stopFocus(completed) {
    if (!state.focus || state.focusStopping) return;
    state.focusStopping = true;
    const finished = state.focus;
    window.clearInterval(state.focusTimer);
    state.focusTimer = null;
    state.focus = null;
    persistFocus();
    resetTimerUI();
    try {
      await api(`/api/focus/${finished.id}/finish`, { method: 'POST', body: JSON.stringify({ completed: Boolean(completed) }) });
      if (completed) showToast(`专注完成！${finished.minutes} 分钟，做得很好。`, 4500);
      else showToast('本次专注已结束，休息一下再继续。');
    } catch (error) {
      showToast(`结束专注同步失败：${error.message}`);
    } finally {
      state.focusStopping = false;
    }
  }

  function restoreFocus() {
    const raw = storageGet(STORAGE.focus);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      if (!saved?.id || !saved?.minutes || !saved?.startedMs) return;
      const elapsed = Date.now() - saved.startedMs;
      if (elapsed > saved.minutes * 60000 + 6 * 3600000) {
        storageRemove(STORAGE.focus);
        return;
      }
      startFocus(saved);
    } catch {
      storageRemove(STORAGE.focus);
    }
  }

  // ------------------------------------------------------------------ sending

  function setSending(sending) {
    state.sending = sending;
    els.sendBtn.disabled = sending;
    const label = els.sendBtn.querySelector('span');
    if (label) label.textContent = sending ? '处理中' : '发送';
    els.composer.setAttribute('aria-busy', String(sending));
  }

  async function sendMessage(rawText) {
    const text = String(rawText ?? '').trim();
    if (!text || state.sending) return;
    setSending(true);
    hideWelcome();
    appendUserMessage(text);
    els.input.value = '';
    autoGrow();
    showTyping();
    showNotice('');

    try {
      const response = await api('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ sessionId: state.sessionId, message: text }),
      });
      removeTyping();
      state.stats = response.stats || state.stats;
      if (state.filter === 'open') state.tasks = response.tasks || [];
      if (response.modeInfo) applyModeInfo(response.modeInfo);
      renderStats();
      if (state.filter === 'open') renderTasks();
      else await refreshTasks();

      appendAssistantMessage(response, { followups: response.suggestions || [] });
      if (response.notice) showNotice(response.notice);
      if (response.focus) startFocus(response.focus);

      const nameAction = (response.actions || []).find((a) => a.tool === 'set_preference' && a.ok && a.data?.preference?.key === 'name');
      if (nameAction) {
        state.userName = nameAction.data.preference.value;
        storageSet(STORAGE.name, state.userName);
        updateDateUI();
      }
    } catch (error) {
      removeTyping();
      appendAssistantMessage({
        reply: `抱歉，这一步没有走通：${error.message}。请确认本地服务仍在运行，稍后再试一次。`,
        actions: [],
        mode: 'error',
      });
      showNotice('请求失败：请确认知行服务已启动，然后重试。');
      showToast('请求失败，请稍后重试');
    } finally {
      setSending(false);
      els.input.focus();
    }
  }

  function hideWelcome() {
    els.welcome.hidden = true;
  }

  function newChat() {
    if (state.sending) return;
    state.sessionId = makeSessionId();
    storageSet(STORAGE.session, state.sessionId);
    state.messages = [];
    els.messages.innerHTML = '';
    els.welcome.hidden = false;
    showNotice('');
    els.chatScroll.scrollTop = 0;
    els.input.value = '';
    autoGrow();
    showToast('已开启一段新对话');
    els.input.focus();
  }

  // ------------------------------------------------------------------ voice

  function setupSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      els.micBtn.hidden = true;
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'zh-CN';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onstart = () => {
      state.listening = true;
      els.micBtn.classList.add('listening');
      els.micBtn.title = '正在听…点击停止';
      showToast('正在听，请说话…', 1800);
    };
    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) transcript += event.results[i][0].transcript;
      els.input.value = transcript.trim();
      autoGrow();
      els.input.focus();
      showToast('语音已识别，可编辑后发送');
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') {
        showToast(event.error === 'not-allowed' ? '麦克风权限未开启，请在浏览器中允许后重试。' : '语音识别没有成功，请再试一次。');
      }
    };
    recognition.onend = () => {
      state.listening = false;
      els.micBtn.classList.remove('listening');
      els.micBtn.title = '语音输入';
    };
    state.recognition = recognition;
  }

  function toggleListening() {
    if (!state.recognition) {
      showToast('当前浏览器不支持语音输入，请使用新版 Edge 或 Chrome。');
      return;
    }
    if (state.listening) {
      state.recognition.stop();
      return;
    }
    try { state.recognition.start(); } catch { showToast('语音识别正在启动，请稍候…'); }
  }

  function speakText(text, button) {
    if (!('speechSynthesis' in window)) {
      showToast('当前浏览器不支持语音朗读');
      return;
    }
    const synth = window.speechSynthesis;
    if (synth.speaking && button.dataset.speaking === '1') {
      synth.cancel();
      button.dataset.speaking = '0';
      button.querySelector('span').textContent = '朗读';
      return;
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 1.04;
    utterance.onend = () => {
      button.dataset.speaking = '0';
      const label = button.querySelector('span');
      if (label) label.textContent = '朗读';
    };
    button.dataset.speaking = '1';
    button.querySelector('span').textContent = '停止';
    synth.speak(utterance);
  }

  // ------------------------------------------------------------------ data loading & init

  async function loadHealth() {
    try {
      const health = await api('/api/health');
      applyModeInfo(health.modeInfo);
    } catch {
      applyOfflineMode();
    }
  }

  async function loadPreferences() {
    try {
      const data = await api('/api/preferences');
      if (data.preferences?.name) {
        state.userName = data.preferences.name;
        storageSet(STORAGE.name, state.userName);
        updateDateUI();
      }
    } catch { /* 偏好读取失败不阻塞页面 */ }
  }

  async function loadSession() {
    try {
      const data = await api(`/api/session/${encodeURIComponent(state.sessionId)}`);
      state.messages = data.messages || [];
      state.tasks = data.tasks || [];
      state.stats = data.stats || state.stats;
      if (data.modeInfo) applyModeInfo(data.modeInfo);
      setTaskTabs();
      renderMessages();
      renderStats();
      renderTasks();
    } catch (error) {
      applyOfflineMode();
      showNotice('暂时没有连接到知行服务。请确认已运行 npm start，然后刷新页面。');
      els.welcome.hidden = false;
      renderStats();
      renderTasks();
    }
  }

  function bindEvents() {
    els.composer.addEventListener('submit', (event) => {
      event.preventDefault();
      sendMessage(els.input.value);
    });

    els.input.addEventListener('input', autoGrow);
    els.input.addEventListener('compositionstart', () => { state.composing = true; });
    els.input.addEventListener('compositionend', () => { state.composing = false; });
    els.input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !state.composing) {
        event.preventDefault();
        sendMessage(els.input.value);
      }
    });

    els.newChatBtn.addEventListener('click', newChat);
    els.helpBtn.addEventListener('click', () => sendMessage('你能做什么？'));
    els.navPlanBtn.addEventListener('click', () => sendMessage('帮我制定 3 天学习计划，每天 2 小时'));
    els.navNotesBtn.addEventListener('click', () => sendMessage('查看最近的笔记'));
    els.micBtn.addEventListener('click', toggleListening);

    document.addEventListener('click', (event) => {
      const promptButton = event.target.closest('[data-prompt]');
      if (promptButton && promptButton.dataset.prompt) {
        sendMessage(promptButton.dataset.prompt);
        return;
      }
      const speakButton = event.target.closest('.speak-btn');
      if (speakButton) {
        const textNode = speakButton.closest('.message.assistant')?.querySelector('.assistant-text');
        if (textNode) speakText(textNode.innerText || textNode.textContent || '', speakButton);
      }
    });

    els.quickAddToggle.addEventListener('click', () => setQuickAdd(!state.quickOpen));
    els.quickCancel.addEventListener('click', () => setQuickAdd(false));
    els.quickAddForm.addEventListener('submit', submitQuickAdd);

    els.taskList.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const id = button.dataset.id;
      const task = state.tasks.find((t) => String(t.id) === String(id));
      if (button.dataset.action === 'toggle') toggleTask(id, task?.status === 'completed');
      else if (button.dataset.action === 'delete') deleteTask(id);
    });

    for (const tab of els.taskTabs) {
      tab.addEventListener('click', () => {
        if (state.sending) return;
        state.filter = tab.dataset.filter;
        setTaskTabs();
        refreshTasks();
      });
    }

    els.timerEndBtn.addEventListener('click', () => stopFocus(false));

    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        els.input.focus();
      }
      if (event.key === 'Escape' && state.quickOpen) setQuickAdd(false);
    });
  }

  async function init() {
    state.sessionId = storageGet(STORAGE.session) || makeSessionId();
    storageSet(STORAGE.session, state.sessionId);
    const savedName = storageGet(STORAGE.name);
    if (savedName) state.userName = savedName;
    updateDateUI();
    bindEvents();
    setupSpeechRecognition();
    window.setInterval(updateDateUI, 60000);
    await Promise.allSettled([loadHealth(), loadPreferences(), loadSession()]);
    restoreFocus();
    els.input.focus({ preventScroll: true });
  }

  init();
})();
