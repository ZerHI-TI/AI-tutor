'use strict';

/* ================= Дедупликация задач ================= */
function normalizeTaskText(text) {
  return String(text == null ? '' : text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s+\-*/=<>^%$]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function taskTextKey(task) {
  return normalizeTaskText(task && typeof task === 'object' ? task.question : task);
}

function filterUniqueTasks(candidates, existingKeys) {
  const seen = new Set(existingKeys || []);
  const unique = [];
  let dropped = 0;
  for (const t of (Array.isArray(candidates) ? candidates : [])) {
    const key = taskTextKey(t);
    if (!key) { dropped++; continue; }
    if (seen.has(key)) { dropped++; continue; }
    seen.add(key);
    unique.push(t);
  }
  return { unique, dropped, seen };
}

/* Запрашивает порцию до count уникальных задач. При отсутствии новых делает
   до maxRetries повторов; не бросает ошибку, если модель вернула только дубли. */
async function generateUniqueTasks(opts = {}) {
  const count = Math.max(1, Math.floor(Number(opts.count) || 1));
  const maxRetries = Math.max(0, Math.floor(opts.maxRetries != null ? Number(opts.maxRetries) : 2));
  const requestBatch = opts.requestBatch;
  if (typeof requestBatch !== 'function') throw new Error('Не передан генератор задач.');
  const existingList = Array.isArray(opts.existing) ? opts.existing : [];
  const existingKeys = new Set(existingList.map(t => taskTextKey(t)).filter(Boolean));
  const existingQuestions = existingList.map(t => String(t && t.question != null ? t.question : t)).filter(Boolean);
  let dropped = 0;
  let retries = 0;
  let lastRawCount = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const raw = await requestBatch({
      attempt,
      count,
      existingQuestions: [...existingQuestions],
      retry: attempt > 0
    });
    const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.tasks) ? raw.tasks : []);
    lastRawCount = list.length;
    const filtered = filterUniqueTasks(list, existingKeys);
    dropped += filtered.dropped;
    if (filtered.unique.length) {
      const tasks = filtered.unique.slice(0, count);
      if (filtered.unique.length > count) dropped += filtered.unique.length - count;
      if (filtered.dropped > 0 && typeof appLog === 'function') {
        const dupQuestions = list.filter(t => existingKeys.has(taskTextKey(t)) || !taskTextKey(t))
          .map(t => String(t && t.question ? t.question : t).slice(0, 80));
        appLog('duplicate_tasks', `отброшено дублей: ${filtered.dropped} из ${list.length}` + (dupQuestions.length ? `; вопросы: ${dupQuestions.join(' | ')}` : ''), 'warn');
      }
      return {
        tasks,
        duplicateOnly: false,
        retries: attempt,
        dropped,
        existingQuestions: existingQuestions.concat(tasks.map(t => String(t.question || '')))
      };
    }
    if (attempt < maxRetries) {
      retries++;
      existingQuestions.length = 0;
      existingQuestions.push(...(opts.existing || []).map(t => String(t && t.question != null ? t.question : t)).filter(Boolean));
    }
  }

  if (typeof appLog === 'function') {
    appLog('duplicate_tasks', `модель вернула только дубликаты (${lastRawCount} задач, повторов: ${retries}); существующие задачи сохранены`, 'warn');
  }
  return { tasks: [], duplicateOnly: true, retries, dropped, existingQuestions };
}
