import { getShanghaiParts } from './calendar.js';
import { toAction } from './action-format.js';

function buildSystemPrompt({ now, context = {}, preferences = {} }) {
  const p = getShanghaiParts(now);
  const contextLines = [];
  if (context.last_task_id) contextLines.push(`last_task_id=${context.last_task_id}（用户说“它/这个任务/刚才那个”时优先指它）`);
  if (context.last_plan_id) contextLines.push(`last_plan_id=${context.last_plan_id}`);
  const prefEntries = Object.entries(preferences);
  return [
    '你是「知行」，一名“能说会做”的校园学习智能体，擅长把自然语言变成可执行的学习行动。',
    `当前北京时间：${p.year}年${p.month}月${p.day}日 ${p.weekdayName} ${p.timeText}（Asia/Shanghai，UTC+8）。当前 UTC 时间：${now.toISOString()}。`,
    '',
    '【工作原则】',
    '1. 先理解意图。凡是查询或改变任务、计划、笔记、天气、专注计时、长期偏好的请求，都必须调用提供的 MCP 工具；绝不能只凭文字声称“已完成”。',
    '2. 只能依据工具返回的数据回答，不要编造任务编号、截止时间、天气或笔记内容。',
    '3. 时间一律按北京时间理解，再转换成 ISO 8601 UTC 传给工具。例如：北京时间 2026-12-22 15:00 = 2026-12-22T07:00:00.000Z。用户没有说年份时按当前年份推断；若月日已过去则取下一年。',
    '4. 指代消解：用户说“它、这个任务、刚才那个”时，结合对话历史和当前上下文 last_task_id 确定对象。',
    '5. 任务定位：用户给了编号就用编号；否则先 list_tasks，再按标题匹配，找出最合适的任务编号后操作。匹配到多项或无法确定时，先向用户确认，不要擅自选择。',
    '6. 删除任务只在用户明确要求删除时调用 delete_task。用户只是说“完成了/做完了”，应调用 update_task 将 status 设为 completed。',
    '7. 只有用户表达了“制定计划、安排学习、排复习计划”等意图时才调用 generate_study_plan。days 默认 3，hours_per_day 默认 2；用户说“今晚/晚上”用 focus=evening，上午用 morning，下午用 afternoon。用户未说每日时长时，可从长期偏好 daily_hours 取值。',
    '8. 用户没有说城市但问天气时，可不传 city，由工具使用常用城市/默认城市；若工具显示使用了默认城市，回答时应说明。',
    '9. 用户明确要求“记住”长期信息时，调用 set_preference。常用 key：city（城市）、name（称呼）、daily_hours（每日学习小时数）。',
    '10. 用简洁、自然、有温度的中文回复；可以使用少量项目符号。工具执行完成后，先告诉用户结果与关键信息。学习计划会以卡片形式展示完整细节，文字中概述安排逻辑和重点即可。',
    '11. 与校园学习无关但无害的普通聊天可以直接回应；不知道或需要实时信息时坦诚说明，不要编造。',
    '',
    `【长期偏好】${prefEntries.length ? JSON.stringify(preferences) : '（暂无）'}`,
    `【当前会话上下文】${contextLines.length ? contextLines.join('；') : '（暂无）'}`,
  ].join('\n');
}

