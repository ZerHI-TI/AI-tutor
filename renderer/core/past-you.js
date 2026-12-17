'use strict';

/* ================= «Прошлый ты»: сравнение с предыдущим периодом =================
   Агрегация только из существующих журналов, один проход, без кэша и без
   записи агрегатов. Даты — локальные ключи дня (calendarToday/dayKey). */
const PAST_YOU_RANGES = { week: 7, month: 30 };
const PAST_YOU_METRICS = ['stages', 'focusMin', 'focusSessions', 'accuracy', 'practice'];

let pastYouRange = 'week';

function getPastYouRange() { return pastYouRange; }

function setPastYouRange(range) {
  if (PAST_YOU_RANGES[range]) pastYouRange = range;
  return pastYouRange;
}

/* Период: текущий (offset 0) или предыдущий блок такой же длины. */
function pastYouPeriod(range, offset = 0) {
  const days = PAST_YOU_RANGES[range] || PAST_YOU_RANGES.week;
  const off = Math.max(0, Math.floor(Number(offset) || 0));
  const today = calendarToday();
  const endKey = dayKey(addDays(today, -off * days));
  const startKey = dayKey(addDays(today, -(off * days + days - 1)));
  return {
    days,
    startKey,
    endKey,
    startTs: dayStartTs(startKey),
    endTs: dayEndTs(endKey)
  };
}

function pastYouStages(period) {
  let stages = 0;
  let hasCompletedAt = false;
  for (const disc of store.disciplines) {
    const items = disc && disc.plan && Array.isArray(disc.plan.items) ? disc.plan.items : [];
    for (const item of items) {
      if (!item || item.status !== 'done') continue;
      const ts = Number(item.completedAt);
      if (!Number.isFinite(ts) || ts <= 0) continue;
      hasCompletedAt = true;
      if (ts >= period.startTs && ts <= period.endTs) stages++;
    }
  }
  if (hasCompletedAt) return { stages, approx: false };
  // Старые данные без completedAt: считаем число действий в дни периода.
  let actions = 0;
  for (const [key, value] of Object.entries(store.activity)) {
    if (key < period.startKey || key > period.endKey) continue;
    actions += activityDayValue(value).count;
  }
  return { stages: actions, approx: true };
}

function pastYouFocus(period) {
  let focusSec = 0;
  let focusSessions = 0;
  for (const session of getPomodoroSessions()) {
    if (!session || session.mode !== 'focus' || !session.completed) continue;
    const ts = Number(session.startedAt);
    if (!Number.isFinite(ts) || ts < period.startTs || ts > period.endTs) continue;
    focusSessions++;
    focusSec += Math.max(0, Number(session.actualSec) || 0);
  }
  return { focusMin: Math.round(focusSec / 60), focusSessions };
}

/* Точность — среднее по ответам с меткой времени at; без записей метрика скрывается. */
function pastYouAccuracy(period) {
  let sum = 0;
  let count = 0;
  for (const entry of Object.values(store_mastery.topics)) {
    for (const item of ((entry && entry.history) || [])) {
      const ts = Number(item && item.at);
      if (!Number.isFinite(ts) || ts < period.startTs || ts > period.endTs) continue;
      sum += Math.min(1, Math.max(0, Number(item.score) || 0));
      count++;
    }
  }
  return count ? Math.round(sum / count * 100) : null;
}

function pastYouPractice(period) {
  let accepted = 0;
  for (const session of store_practice.sessions) {
    const ts = Number(session && session.date);
    if (!Number.isFinite(ts) || ts < period.startTs || ts > period.endTs) continue;
    for (const task of (session.tasks || [])) if (task && task.accepted) accepted++;
  }
  return accepted;
}

function getPeriodSummary(range, offset = 0) {
  const period = pastYouPeriod(range, offset);
  const stages = pastYouStages(period);
  const focus = pastYouFocus(period);
  return {
    stages: stages.stages,
    stagesApprox: stages.approx,
    focusMin: focus.focusMin,
    focusSessions: focus.focusSessions,
    accuracy: pastYouAccuracy(period),
    practice: pastYouPractice(period),
    days: period.days,
    startKey: period.startKey,
    endKey: period.endKey
  };
}

