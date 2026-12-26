import {
  addDays,
  dateKey,
  formatDateTime,
  formatDue,
  normalizeDigits,
  parseChineseDateTime,
  parseChineseNumber,
  stripTimeExpressions,
} from './calendar.js';
import { matchTasksByHint, extractTaskId } from './task-match.js';
import { toAction } from './action-format.js';

const PRIORITY_TEXT = { high: '高', medium: '中', low: '低' };

function priorityText(priority) {
  return `${PRIORITY_TEXT[priority] || '中'}优先级`;
}

function oneLine(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

function extractPriority(input) {
  let text = normalizeDigits(input);
  let priority = null;
  const explicit = /(?:优先级|重要程度|优先度)\s*(?:设为|改为|改成|调为|调成|调高|调低|提高|降低|设成|为|是|改)?\s*(高|中|低)/.exec(text);
  if (explicit) {
    priority = explicit[1] === '高' ? 'high' : explicit[1] === '低' ? 'low' : 'medium';
    text = text.replace(explicit[0], ' ');
  } else if (/(?:^|[，,、\s])(?:高优先级|优先级高|很重要|重要且紧急|紧急|加急)(?=$|[，,、。\s])/.test(text)) {
    priority = 'high';
  } else if (/(?:^|[，,、\s])(?:低优先级|优先级低|不着急|不急|有空再做)(?=$|[，,、。\s])/.test(text)) {
    priority = 'low';
  } else if (/(?:^|[，,、\s])(?:中优先级|优先级中|优先级中等)(?=$|[，,、。\s])/.test(text)) {
    priority = 'medium';
  }
  if (priority) {
    text = text
      .replace(/[，,、\s]*(?:高优先级|中优先级|低优先级|优先级高|优先级低|优先级中|优先级中等|很重要|重要且紧急|紧急|加急|不着急|不急|有空再做)[，,、\s]*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return { priority, text };
}

function extractCourse(input) {
  let text = input;
  let course = null;
  let match = /(?:课程|科目)\s*[:：]\s*([^\s，,。；;]{1,30})/.exec(text);
  if (match) {
    course = match[1];
    text = (text.slice(0, match.index) + ' ' + text.slice(match.index + match[0].length)).trim();
  } else {
    match = /[【\[]([^】\]]{1,20})[】\]]/.exec(text);
    if (match) {
      course = match[1];
      text = (text.slice(0, match.index) + ' ' + text.slice(match.index + match[0].length)).trim();
    }
  }
  return { course, text };
}

function stripAddPrefix(input) {
  let text = normalizeDigits(input).trim();
  text = text.replace(/^(?:请|麻烦|劳驾|可以|能不能|想请你|帮我|帮忙|给我|我想|我要|我想要|请你)\s*/u, '');
  text = text.replace(
    /^(?:添加|新建|创建|新增|记录一下|记录|记一下|记下|记|提醒我一下|提醒我|提醒|安排一下|安排|设置提醒|设置|加一个任务|加个任务|加一条待办|加个待办|加条待办|加一个|加个|加一条|加条|加|建一个|建个|建)(?:一个|一条|一项|个|条|项|一下)?\s*(?:待办事项|待办任务|待办|任务|日程|提醒|事项)?\s*[：:，,\s]*/u,
    '',
  );
  text = text.replace(/^(?:待办|任务|提醒|日程)\s*[：:]\s*/u, '');
  return text.trim();
}

/** 清理掉时间词和语气词之后，得到可以入库的任务标题。 */
export function cleanTaskTitle(body, parsedDue) {
  let title = stripTimeExpressions(body, parsedDue);
  title = title.replace(/^[\s:：,，、。.!！\-—]+|[\s:：,，、。!！\-—]+$/g, '');
  title = title.replace(/^[（(【\[]?(?:待办|任务|提醒)[】\])）]?\s*/u, '');
  if (parsedDue) {
    title = title.replace(/[，,\s]*(?:交|提交|完成|截止)\s*[。.!！]?$/u, '');
  }
  return title.replace(/\s+/g, ' ').replace(/^[，,：:\s]+|[。.!！?？；;，,\s]+$/g, '').trim();
}

function looksLikeAdd(text) {
  return /(?:添加|新建|创建|新增|记录一下|记录|记一下|记下|提醒我|安排一下|设置提醒|加一个|加个|加一条|加条|添加待办|添加任务|新建任务|新建待办)/u.test(text)
    || /^(?:待办|任务|提醒|日程)\s*[:：]/u.test(text)
    || /(?:帮我|给我|麻烦|请)\s*(?:记|安排|提醒)/u.test(text);
}

/**
 * 有些待办并不带“添加/提醒”等动词，只是一句陈述，例如“明天下午3点前提交实验报告”。
 * 当句中同时出现明确时间和行动词、且不是疑问/已完成的回顾时，也把它当作添加任务。
 */
function looksLikeTaskStatement(text, now) {
  if (/[?？]|(?:吗|么|呢)\s*$/u.test(text)) return false;
  if (/(?:改到|改成|改为|推迟|延期|删除|删掉|取消|查看|有哪些|有什么)/u.test(text)) return false;
  if (/(?:已经|我)?(?:完成|做完|搞定).*(?:了|啦)\s*$/u.test(text)) return false;
  if (!parseChineseDateTime(text, now)) return false;
  return /(?:提交|交|完成|写|复习|预习|学习|看|读|背|准备|整理|做|开会|参加|考试|报名|打印|买|取|发|联系|讨论|汇报)/u.test(text);
}

function looksLikePlan(text) {
  return /(?:学习计划|复习计划|备考计划|冲刺计划|计划表|帮我(?:制定|做|排|规划)|制定.{0,12}计划|生成.{0,14}计划|排(?:个|一下|一个).{0,8}计划|规划.{0,12}(?:时间|学习|复习|备考)|(?:怎么|如何).{0,8}(?:复习|学习|安排时间))/u.test(text)
    || (/(?:计划|规划)/u.test(text) && /(?:学习|复习|备考|考试|期末|今天|今晚|明天|这周|小时|天)/u.test(text));
}

function looksLikeList(text) {
  return /(?:查看|看看|看一下|查一下|列出|显示|清点|还有什么|有哪些|有什么).{0,12}(?:任务|待办|安排|提醒|作业)/u.test(text)
    || /^(?:我的)?(?:任务|待办)(?:列表|清单)?[?？]?$/u.test(text)
    || /^(?:我)?(?:今天|今晚|明天|这周|本周|最近).{0,6}(?:要做什么|做什么|有哪些|有什么|安排)/u.test(text)
    || /^(?:还有|还剩).{0,8}(?:没做|什么|哪些|任务|待办|作业)/u.test(text)
    || /(?:完成了?|做完了?|已完成了?)(?:哪些|什么|多少|几项)任务/u.test(text);
}

function looksLikeComplete(text) {
  return /(?:完成掉|完成|做完|搞定|划掉|勾掉|打勾|标记(?:为|成)?\s*已完成|标记完成)/u.test(text);
}

function looksLikeDelete(text) {
  return /(?:删除|删掉|删了|移除)/u.test(text);
}

const UPDATE_VERB_SOURCE = '改到|改成|改为|改名为|改成叫|改叫|重命名为|重命名|推迟到|推迟|延期到|延到|调整到|调整为|调整成|调到|调为|调成|调高|调低|提前到|提前|移到|顺延到|顺延|设为|设成|设置成|标记为|标记成';
const RESCHEDULE_VERB_SOURCE = '改到|改成|改为|推迟到|推迟|延期到|延期|延到|调整到|调整为|调整到|调整|调到|移到|顺延到|顺延|提前到';

function looksLikeUpdate(text) {
  return new RegExp(`(?:${UPDATE_VERB_SOURCE})`).test(text)
    || /(?:优先级|重要程度|优先度)/u.test(text)
    || /(?:取消|清除|删掉).{0,6}(?:截止时间|截止日期)|(?:截止时间|截止日期).{0,6}(?:取消|清除)/u.test(text);
}

function cleanHint(input) {
  let s = String(input || '').replace(/[「」“”"'《》]/g, ' ');
  s = s.replace(/^(?:(?:请|麻烦|帮我|帮忙|劳驾|我想|我要|把|将|给|对|你|能不能|可以|我|我的)\s*)+/u, '');
  s = s.replace(/^(?:(?:这个|那个|这项|那项|刚才的|之前的|一下)\s*)+/u, '');
  s = s.replace(/\s*(?:的)?(?:截止时间|截止日期|时间|优先级|重要程度|优先度|名称|标题|任务|待办)\s*$/u, '');
  s = s.replace(/[\s,，。.!！?？]+/g, ' ').trim();
  if (['', '它', '他', '这个', '那个', '这项', '那项', '任务', '待办', '一下', '了', '吧', '刚才那个', '刚刚那个'].includes(s)) return '';
  return s;
}

function extractAfterVerbHint(text, verbSource) {
  const s = normalizeDigits(text).trim();
  let m = new RegExp(`(?:把|将)\\s*(.+?)\\s*(?:给)?\\s*(?:${verbSource})`, 'u').exec(s);
  if (m) return cleanHint(m[1]);
  m = new RegExp(`(?:${verbSource})\\s*(?:掉|了|啦)?\\s*(.+?)\\s*[。.!！]?$`, 'u').exec(s);
  if (m) return cleanHint(m[1]);
  m = new RegExp(`^(.+?)\\s*(?:已经|都)?\\s*(?:${verbSource})(?:了|啦|掉)?\\s*[。.!！]?$`, 'u').exec(s);
  if (m) return cleanHint(m[1]);
  return '';
}

/** 从“把 X 改到……”等句式里提取被操作对象。 */
function extractBeforeVerbHint(text, verbSource) {
  const s = normalizeDigits(text).trim();
  const m = new RegExp(`(?:${verbSource})`, 'u').exec(s);
  if (!m) return '';
  return cleanHint(s.slice(0, m.index));
}

function extractPriorityUpdate(text) {
  const direct = /(?:优先级|重要程度|优先度)\s*(?:设为|改为|改成|调为|调成|调高|调低|提高|降低|设为|设成|为|是|改)?\s*(高|中|低)/u.exec(text);
  if (direct) return direct[1] === '高' ? 'high' : direct[1] === '低' ? 'low' : 'medium';
  if (/(?:优先级|重要程度|优先度).{0,4}(?:高|提高|调高)/u.test(text)) return 'high';
  if (/(?:优先级|重要程度|优先度).{0,4}(?:低|降低|调低)/u.test(text)) return 'low';
  if (/(?:优先级|重要程度|优先度).{0,4}(?:中)/u.test(text)) return 'medium';
  return null;
}

/** 提取天气查询中的城市名；没写城市时返回空串，由服务端用偏好/默认城市兜底。 */
export function extractCity(input) {
  let s = normalizeDigits(input).trim().replace(/[?？!！。]+$/u, '');
  s = s.replace(/^(?:(?:请|麻烦|帮我|帮忙|麻烦你|可以|能不能|麻烦查一下|帮我查一下|查一下|查询一下|查查|查询|看看|告诉我|我想知道|想知道|问一下|请问|我想问一下)\s*)+/u, '').trim();
  s = s.replace(/^(?:今天|明天|今晚|明早|明晚|现在|目前)/u, '').trim();
  s = s.replace(/(?:今天|明天|今晚|明早|明晚|现在|目前)/gu, '').trim();
  s = s.replace(/(?:的)?(?:天气(?:怎么样|如何|咋样|好不好)?|气温(?:多少度|多少|怎么样|如何)?|温度(?:多少度|多少)?|会不会下雨|会下雨吗|下雨吗|下不下雨|要带伞吗|需要带伞吗|冷不冷|热不热|适不适合.{0,10}|适合.{0,10})$/u, '').trim();
  s = s.replace(/^的+|的+$/gu, '').replace(/(?:市|地区)$/u, '').trim();
  if (/^[\u4e00-\u9fa5A-Za-z]{2,10}$/u.test(s) && !/^(?:今天|明天|天气|怎么样|如何|会不会|需要|适合|户外|运动|应该|这个|周末)$/u.test(s)) return s;
  return '';
}

function extractSaveNote(text) {
  const m = /(?:记(?:个|一条|一下|下)?笔记|记录笔记|保存笔记|写(?:个|条|一下)?笔记|存(?:个|一条)?笔记)/u.exec(text);
  if (!m) return null;
  let content = text.slice(m.index + m[0].length).replace(/^[\s:：,，\-—]+/u, '').trim();
  return { content };
}

function extractNoteQuery(text) {
  let s = normalizeDigits(text).trim();
  s = s.replace(/^(?:(?:请|麻烦|帮我|帮忙|给我|我想|想|再)\s*)+/u, '').trim();
  const m = /^(?:搜索|搜|查找|查|找|翻|查看|看看)?\s*(?:一下)?\s*(?:我的|最近的?)?\s*(?:关于|有关)?\s*(.*?)\s*的?\s*笔记\s*(.*)$/u.exec(s);
  if (!m) return '';
  let query = (m[2] || '').trim() || (m[1] || '').trim();
  query = query.replace(/^[\s:：,，]+|[\s:：,，。.!！?？]+$/g, '');
  query = query.replace(/^(?:里|中|里面|当中)\s*/u, '').replace(/^(?:关键词|内容|包含|关于|有关|搜索|查)\s*[:：]?\s*/u, '');
  query = query.replace(/(?:相关|有关|的)?(?:笔记|内容|记录)\s*$/u, '');
  return query.replace(/^[「“"']|[」”"']$/g, '').trim();
}

function stripNoteFieldValue(value) {
  return String(value || '').trim().replace(/^[\s:：,，]+|[\s。.!！]+$/g, '');
}

/** Beta：解析“删除笔记 #3”“把笔记 #3 的标题改为…/内容改为…/标签改为…” */
function extractNoteMutation(text) {
  const s = normalizeDigits(text).trim();
  const del = /(?:删除|删掉|删了|移除|去掉)\s*(?:我的)?\s*笔记\s*#?\s*(\d+)/u.exec(s)
    || /(?:把|将)\s*(?:我的)?\s*笔记\s*#?\s*(\d+)\s*(?:删除|删掉|删了|移除|去掉)/u.exec(s);
  if (del) return { type: 'delete', id: Number(del[1]) };
  const edit = /(?:修改|更新|编辑|改写|改一下)\s*(?:我的)?\s*笔记\s*#?\s*(\d+)/u.exec(s)
    || /(?:把|将)\s*(?:我的)?\s*笔记\s*#?\s*(\d+)/u.exec(s);
  if (!edit) return null;
  const id = Number(edit[1]);
  const after = s.slice(edit.index + edit[0].length);
  const title = /(?:标题|题目|名字)\s*(?:改为|改成|更新为|设为|变成|为|是)\s*[:：]?\s*([^，,]+?)(?=(?:[，,]\s*(?:内容|正文|标签))|$)/u.exec(after);
  const content = /(?:内容|正文)\s*(?:改为|改成|更新为|设为|变成|为|是)\s*[:：]?\s*([^，,]+?)(?=(?:[，,]\s*(?:标题|题目|标签))|$)/u.exec(after);
  const tags = /(?:标签)\s*(?:改为|改成|更新为|设为|变成|为|是)\s*[:：]?\s*(.+)$/u.exec(after);
  const patch = {};
  if (title) patch.title = stripNoteFieldValue(title[1]);
  if (content) patch.content = stripNoteFieldValue(content[1]);
  if (tags) patch.tags = stripNoteFieldValue(tags[1]).split(/[,，、\s]+/).map((t) => t.replace(/^#+/u, '')).filter(Boolean);
  return { type: 'update', id, patch };
}

function extractReportDays(text) {
  const s = normalizeDigits(text);
  if (/今天|今日/u.test(s)) return 1;
  if (/两周|半个月|14\s*天/u.test(s)) return 14;
  if (/一个月|30\s*天/u.test(s)) return 30;
  const m = /(\d+)\s*天/u.exec(s);
  if (m) {
    const n = Number(m[1]);
    if (Number.isFinite(n) && n >= 1 && n <= 90) return n;
  }
  return 7;
}

function looksLikeStudyReport(text) {
  return /(?:学习|学情)(?:报告|周报|总结|情况|进度|回顾)/u.test(text)
    || /(?:总结|回顾|看看|查看|生成|给我).{0,8}(?:这周|本周|最近|近期).{0,10}学习/u.test(text)
    || /(?:这周|本周|最近|近期).{0,10}学习.{0,8}(?:总结|报告|情况|怎么样)/u.test(text);
}

function extractFocus(text) {
  const minuteMatch = /(\d{1,3})\s*分钟/u.exec(text);
  let minutes = minuteMatch ? Number(minuteMatch[1]) : 25;
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 180) minutes = 25;
  let rest = normalizeDigits(text);
  rest = rest.replace(/^(?:(?:请|麻烦|帮我|帮忙)\s*)+/u, '');
  rest = rest.replace(/(?:开始|来|开启|启动|打开)?\s*(?:\d{1,3}\s*分钟)?\s*(?:的)?\s*(?:番茄钟|专注(?:计时|模式)?|倒计时)\s*(?:来|去|做|写|学习)?\s*[：:,，]?\s*/u, ' ');
  rest = rest.replace(/[。.!！?？]/g, ' ').replace(/(?:吧|了|呀|哦)$/u, ' ').replace(/\s+/g, ' ').trim();
  const hint = cleanHint(rest).replace(/^(?:写|做|复习|预习|看|读|背|学习|完成|提交|整理|修改|准备)\s*/u, '');
  return { minutes, hint };
}

function extractPlanOptions(text, now) {
  let days = null;
  let m = /([0-9]+|[一二两三四五六七八九十]+)\s*天/u.exec(text);
  if (m) days = parseChineseNumber(m[1]);
  if (!Number.isFinite(days)) {
    m = /([0-9]+|[一二两三四五六七八九十]+)\s*(?:个)?(?:周|星期)/u.exec(text);
    if (m) {
      const weeks = parseChineseNumber(m[1]);
      if (Number.isFinite(weeks)) days = weeks * 7;
    }
  }
  let hoursPerDay = null;
  m = /(?:每天|每日|一天|每晚)\s*(?:可(?:以)?\s*)?(?:学习|复习|投入|安排|专注)?\s*(\d+(?:\.\d+)?|[一二两三四五六七八九十]+)\s*(?:个)?\s*(?:小时|h|H)/u.exec(text);
  if (m) hoursPerDay = parseChineseNumber(m[1]);
  if (!Number.isFinite(hoursPerDay)) hoursPerDay = null;

  let startDate = null;
  if (/(?:从)?明天开始|从明天起/u.test(text)) startDate = dateKey(addDays(now, 1));
  else if (/(?:从)?后天开始|从后天起/u.test(text)) startDate = dateKey(addDays(now, 2));
  let focus = 'auto';
  if (/今晚|晚上|晚间|今晚/u.test(text)) focus = 'evening';
  else if (/早上|上午|清晨|明早/u.test(text)) focus = 'morning';
  else if (/下午|午后/u.test(text)) focus = 'afternoon';
  return { days, hoursPerDay, startDate, focus };
}

function formatTaskLine(task) {
  const due = formatDue(task.due_at);
  const overdue = due.tone === 'overdue' ? '（已逾期）' : '';
  return `#${task.id}「${task.title}」· ${due.text}${overdue} · ${priorityText(task.priority)}${task.course ? ` · ${task.course}` : ''}`;
}

function formatPlanReply(plan) {
  const lines = [];
  lines.push(`已生成《${plan.title}》：${plan.start_date} 至 ${plan.end_date}，每天约 ${plan.hours_per_day} 小时，共排入 ${plan.total_scheduled_minutes} 分钟。`);
  if (plan.empty) {
    lines.push(plan.note || '当前没有待办任务。');
    return lines.join('\n');
  }
  const activeDays = plan.day_plans.filter((day) => day.blocks.length).length;
  lines.push(`安排思路：按截止时间和优先级排序，先做更紧急的任务，任务之间预留了休息切换时间。${activeDays} 天里已排入 ${plan.scheduled_task_count} 项任务，其余时段留白。`);
  lines.push('完整时间块见下方计划卡；如果觉得太松或太满，可以对我说“把每天时长改成 3 小时”。');
  if (plan.unscheduled?.length) {
    lines.push('');
    lines.push(`未排入：${plan.unscheduled.map((u) => `「${u.title}」`).join('、')}`);
  }
  if (plan.warnings?.length) {
    lines.push('');
    for (const warning of plan.warnings) lines.push(`提示：${warning}`);
  }
  return lines.join('\n');
}

export class LocalAgent {
  constructor({ tools, config, now = () => new Date() }) {
    this.tools = tools;
    this.config = config;
    this.now = now;
  }

  async invoke(tool, args, actions) {
    const result = await this.tools.callTool(tool, args);
    const action = toAction(tool, args, result);
    actions.push(action);
    return { result, action };
  }

  async resolveTask({ id, hint, context, actions }) {
    if (id) {
      const { result } = await this.invoke('get_task', { id }, actions);
      if (!result.ok) return { error: result.error };
      return { task: result.data.task };
    }
    if (hint) {
      const { result } = await this.invoke('list_tasks', { status: 'open', limit: 500 }, actions);
      if (!result.ok) return { error: result.error };
      const matched = matchTasksByHint(result.data.tasks, hint);
      if (matched.task) return { task: matched.task };
      if (matched.candidates.length > 1) {
        return {
          error: `「${hint}」匹配到多项任务：${matched.candidates.map((t) => `#${t.id} ${t.title}`).join('；')}。请用“任务 #编号”告诉我具体是哪一项。`,
        };
      }
      return { error: `没有找到与「${hint}」匹配的未完成任务。可以说“查看待办”确认一下任务名称。` };
    }
    if (context.last_task_id) {
      const { result } = await this.invoke('get_task', { id: context.last_task_id }, actions);
      if (result.ok) return { task: result.data.task };
    }
    return { error: '请告诉我具体是哪一项任务，例如“完成任务 #3”，或者直接说任务标题。' };
  }

  async run({ text, context = {} }) {
    const input = String(text || '').trim().slice(0, 2000);
    const now = this.now();
    const normalized = normalizeDigits(input);
    const nextContext = { ...context };
    const actions = [];
    const done = (reply, extra = {}) => ({
      reply,
      mode: 'local',
      actions,
      suggestions: extra.suggestions || ['查看我的待办', '帮我制定 3 天学习计划', '广州天气怎么样'],
      context: nextContext,
      plan: extra.plan || null,
      focus: extra.focus || null,
    });

    if (!input) return done('我在呢。想记任务、看安排，还是让我帮你排一份学习计划？');

    // 1. 问候与帮助
    if (/^(?:你好|您好|嗨|hi|hello|哈喽|在吗|早上好|上午好|中午好|下午好|晚上好|早安|晚安)[!！。,.，~\s]*$/iu.test(normalized)) {
      return done('你好呀，我是知行，你的校园学习搭子。我可以把一句话变成待办、提醒截止时间、生成学习计划，也能查天气、存笔记和开番茄钟。\n试试对我说：“明天下午3点前提交软件工程实验报告，优先级高”。');
    }
    if (/你能做什么|你会什么|怎么用|使用说明|^帮助$|^help$|功能介绍|介绍一下你自己/u.test(normalized)) {
      return done([
        '我是知行，一名“能说会做”的校园学习智能体。你可以直接用自然语言吩咐我：',
        '· 记任务：“明天下午3点前提交实验报告，优先级高”',
        '· 管任务：“查看待办”“完成任务 #1”“把实验报告改到周五”',
        '· 排计划：“帮我制定 3 天复习计划，每天 2 小时”',
        '· 记笔记：“记笔记：泰勒公式的余项…” / “搜索笔记 泰勒” / “把笔记 #1 的标题改为…” / “删除笔记 #1”',
        '· 看报告：“生成我的学习报告” / “最近 30 天学习报告”',
        '· 查天气：“广州明天会下雨吗？”',
        '· 开番茄钟：“开始 25 分钟番茄钟，写高数作业”',
        '说“它”时，我会结合上一轮对话理解你指的是哪个任务。',
      ].join('\n'), { suggestions: ['明天下午3点前提交实验报告，优先级高', '帮我制定 3 天学习计划，每天 2 小时', '广州明天会下雨吗'] });
    }

    // 2. 长期偏好
    {
      let preference = null;
      let cityMatch = /默认城市\s*(?:设为|改成|改为|是|为|调整成|调整到)?\s*[:：]?\s*([\u4e00-\u9fa5]{2,10})/u.exec(normalized);
      if (!cityMatch) cityMatch = /我(?:常住|住在|生活在|在)\s*([\u4e00-\u9fa5]{2,10}?)(?:市)?(?:[，,。!！]|$)/u.exec(normalized);
      if (!cityMatch) cityMatch = /记住(?:我)?(?:常住|住在|在)\s*([\u4e00-\u9fa5]{2,10}?)(?:市)?(?:[，,。!！]|$)/u.exec(normalized);
      if (cityMatch) preference = { key: 'city', value: cityMatch[1].replace(/市$/u, '') };
      if (!preference) {
        const nameMatch = /(?:我叫|我的名字是|称呼我为|你可以叫我)\s*([\u4e00-\u9fa5A-Za-z0-9_]{1,20})/u.exec(normalized);
        if (nameMatch) preference = { key: 'name', value: nameMatch[1] };
      }
      if (!preference) {
        const hoursMatch = /(?:默认|以后|今后).{0,8}(?:每天|每日)?\s*(?:学习|专注)?\s*(\d+(?:\.\d+)?|[一二两三四五六七八九十]+)\s*(?:个)?\s*(?:小时|h|H)/u.exec(normalized);
        if (hoursMatch && /(?:默认|记住|以后|今后)/u.test(normalized)) {
          const hours = parseChineseNumber(hoursMatch[1]);
          if (Number.isFinite(hours)) preference = { key: 'daily_hours', value: hours };
        }
      }
      if (preference) {
        const { result } = await this.invoke('set_preference', preference, actions);
        if (!result.ok) return done(`这个偏好我暂时没记住：${result.error}`);
        const label = preference.key === 'city' ? '常用城市' : preference.key === 'name' ? '称呼' : '默认每日学习时长';
        return done(`记住啦：${label}是「${preference.value}」${preference.key === 'daily_hours' ? ' 小时' : ''}。以后查天气或排计划时我会优先参考它。`, {
          suggestions: preference.key === 'city' ? ['查一下明天天气', '帮我制定 3 天学习计划'] : ['帮我制定 3 天学习计划'],
        });
      }
    }

    // 3. 笔记（先于添加/计划，避免“记笔记：学习计划”被误判）
    const noteMutation = extractNoteMutation(normalized);
    if (noteMutation) {
      if (noteMutation.type === 'delete') {
        const { result } = await this.invoke('delete_note', { id: noteMutation.id }, actions);
        if (!result.ok) return done(`笔记没有删除成功：${result.error}`, { suggestions: ['查看最近笔记', '查看我的待办'] });
        return done(`已删除笔记 #${result.data.note.id}「${result.data.note.title}」。`, { suggestions: ['查看最近笔记', '先记一条新笔记'] });
      }
      if (!Object.keys(noteMutation.patch).length) {
        return done('想修改这条笔记的什么？可以说“把笔记 #1 的标题改为……”“修改笔记 #1 内容为……”“把笔记 #1 标签改为 高数、期末”。');
      }
      const { result } = await this.invoke('update_note', { id: noteMutation.id, ...noteMutation.patch }, actions);
      if (!result.ok) return done(`笔记没有更新成功：${result.error}`, { suggestions: ['查看最近笔记'] });
      return done(`已更新笔记 #${result.data.note.id}「${result.data.note.title}」。`, { suggestions: ['搜索笔记 泰勒', '查看最近笔记', '生成我的学习报告'] });
    }
    const savedNote = extractSaveNote(normalized);
    if (savedNote) {
      if (!savedNote.content) return done('想让我记下什么内容？可以说“记笔记：泰勒公式的余项是……”。');
      const { result } = await this.invoke('save_note', { content: savedNote.content }, actions);
      if (!result.ok) return done(`笔记没有保存成功：${result.error}`);
      return done(`已收进笔记库：「${result.data.note.title}」。之后说“搜索笔记 关键词”就能找到。`, {
        suggestions: ['搜索笔记 高数', '查看最近笔记', '查看我的待办'],
      });
    }
    if (/笔记/u.test(normalized) && /(?:搜索|搜|查找|查|找|翻|查看|看看|最近|我的|关于|有关)/u.test(normalized)) {
      const query = extractNoteQuery(normalized);
      const { result } = await this.invoke('search_notes', { query, limit: 8 }, actions);
      if (!result.ok) return done(`搜索笔记时遇到问题：${result.error}`);
      const notes = result.data.notes;
      if (!notes.length) {
        return done(query ? `没有找到包含「${query}」的笔记。要不要换个关键词，或者先记一条？` : '笔记库还是空的。说“记笔记：……”就能记下第一条。', {
          suggestions: ['记笔记：高数第三章 泰勒公式', '查看我的待办'],
        });
      }
      const body = notes.map((note) => {
        const snippet = oneLine(note.content).slice(0, 80);
        return `#${note.id}「${note.title}」\n${snippet}${note.content.length > 80 ? '…' : ''}`;
      }).join('\n\n');
      return done(`${query ? `找到 ${notes.length} 条与「${query}」相关的笔记：` : `最近的 ${notes.length} 条笔记：`}\n${body}`, {
        suggestions: ['记一条新笔记', '查看我的待办'],
      });
    }

    // 4. 学习报告（纯读汇总；先于计划/列表，避免“学习总结”被误判）
    if (looksLikeStudyReport(normalized)) {
      const reportDays = extractReportDays(normalized);
      const { result } = await this.invoke('get_study_report', { days: reportDays }, actions);
      if (!result.ok) return done(`学习报告暂时生成失败：${result.error}`, { suggestions: ['查看我的待办', '查看最近笔记'] });
      const r = result.data.report;
      return done(`学习报告 · 近 ${r.days} 天（${r.from} 至 ${r.to}）\n${result.data.summary}`, {
        suggestions: ['查看我的待办', '帮我制定 3 天学习计划', '开始 25 分钟番茄钟'],
      });
    }

    // 5. 学习计划
    if (looksLikePlan(normalized)) {
      const options = extractPlanOptions(normalized, now);
      let hours = options.hoursPerDay;
      if (!hours) {
        const pref = await this.invoke('get_preferences', {}, actions);
        const savedHours = Number(pref.result.ok ? pref.result.data.preferences.daily_hours : NaN);
        if (Number.isFinite(savedHours) && savedHours >= 0.5 && savedHours <= 12) hours = savedHours;
      }
      const args = {
        days: options.days ?? 3,
        hours_per_day: hours ?? 2,
        focus: options.focus,
      };
      if (options.startDate) args.start_date = options.startDate;
      const { result } = await this.invoke('generate_study_plan', args, actions);
      if (!result.ok) return done(`生成计划时遇到问题：${result.error}`);
      const plan = result.data.plan;
      if (plan.empty) {
        return done('你的任务清单现在还是空的，我还不太了解你要学什么。先告诉我几项任务（比如“明天下午3点前提交实验报告”），我再帮你排成可执行的计划。', {
          suggestions: ['明天下午3点前提交实验报告', '后天晚上8点复习高数第三章', '大后天写英语作文'],
        });
      }
      nextContext.last_plan_id = plan.id;
      return done(formatPlanReply(plan), {
        plan,
        suggestions: ['查看我的待办', '开始 25 分钟番茄钟', '把计划改成每天 3 小时'],
      });
    }

    // 5. 天气
    if (/天气|气温|温度|下雨|带伞|冷不冷|热不热|适不适合.{0,6}(?:户外|运动|跑步|出行)/u.test(normalized)) {
      const city = extractCity(normalized);
      const when = /明天|明早|明晚/u.test(normalized) ? 'tomorrow' : 'today';
      const args = { when };
      if (city) args.city = city;
      const { result } = await this.invoke('get_weather', args, actions);
      if (!result.ok) return done(`天气没查到：${result.error}。请稍后再试，或换一个城市名。`);
      const w = result.data.weather;
      const prefix = !city && result.data.used_default_city ? `（没有指定城市，我按常用城市「${w.city}」查了${w.label}的天气）\n` : '';
      const reply = `${prefix}${w.city}${w.label}天气：${w.condition}，${w.tempC}℃（体感 ${w.feelsLikeC}℃，全天 ${w.minC}~${w.maxC}℃），降水概率 ${w.chanceOfRain}%，湿度 ${w.humidity}%，风速 ${w.windSpeedKmph} km/h。\n${w.suggestion}`;
      return done(reply, {
        suggestions: [`${w.city}明天会下雨吗`, '帮我制定 3 天复习计划', '查看我的待办'],
      });
    }

    // 6. 番茄钟
    if (/番茄钟|专注(?:计时|模式)?|倒计时|计时器/u.test(normalized)) {
      const focusReq = extractFocus(normalized);
      let task = null;
      if (focusReq.hint) {
        const list = await this.invoke('list_tasks', { status: 'open', limit: 500 }, actions);
        if (list.result.ok) {
          const matched = matchTasksByHint(list.result.data.tasks, focusReq.hint);
          if (matched.task) task = matched.task;
        }
      }
      const args = { minutes: focusReq.minutes };
      if (task) args.task_id = task.id;
      const { result } = await this.invoke('start_focus', args, actions);
      if (!result.ok) return done(`番茄钟没能启动：${result.error}`);
      const focus = result.data.focus;
      if (focus.task?.id) nextContext.last_task_id = focus.task.id;
      const taskLine = focus.task ? `，任务是「${focus.task.title}」` : '';
      return done(`好，${focus.minutes} 分钟专注开始${taskLine}。右侧计时器已经启动，先放下手机，专心做这一件事吧。`, {
        focus,
        suggestions: ['查看我的待办', '帮我制定 3 天学习计划', '搜索最近笔记'],
      });
    }

    // 7. 添加任务
    if (looksLikeAdd(normalized) || looksLikeTaskStatement(normalized, now) || /^(?:待办|任务|提醒|日程)\s*[:：]/u.test(normalized)) {
      let body = stripAddPrefix(normalized);
      const courseInfo = extractCourse(body);
      body = courseInfo.text;
      const pr = extractPriority(body);
      body = pr.text;
      const due = parseChineseDateTime(body, now);
      const title = cleanTaskTitle(body, due);
      if (!title) {
        return done('想让我记下什么任务？告诉我具体要做的事就好，比如“明天下午3点前提交实验报告”。');
      }
      const args = { title, priority: pr.priority || 'medium' };
      if (due) args.due_at = due.iso;
      if (courseInfo.course) args.course = courseInfo.course;
      const { result } = await this.invoke('add_task', args, actions);
      if (!result.ok) return done(`任务没有添加成功：${result.error}`);
      const task = result.data.task;
      nextContext.last_task_id = task.id;
      let reply = `已记下 #${task.id}「${task.title}」。`;
      if (due) reply += `\n截止时间：${formatDateTime(due.iso, now)}（${priorityText(task.priority)}${task.course ? ` · ${task.course}` : ''}）。`;
      else reply += `\n暂时没有截止时间，需要的话可以补充一句“任务 #${task.id} 截止到明晚8点”。`;
      if (due && new Date(due.iso).getTime() < now.getTime()) reply += '\n提醒一下：这个时间已经过去了，如果是笔误，可以对我说“把任务 #' + task.id + ' 改到明天”。';
      return done(reply, {
        suggestions: ['查看我的待办', '帮我制定 3 天学习计划', `把任务 #${task.id} 优先级改为高`],
      });
    }

    // 8. 查看任务
    if (looksLikeList(normalized)) {
      let status = 'open';
      if (/已完成|做完了|完成了|已办|完成的?任务/u.test(normalized)) status = 'completed';
      else if (/全部|所有|历史|包括已完成/u.test(normalized)) status = 'all';
      else if (/进行中|正在做/u.test(normalized)) status = 'doing';
      const { result } = await this.invoke('list_tasks', { status, limit: 100 }, actions);
      if (!result.ok) return done(`查看任务时遇到问题：${result.error}`);
      const tasks = result.data.tasks;
      if (!tasks.length) {
        const textMap = { open: '待办清单是空的，正好轻松一下。想加任务的话，直接告诉我“明天下午3点前提交实验报告”就可以。', completed: '还没有已完成的任务。做完一项后对我说“完成任务 #编号”或“做完实验报告了”，我会帮你划掉。', doing: '目前没有标记为“进行中”的任务。', all: '任务清单还是空的。' };
        return done(textMap[status], { suggestions: ['明天下午3点前提交实验报告', '帮我制定 3 天学习计划'] });
      }
      const label = { open: '未完成', completed: '已完成', doing: '进行中', all: '全部' }[status];
      const lines = tasks.slice(0, 15).map((task, index) => `${index + 1}. ${formatTaskLine(task)}`);
      if (tasks.length > 15) lines.push(`……还有 ${tasks.length - 15} 项没有列出。`);
      return done(`你有 ${tasks.length} 项${label}任务：\n${lines.join('\n')}`, {
        suggestions: ['帮我制定 3 天学习计划', `完成${tasks[0].title}`, '查看已完成的任务'],
      });
    }

    // 9. 完成任务
    if (looksLikeComplete(normalized) && !/完成(?:哪些|什么|多少|几项)任务/u.test(normalized)) {
      const id = extractTaskId(normalized);
      const hint = extractAfterVerbHint(normalized, '标记(?:为|成)?\\s*已完成|标记完成|完成掉|完成|做完|搞定|划掉|勾掉|打勾');
      const resolved = await this.resolveTask({ id, hint, context, actions });
      if (resolved.error) return done(resolved.error);
      const task = resolved.task;
      nextContext.last_task_id = task.id;
      if (task.status === 'completed') {
        return done(`#${task.id}「${task.title}」已经是完成状态了，不用再打一次勾。`);
      }
      const { result } = await this.invoke('update_task', { id: task.id, status: 'completed' }, actions);
      if (!result.ok) return done(`标记完成时遇到问题：${result.error}`);
      return done(`太棒了！已完成 #${task.id}「${task.title}」，给它画上一个勾。\n如果还有下一项，告诉我，我们接着推进。`, {
        suggestions: ['查看我的待办', '帮我制定 3 天学习计划', '开始 25 分钟番茄钟'],
      });
    }

    // 10. 删除任务
    if (looksLikeDelete(normalized)) {
      const id = extractTaskId(normalized);
      const hint = extractAfterVerbHint(normalized, '删除|删掉|删了|移除');
      const resolved = await this.resolveTask({ id, hint, context, actions });
      if (resolved.error) return done(resolved.error);
      const task = resolved.task;
      const { result } = await this.invoke('delete_task', { id: task.id }, actions);
      if (!result.ok) return done(`删除时遇到问题：${result.error}`);
      if (nextContext.last_task_id === task.id) delete nextContext.last_task_id;
      return done(`已删除 #${task.id}「${task.title}」。这项任务不会再出现在待办和后续计划里。`, {
        suggestions: ['查看我的待办', '帮我制定 3 天学习计划'],
      });
    }

    // 11. 修改任务（截止时间 / 优先级 / 标题 / 状态）
    if (looksLikeUpdate(normalized)) {
      const id = extractTaskId(normalized);
      const hint = extractBeforeVerbHint(normalized, UPDATE_VERB_SOURCE);
      const resolved = await this.resolveTask({ id, hint, context, actions });
      if (resolved.error) return done(resolved.error);
      const task = resolved.task;
      const patch = {};
      const changes = [];

      const newPriority = extractPriorityUpdate(normalized);
      if (newPriority && newPriority !== task.priority) {
        patch.priority = newPriority;
        changes.push(`优先级设为${priorityText(newPriority)}`);
      }

      let renameMatch = /(?:改名为|重命名为|名称改为|标题改为|改成叫|改叫)\s*[:：]?\s*(.+)$/u.exec(normalized);
      if (!renameMatch) renameMatch = /(?:改成|改为)\s*[:：]?\s*(.+)$/u.exec(normalized);
      const parsedDue = parseChineseDateTime(normalized, now);
      if (renameMatch && !parsedDue && !newPriority && !/进行中|未完成|待办|已完成/u.test(renameMatch[1])) {
        const newTitle = renameMatch[1].replace(/[。.!！]+$/u, '').trim();
        if (newTitle) {
          patch.title = newTitle;
          changes.push(`标题改为「${newTitle}」`);
        }
      } else if (parsedDue && new RegExp(`(?:${RESCHEDULE_VERB_SOURCE}|截止|时间|日期)`, 'u').test(normalized)) {
        patch.due_at = parsedDue.iso;
        changes.push(`截止时间改为 ${formatDateTime(parsedDue.iso, now)}`);
      } else if (/(?:取消|清除).{0,8}(?:截止时间|截止日期)|(?:截止时间|截止日期).{0,8}(?:取消|清除)/u.test(normalized)) {
        patch.due_at = null;
        changes.push('已清除截止时间');
      }

      if (/标记(?:为|成)?\s*进行中|设为进行中|开始做这个任务|正在做/u.test(normalized)) {
        patch.status = 'doing';
        changes.push('状态改为进行中');
      } else if (/标记(?:为|成)?\s*未完成|设为未完成|重新打开/u.test(normalized)) {
        patch.status = 'todo';
        changes.push('重新标记为待办');
      }

      if (!Object.keys(patch).length) {
        return done('我理解你想调整任务，但没听清要改什么。可以这样说：“把任务 #3 改到明天下午3点”“把实验报告优先级改为高”或“把任务 #3 改名为复习高数”。');
      }
      const { result } = await this.invoke('update_task', { id: task.id, ...patch }, actions);
      if (!result.ok) return done(`修改任务时遇到问题：${result.error}`);
      nextContext.last_task_id = task.id;
      return done(`已更新 #${task.id}「${result.data.task.title}」：${changes.join('，')}。`, {
        suggestions: ['查看我的待办', '帮我制定 3 天学习计划'],
      });
    }

    // 12. 兜底
    return done('这句话我目前在本地模式下还接不住。我的强项是：记任务、管任务、排学习计划、记/搜笔记、查天气和开番茄钟。\n你可以换一种说法，或试试下面这些例子。', {
      suggestions: ['查看我的待办', '明天下午3点前提交实验报告', '帮我制定 3 天学习计划，每天 2 小时'],
    });
  }
}

export const _private = {
  extractPriority,
  extractCourse,
  stripAddPrefix,
  extractAfterVerbHint,
  extractBeforeVerbHint,
  extractNoteQuery,
  extractFocus,
  extractPlanOptions,
  formatPlanReply,
  extractPriorityUpdate,
  looksLikeAdd,
  looksLikeTaskStatement,
  looksLikePlan,
  looksLikeList,
  looksLikeUpdate,
};
