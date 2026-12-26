function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s，,。.!！?？：:；;、"'“”‘’（）()【】\[\]《》<>]/g, '')
    .replace(/的/g, '');
}

/**
 * 根据自然语言里的提示找到最匹配的任务。
 * exact 优先；其次是“提示包含标题”或“标题包含提示”。歧义时不擅自选一个。
 */
export function matchTasksByHint(tasks, hint) {
  const h = normalize(hint);
  if (!h) return { task: null, candidates: [] };
  const open = tasks.filter((t) => t.status !== 'completed');
  const exact = open.filter((t) => normalize(t.title) === h);
  if (exact.length === 1) return { task: exact[0], candidates: exact };
  const fuzzy = open.filter((t) => {
    const n = normalize(t.title);
    return n.includes(h) || (n.length >= 2 && h.includes(n));
  });
  if (fuzzy.length === 1) return { task: fuzzy[0], candidates: fuzzy };
  return { task: null, candidates: exact.length ? exact : fuzzy };
}

/** 从“任务 3 / 第3个 / #3”这类文本里提取明确编号。 */
export function extractTaskId(text) {
  const value = String(text || '');
  const patterns = [
    /任务\s*[#＃]?\s*(\d{1,5})/,
    /第\s*(\d{1,5})\s*个?(?:任务|待办|项)?/,
    /[#＃]\s*(\d{1,5})/,
  ];
  for (const re of patterns) {
    const m = re.exec(value);
    if (m) return Number(m[1]);
  }
  return null;
}