function compareWithPast(range) {
  const current = getPeriodSummary(range, 0);
  const previous = getPeriodSummary(range, 1);
  const deltas = {};
  const trend = {};
  for (const key of PAST_YOU_METRICS) {
    const a = current[key];
    const b = previous[key];
    if (a == null || b == null) {
      deltas[key] = null;
      trend[key] = null;
      continue;
    }
    deltas[key] = a - b;
    trend[key] = a > b ? 'up' : a < b ? 'down' : 'flat';
  }
  return { current, previous, deltas, trend };
}

/* ---------- UI ---------- */
const PAST_YOU_TREND_MARK = { up: '↑', down: '↓', flat: '→' };

function pastYouHasData(summary) {
  if (!summary) return false;
  return !!(summary.stages || summary.focusSessions || summary.focusMin || summary.practice || summary.accuracy != null);
}

function pastYouDeltaText(key, value, previousValue) {
  if (value == null) return '';
  if (!previousValue) return `+${value}`;
  if (key === 'focusMin') return `${value > previousValue ? '+' : ''}${Math.round((value - previousValue) / previousValue * 100)}%`;
  return `${value > previousValue ? '+' : ''}${value - previousValue}`;
}

function pastYouRow({ label, value, prevText, deltaText, trend, approx }) {
  if (value == null) return null;
  const cls = trend === 'up' ? 'up' : trend === 'down' ? 'down' : 'flat';
  const mark = PAST_YOU_TREND_MARK[cls] || '';
  return el(`<div class="past-you-row">
    <span class="past-you-label">${escapeHtml(label)}</span>
    <span class="past-you-value">${approx ? '~' : ''}${escapeHtml(String(value))}</span>
    <span class="past-you-prev">${escapeHtml(prevText || '')}</span>
    <span class="past-you-delta ${cls}">${mark} ${escapeHtml(deltaText || '')}</span>
  </div>`);
}

function renderPastYouCard(opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const extended = !!options.extended;
  const range = getPastYouRange();
  const cmp = compareWithPast(range);
  const cur = cmp.current;
  const prev = cmp.previous;
  const card = el(`<div class="dash-block dash-past-you" id="dash-past-you">
    <div class="dash-block-title"><span class="icon" data-icon="refresh"></span>Прошлый ты</div>
  </div>`);
  const toggle = el('<div class="past-you-toggle"></div>');
  for (const [value, label] of [['week', 'Неделя'], ['month', 'Месяц']]) {
    const btn = el(`<button class="btn small${range === value ? ' primary' : ''}" type="button">${label}</button>`);
    btn.addEventListener('click', () => {
      setPastYouRange(value);
      const next = renderPastYouCard(options);
      card.replaceWith(next);
    });
    toggle.appendChild(btn);
  }
  card.appendChild(toggle);

  const rows = el('<div class="past-you-rows"></div>');
  const add = row => { if (row) rows.appendChild(row); };
  add(pastYouRow({
    label: 'Этапы',
    value: cur.stages,
    approx: cur.stagesApprox,
    prevText: `было ${prev.stages}${prev.stagesApprox ? '~' : ''}`,
    deltaText: cmp.deltas.stages == null ? '' : pastYouDeltaText('stages', cur.stages, prev.stages),
    trend: cmp.trend.stages
  }));
  add(pastYouRow({
    label: 'Фокус',
    value: `${cur.focusMin} мин`,
    prevText: `было ${prev.focusMin} мин`,
    deltaText: cmp.deltas.focusMin == null ? '' : pastYouDeltaText('focusMin', cur.focusMin, prev.focusMin),
    trend: cmp.trend.focusMin
  }));
  add(pastYouRow({
    label: 'Точность',
    value: cur.accuracy == null ? null : `${cur.accuracy}%`,
    prevText: prev.accuracy == null ? 'было —' : `было ${prev.accuracy}%`,
    deltaText: cmp.deltas.accuracy == null ? '' : `${cmp.deltas.accuracy > 0 ? '+' : ''}${cmp.deltas.accuracy}`,
    trend: cmp.trend.accuracy
  }));
  if (extended) {
    add(pastYouRow({
      label: 'Практика',
      value: cur.practice,
      prevText: `было ${prev.practice}`,
      deltaText: cmp.deltas.practice == null ? '' : pastYouDeltaText('practice', cur.practice, prev.practice),
      trend: cmp.trend.practice
    }));
  }
  card.appendChild(rows);
  if (!pastYouHasData(prev)) {
    card.appendChild(el(`<div class="past-you-hint">${range === 'week' ? 'Начинаем считать с этой недели' : 'Начинаем считать с этого месяца'}</div>`));
  }
  return card;
}