function historyToMessages(history) {
  return (history || [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim())
    .slice(-24)
    .map((m) => ({ role: m.role, content: String(m.content) }));
}

/**
 * OpenAI 兼容的 Function Calling Agent 循环：
 * 大模型决定调用哪个 MCP 工具 → 客户端执行 → 结果回填 → 模型继续推理或给出最终答复。
 */
export class LlmAgent {
  constructor({ tools, config, now = () => new Date() }) {
    this.tools = tools;
    this.config = config;
    this.now = now;
  }

  async chatCompletion(body, fetchImpl = globalThis.fetch) {
    const { apiKey, baseUrl, timeoutMs, model } = this.config.llm;
    let response;
    try {
      response = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs || 45000),
      });
    } catch (error) {
      throw new Error(`大模型接口连接失败：${error.name === 'TimeoutError' ? '请求超时' : error.message}（model=${model}）`);
    }
    if (!response.ok) {
      let detail = '';
      try {
        const err = await response.json();
        detail = err?.error?.message || err?.message || '';
      } catch {
        try { detail = (await response.text()).slice(0, 200); } catch { /* ignore */ }
      }
      throw new Error(`大模型接口返回 HTTP ${response.status}${detail ? `：${detail}` : ''}`);
    }
    const data = await response.json();
    const message = data?.choices?.[0]?.message;
    if (!message) throw new Error('大模型返回格式异常：缺少 choices[0].message');
    return { message, usage: data.usage || null };
  }

  async run({ history = [], context = {}, now = this.now(), sessionId = 'default', fetchImpl = globalThis.fetch }) {
    if (!this.config.llm.apiKey) throw new Error('未配置大模型 API Key');

    // 读取长期偏好用于系统提示；失败时不影响主流程。
    let preferences = {};
    const prefResult = await this.tools.callTool('get_preferences', {});
    if (prefResult.ok) preferences = prefResult.data.preferences || {};

    const messages = [
      { role: 'system', content: buildSystemPrompt({ now, context, preferences }) },
      ...historyToMessages(history),
    ];
    if (!history.some((m) => m.role === 'user' && String(m.content).trim())) {
      // 正常情况下 history 已包含当前用户消息；这个兜底方便单独测试 LlmAgent。
      throw new Error('LLM Agent 需要包含当前用户消息的 history');
    }

    const toolSchemas = this.tools.tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description || tool.title || tool.name,
        parameters: tool.inputSchema || { type: 'object', properties: {} },
      },
    }));

    const actions = [];
    const nextContext = { ...context };
    let usageTotal = 0;
    let finalText = '';
    let step = 0;
    const maxSteps = Math.max(1, this.config.llm.maxSteps || 6);

    for (; step < maxSteps; step += 1) {
      let completion;
      try {
        completion = await this.chatCompletion({
          model: this.config.llm.model,
          messages,
          tools: toolSchemas,
          tool_choice: 'auto',
          temperature: 0.2,
        }, fetchImpl);
      } catch (error) {
        // 记录已经发生的副作用，避免上层回退到本地规则时重复执行。
        error.partialActions = actions;
        error.partialContext = nextContext;
        throw error;
      }
      const { message, usage } = completion;
      usageTotal += usage?.total_tokens || 0;

      const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
      if (!toolCalls.length) {
        finalText = String(message.content || '').trim();
        break;
      }

      messages.push({
        role: 'assistant',
        content: message.content ?? null,
        tool_calls: toolCalls,
      });

      for (const call of toolCalls) {
        const name = call?.function?.name || '';
        let args = {};
        let parseError = null;
        try {
          args = call?.function?.arguments ? JSON.parse(call.function.arguments) : {};
        } catch (error) {
          parseError = `工具参数不是合法 JSON：${error.message}`;
        }
        let result;
        if (parseError) result = { ok: false, data: null, error: parseError };
        else result = await this.tools.callTool(name, args);
        const action = toAction(name, args, result);
        actions.push(action);
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: result.ok ? JSON.stringify(result.data) : JSON.stringify({ error: result.error }),
        });

        if (result.ok) {
          const data = result.data || {};
          if (data.task?.id) nextContext.last_task_id = data.task.id;
          if (data.focus?.task?.id) nextContext.last_task_id = data.focus.task.id;
          if (data.plan?.id) nextContext.last_plan_id = data.plan.id;
        }
      }
    }

    if (!finalText) {
      if (step >= maxSteps) {
        finalText = actions.length
          ? `我已经执行了 ${actions.length} 步操作：${actions.map((a) => a.summary).join('；')}。如果还需要继续，请告诉我下一步。`
          : '这个问题需要更多步骤才能完成，可以再具体描述一下你的需求吗？';
      } else {
        finalText = actions.length ? actions.map((a) => a.summary).join('\n') : '我暂时没有组织好回答，可以换个说法再试一次吗？';
      }
    }

    const planAction = [...actions].reverse().find((a) => a.tool === 'generate_study_plan' && a.ok);
    const focusAction = [...actions].reverse().find((a) => a.tool === 'start_focus' && a.ok);
    return {
      reply: finalText,
      mode: 'llm',
      actions,
      suggestions: ['查看我的待办', '帮我制定 3 天学习计划', '广州明天会下雨吗'],
      context: nextContext,
      plan: planAction?.data?.plan || null,
      focus: focusAction?.data?.focus || null,
      usage: usageTotal ? { total_tokens: usageTotal } : null,
      sessionId,
    };
  }
}

export { buildSystemPrompt, historyToMessages };
