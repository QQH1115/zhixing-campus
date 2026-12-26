(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const titles = {
    overview: ['运营概览', '本地实例的模型、工具与数据健康状态一览。'],
    model: ['模型与密钥', '在本地规划引擎与云端大模型之间切换，并管理 OpenAI 兼容接口配置。'],
    tools: ['MCP 工具', '13 个业务工具的参数校验、权限类别与启用开关。'],
    backup: ['数据与备份', '管理本地 SQLite 数据文件与可恢复快照。'],
    logs: ['调用日志', '查看会话、工具调用与降级记录的脱敏摘要。'],
    settings: ['系统设置', '默认偏好、对话展示与降级策略。'],
  };
  const toast = $('#toast');
  let toastTimer = null;
  function showToast(message, ms = 2600) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimer = setTimeout(() => toast.classList.remove('show'), ms);
  }
  function switchView(view) {
    $$('.admin-nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    $$('.view-panel').forEach((p) => { p.hidden = p.dataset.view !== view; });
    const [h, sub] = titles[view] || titles.overview;
    $('#pageTitle').textContent = h;
    $('#pageSub').textContent = sub;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $$('.admin-nav-item').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
  $$('[data-goto]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.goto)));
  $('#refreshBtn').addEventListener('click', () => showToast('数据已刷新 · 原型演示数据未发生变化'));

  function updateClock() {
    const d = new Date();
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    $('#clock').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${wd} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  updateClock();
  setInterval(updateClock, 30000);

  // 通用开关
  document.addEventListener('click', (event) => {
    const sw = event.target.closest('.switch');
    if (sw) {
      const on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', String(on));
      if (sw.closest('#toolTable')) updateEnabledToolCount();
      else showToast(on ? '已开启（原型演示）' : '已关闭（原型演示）');
    }
  });

  // 模型模式
  $$('.mode-card').forEach((card) => card.addEventListener('click', () => {
    $$('.mode-card').forEach((c) => c.classList.toggle('selected', c === card));
    const cloud = card.dataset.mode === 'cloud';
    $('#cloudStatus').textContent = cloud ? '已启用' : '未启用';
    $('#cloudStatus').classList.toggle('ok', cloud);
    ['baseUrl', 'modelName', 'apiKey', 'provider', 'saveModel'].forEach((id) => { $('#' + id).disabled = !cloud; });
    showToast(cloud ? '已选择云端大模型模式' : '已切换到本地规划引擎（零 Key、离线可用）');
  }));
  $('#provider').addEventListener('change', (e) => {
    const v = e.target.value;
    const preset = {
      'OpenAI': ['https://api.openai.com/v1', 'gpt-4o-mini'],
      '通义千问 DashScope': ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus'],
      'Kimi / Moonshot': ['https://api.moonshot.cn/v1', 'moonshot-v1-8k'],
      'Ollama（本地模型）': ['http://127.0.0.1:11434/v1', 'qwen2.5:7b'],
    }[v];
    if (preset) { $('#baseUrl').value = preset[0]; $('#modelName').value = preset[1]; }
  });
  $('#toggleKey').addEventListener('click', () => {
    const input = $('#apiKey');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('#toggleKey').textContent = input.type === 'password' ? '显示' : '隐藏';
  });
  $('#saveModel').addEventListener('click', () => {
    const hint = $('#modelHint');
    hint.textContent = '已保存 · 连接测试成功（原型演示）';
    hint.style.color = 'var(--teal)';
    showToast('模型配置已保存并测试通过（原型演示，不发送真实请求）');
  });
  $('#timeoutRange').addEventListener('input', (e) => { $('#timeoutVal').textContent = `${e.target.value} s`; });
  $('#stepsRange').addEventListener('input', (e) => { $('#stepsVal').textContent = `${e.target.value} 轮`; });

  // MCP 工具筛选与计数
  function updateEnabledToolCount() {
    $('#enabledToolCount').textContent = String($$('#toolTable .switch.on').length);
  }
  $$('#toolFilters .filter').forEach((btn) => btn.addEventListener('click', () => {
    $$('#toolFilters .filter').forEach((b) => b.classList.toggle('active', b === btn));
    const f = btn.dataset.toolFilter;
    $$('#toolTable tbody tr').forEach((tr) => { tr.hidden = f !== 'all' && tr.dataset.cat !== f; });
  }));
  updateEnabledToolCount();

  // 备份
  $('#createBackup').addEventListener('click', () => {
    const tr = document.createElement('tr');
    const d = new Date();
    const time = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    tr.innerHTML = `<td>${time}</td><td>手动备份</td><td>52 KB</td><td><span class="status-pill ok">成功</span></td><td><button class="row-link" type="button">恢复</button></td>`;
    const tbody = $('#backupTable tbody');
    tbody.insertBefore(tr, tbody.firstChild);
    showToast('已创建本地快照（原型演示，不会写入磁盘）');
  });
  $('#backupTable').addEventListener('click', (e) => {
    if (e.target.closest('.row-link')) {
      if (window.confirm('恢复备份会覆盖当前本地数据。原型演示不会修改真实数据，继续演示恢复流程吗？')) showToast('已演示恢复流程：真实系统需二次确认并先创建当前快照');
    }
  });

  // 日志筛选
  function filterLogs() {
    const mode = $('#logMode').value;
    const status = $('#logStatus').value;
    const q = $('#logSearch').value.trim().toLowerCase();
    $$('#logTable tbody tr').forEach((tr) => {
      const ok = (!mode || tr.dataset.mode === mode) && (!status || tr.dataset.status === status) && (!q || tr.innerText.toLowerCase().includes(q));
      tr.hidden = !ok;
    });
  }
  ['#logMode', '#logStatus', '#logSearch'].forEach((s) => $(s).addEventListener(s === '#logSearch' ? 'input' : 'change', filterLogs));
  $('#exportLog').addEventListener('click', () => showToast('已生成脱敏日志导出（原型演示）：会话短 ID、工具名、耗时、状态、摘要'));

  // 设置
  $('#saveSettings').addEventListener('click', () => {
    const hint = $('#settingsHint');
    hint.textContent = `已保存（原型演示）· 称呼：${$('#userName').value || '同学'} · 常用城市：${$('#defaultCity').value || '广州'}`;
    hint.style.color = 'var(--teal)';
    showToast('默认偏好已保存（原型演示）');
  });
})();
