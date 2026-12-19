'use strict';

/* ================= Дашборд «Сегодня» ================= */
/* Карточка «Неделя»: три ближайших этапа и переход в календарь */
function renderWeekCard() {
  const block = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="calendar"></span>Неделя</div></div>');
  const card = el('<div class="calendar-week-card"></div>');
  let entries = [];
  if (typeof collectStageEntries === 'function') {
    const today = dayKey(calendarToday());
    entries = collectStageEntries({ includeCompleted: false })
      .filter(e => e.dueKey && e.dueKey >= today)
      .sort((a, b) => (a.dueKey < b.dueKey ? -1 : a.dueKey > b.dueKey ? 1 : a.order - b.order))
      .slice(0, 3);
  }
  if (!entries.length) {
    card.appendChild(el('<div class="disc-meta" style="margin:0">Ближайших этапов нет — распределите план в календаре.</div>'));
  } else {
    for (const entry of entries) {
      card.appendChild(el(`<div class="calendar-week-row">
        <span class="calendar-week-date">${escapeHtml(fmtDate(entry.dueDate))}</span>
        <b>${escapeHtml(entry.title)}</b>
        <span class="calendar-week-disc">${escapeHtml(entry.discName)}${entry.frozen ? ' · заморожен' : ''}</span>
      </div>`));
    }
  }
  const actions = el('<div class="calendar-week-actions"></div>');
  const btn = el('<button class="btn small">Открыть календарь</button>');
  btn.addEventListener('click', () => navigate('calendar'));
  actions.appendChild(btn);
  card.appendChild(actions);
  block.appendChild(card);
  return block;
}


/* ================= Блоки «Сделай сейчас», «Победы дня», «Вечерний итог» ================= */
const DASH_WIN_METRICS = [
  { key: 'stages', label: 'Этапы' },
  { key: 'cards', label: 'Карточки' },
  { key: 'reviews', label: 'Повторения' },
  { key: 'focusMin', label: 'Фокус', unit: 'мин' }
];

let dashWinState = { day: '', prev: null, celebrated: {} };
let eveningSummaryOpen = null;
let eveningAutoShown = false;

function dashShortText(text, max = 60) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean;
}

function getDashboardDayStats(now = calendarToday()) {
  const day = dayKey(now);
  let stages = 0;
  for (const d of store.disciplines) {
    if (!d || !d.plan || !Array.isArray(d.plan.items)) continue;
    for (const it of d.plan.items) {
      if (it && it.completedAt && dayKey(it.completedAt) === day) stages++;
    }
  }
  const cards = typeof getCardsToday === 'function' ? getCardsToday() : 0;
  const reviews = typeof getReviewsToday === 'function' ? getReviewsToday() : 0;
  const focus = typeof getFocusToday === 'function' ? getFocusToday() : { focusMin: 0, sessions: 0, goal: 1 };
  const focusMin = Math.max(0, Number(focus.focusMin) || 0);
  return { stages, cards, reviews, focusMin, empty: !stages && !cards && !reviews && !focusMin };
}

function firstOpenStepId(d, item) {
  if (!d || !item || !d.settings || typeof lessonSteps !== 'function' || typeof stepUnlocked !== 'function') return '';
  const lesson = typeof activeLessonOf === 'function' ? activeLessonOf(item) : null;
  if (lesson) {
    for (const st of lessonSteps(d)) {
      if (st.id === 'test' && !lesson.check) continue;
      const done = st.id === 'test' ? !!(lesson.check && lesson.check.completedAt) : !!(lesson.progress && lesson.progress[st.id]);
      if (!done && stepUnlocked(d, item, st.id, lesson)) return st.id;
    }
  }
  if (item.check && stepUnlocked(d, item, 'test')) return 'test';
  return '';
}

function buildNowActions(now = calendarToday()) {
  const actions = [];
  const seen = new Set();
  const stageEntries = typeof collectStageEntries === 'function'
    ? collectStageEntries({ includeCompleted: false }).filter(e => !e.frozen)
    : [];

  if (typeof getDueMistakes === 'function') {
    const due = getDueMistakes(now)[0];
    if (due) {
      const topic = dashShortText(due.topic || 'ошибки', 60);
      actions.push({
        id: 'srs', icon: 'target', text: 'Повторить: ' + topic,
        ariaLabel: 'Повторить ошибки по теме ' + topic,
        run: () => navigate('mistakes')
      });
    }
  }

  const clickStage = (discId, stageId, stepId) => () => {
    if (typeof requestStageOpen === 'function') requestStageOpen(discId, stageId, stepId || '');
    navigate('discipline', discId, 'plan');
  };

  const todayKeyValue = dayKey(now);
  const dueToday = stageEntries
    .filter(e => e.dueKey === todayKeyValue)
    .sort((a, b) => (a.dueDate || 0) - (b.dueDate || 0) || a.order - b.order)[0];
  if (dueToday) {
    const title = dashShortText(dueToday.title, 70);
    actions.push({
      id: 'stage-due', icon: 'calendar',
      text: 'Этап «' + title + '» — срок сегодня',
      ariaLabel: 'Открыть этап ' + title,
      run: clickStage(dueToday.discId, dueToday.stageId, '')
    });
    seen.add(dueToday.discId + ':' + dueToday.stageId);
  }

  const sortedStages = stageEntries.slice().sort((a, b) => {
    const ad = a.dueDate == null ? Infinity : a.dueDate;
    const bd = b.dueDate == null ? Infinity : b.dueDate;
    return ad - bd || a.order - b.order;
  });
  for (const entry of sortedStages) {
    const key = entry.discId + ':' + entry.stageId;
    if (seen.has(key)) continue;
    const d = getDiscipline(entry.discId);
    if (!d || !entry.item) continue;
    if (typeof isStageLocked === 'function' && isStageLocked(d, entry.item, now)) continue;
    const stepId = firstOpenStepId(d, entry.item);
    if (!stepId) continue;
    const step = lessonSteps(d).find(st => st.id === stepId);
    const label = step ? step.label : stepId;
    seen.add(key);
    actions.push({
      id: 'stage-step', icon: step ? step.icon : 'book',
      text: dashShortText(d.name, 30) + ': шаг «' + label + '»',
      ariaLabel: d.name + ': открыть шаг ' + label,
      run: clickStage(entry.discId, entry.stageId, stepId)
    });
    break;
  }

  if (actions.length < 3 && typeof pomodoroGetState === 'function' && typeof getFocusToday === 'function') {
    const state = pomodoroGetState();
    const focus = getFocusToday();
    if (state && state.status === 'idle' && focus.sessions < focus.goal) {
      actions.push({
        id: 'focus', icon: 'clock', text: '5 минут фокуса',
        ariaLabel: 'Начать короткую сессию фокуса',
        run: () => { if (typeof openPomodoroOverlay === 'function') openPomodoroOverlay(); }
      });
    }
  }

  return actions.slice(0, 3);
}

function getEveningSummary(now = calendarToday()) {
  const stats = getDashboardDayStats(now);
  const today = dayKey(now);
  const tomorrow = dayKey(addDays(now, 1));
  let tomorrowText = 'Завтра: свободный день';

  const mistakes = typeof store_mistakes !== 'undefined' && Array.isArray(store_mistakes.entries)
    ? store_mistakes.entries
    : [];
  const tomorrowMistakes = mistakes
    .filter(m => m && !m.resolvedAt && m.srs && Number.isFinite(m.srs.dueAt) && dayKey(m.srs.dueAt) === tomorrow)
    .sort((a, b) => a.srs.dueAt - b.srs.dueAt);
  if (tomorrowMistakes.length) {
    const topic = dashShortText(tomorrowMistakes[0].topic || 'ошибки', 60);
    tomorrowText = 'Завтра: повторение по теме «' + topic + '»';
  } else if (typeof collectStageEntries === 'function') {
    const nextStage = collectStageEntries({ includeCompleted: false })
      .filter(e => e.dueKey && e.dueKey > today)
      .sort((a, b) => (a.dueKey < b.dueKey ? -1 : a.dueKey > b.dueKey ? 1 : a.order - b.order))[0];
    if (nextStage) tomorrowText = 'Завтра: этап «' + dashShortText(nextStage.title, 70) + '»';
  }
  return { stats, tomorrowText };
}

function winsToastOnProgress(stats, day) {
  if (dashWinState.day !== day) dashWinState = { day, prev: null, celebrated: {} };
  if (!dashWinState.prev) {
    dashWinState.prev = { ...stats };
    return;
  }
  for (const metric of DASH_WIN_METRICS) {
    const before = dashWinState.prev[metric.key] || 0;
    const after = stats[metric.key] || 0;
    if (before === 0 && after > 0 && !dashWinState.celebrated[metric.key]) {
      dashWinState.celebrated[metric.key] = true;
      try { if (typeof showToast === 'function') showToast('Победа: ' + metric.label.toLowerCase()); } catch { /* не критично */ }
    }
  }
  dashWinState.prev = { ...stats };
}

function renderNowCard(actions) {
  if (!actions.length) return null;
  const card = el('<div class="dash-block now-card"><div class="dash-block-title"><span class="icon" data-icon="target"></span>Сделай сейчас</div></div>');
  const list = el('<div class="now-list"></div>');
  actions.forEach((action, idx) => {
    const row = el(`<div class="now-action" role="button" tabindex="0" aria-label="${escapeHtml(action.ariaLabel || action.text)}" data-now-action="${escapeHtml(action.id)}">
      <span class="icon now-action-icon" data-icon="${escapeHtml(action.icon)}"></span>
      <span class="now-action-text">${escapeHtml(action.text)}</span>
      <span class="icon now-action-chevron" data-icon="chevron"></span>
    </div>`);
    const activate = () => {
      try { if (typeof action.run === 'function') action.run(); } catch (e) { if (typeof appLog === 'function') appLog('dash_action_error', e && e.message); }
    };
    row.addEventListener('click', activate);
    row.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
    if (idx < actions.length - 1) row.classList.add('with-divider');
    list.appendChild(row);
  });
  card.appendChild(list);
  return card;
}

function renderWinsCard(stats) {
  const card = el('<div class="dash-block wins-card"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Победы дня</div></div>');
  if (stats.empty) {
    card.appendChild(el('<div class="wins-empty">День только начинается — начни с «Сделай сейчас»</div>'));
    return card;
  }
  const grid = el('<div class="wins-grid"></div>');
  for (const metric of DASH_WIN_METRICS) {
    const n = stats[metric.key] || 0;
    const value = metric.unit ? n + ' ' + metric.unit : String(n);
    grid.appendChild(el(`<div class="win-item${n > 0 ? ' has-progress' : ''}" data-win="${metric.key}">
      <span class="win-check" aria-hidden="true">${n > 0 ? '✓' : '○'}</span>
      <span class="win-text">${escapeHtml(metric.label)}: <b>${escapeHtml(value)}</b></span>
    </div>`));
  }
  card.appendChild(grid);
  return card;
}

function openEveningSummary(opts = {}) {
  const isAuto = !!(opts && opts.auto);
  if (eveningSummaryOpen) return eveningSummaryOpen;
  const now = calendarToday();
  const today = dayKey(now);
  const { stats, tomorrowText } = getEveningSummary(now);
  const prevFocus = document.activeElement;
  const overlay = el(`<div class="modal-overlay evening-summary" id="dashboard-evening-modal" role="dialog" aria-modal="true" aria-labelledby="evening-summary-title">
    <div class="modal evening-summary-modal">
      <h3 id="evening-summary-title">Итог дня</h3>
      <p class="evening-metrics">Сегодня: ${stats.stages} этапов, ${stats.cards} карточек, ${stats.reviews} повторений, ${stats.focusMin} мин фокуса</p>
      ${stats.empty ? '<p class="evening-neutral">Сегодня пока без закрытых дел — но день ещё можно завершить полезно.</p>' : ''}
      <p class="evening-tomorrow">${escapeHtml(tomorrowText)}</p>
      <div class="modal-actions">
        <button class="btn modal-cancel" data-evening-close>Закрыть</button>
        <button class="btn primary modal-yes" data-evening-calendar>Открыть календарь</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  let closed = false;
  const mark = () => {
    if (typeof markEveningSummaryShown === 'function') markEveningSummaryShown(today);
  };
  const close = () => {
    if (closed) return;
    closed = true;
    if (isAuto) mark();
    if (typeof navPopLayer === 'function') navPopLayer('dashboard-evening');
    overlay.remove();
    eveningSummaryOpen = null;
    if (prevFocus && typeof prevFocus.focus === 'function' && prevFocus.isConnected) {
      try { prevFocus.focus(); } catch { /* не критично */ }
    }
  };
  eveningSummaryOpen = { close, isAuto };
  overlay.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const buttons = [...overlay.querySelectorAll('button')];
    if (!buttons.length) return;
    const first = buttons[0], last = buttons[buttons.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  overlay.querySelector('[data-evening-close]').addEventListener('click', close);
  overlay.querySelector('[data-evening-calendar]').addEventListener('click', () => {
    if (isAuto) mark();
    close();
    navigate('calendar');
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  if (typeof navPushLayer === 'function') navPushLayer('dashboard-evening', close);
  const firstBtn = overlay.querySelector('[data-evening-close]');
  if (firstBtn) { try { firstBtn.focus(); } catch { /* не критично */ } }
  return eveningSummaryOpen;
}

function maybeAutoShowEveningSummary(root) {
  if (!root || eveningAutoShown) return;
  const now = calendarToday();
  if (new Date(now).getHours() < 18) return;
  const today = dayKey(now);
  if (typeof getEveningSummaryDate === 'function' && getEveningSummaryDate() === today) return;
  const { stats, tomorrowText } = getEveningSummary(now);
  const card = el(`<div class="dash-block evening-inline" id="dashboard-evening-inline">
    <div class="dash-block-title"><span class="icon" data-icon="award"></span>Итог дня</div>
    <div class="evening-metrics">Сегодня: ${stats.stages} этапов, ${stats.cards} карточек, ${stats.reviews} повторений, ${stats.focusMin} мин фокуса</div>
    ${stats.empty ? '<div class="evening-neutral">Сегодня пока без закрытых дел — но день ещё можно завершить полезно.</div>' : ''}
    <div class="evening-tomorrow">${escapeHtml(tomorrowText)}</div>
    <div class="modal-actions">
      <button class="btn small" data-evening-close>Закрыть</button>
      <button class="btn small primary" data-evening-calendar>Открыть календарь</button>
    </div>
  </div>`);
  const mark = () => { if (typeof markEveningSummaryShown === 'function') markEveningSummaryShown(today); };
  mark();
  const remove = () => { card.remove(); };
  card.querySelector('[data-evening-close]').addEventListener('click', remove);
  card.querySelector('[data-evening-calendar]').addEventListener('click', () => { mark(); card.remove(); navigate('calendar'); });
  root.insertBefore(card, root.firstChild);
  eveningAutoShown = true;
}

let dashPendingFocus = '';

/* Команда палитры «Квесты дня» просит прокрутить дашборд к блоку */
function requestDashboardFocus(selector) {
  dashPendingFocus = typeof selector === 'string' ? selector : '';
}

function renderDashboard() {
  checkOverduePenalties(); // списание XP за просроченные этапы
  if (typeof notifications !== 'undefined') notifications.rescan();
  const root = document.getElementById('view-dashboard');
  root.innerHTML = '';
  const list = store.disciplines;
  const today = Date.now();

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
  const head = el('<div class="dash-head"></div>');
  head.appendChild(el(`<h1><span class="icon" data-icon="home"></span>${greeting}!</h1>`));
  const eveningBtn = el('<button class="btn small dash-evening-btn" id="dash-evening-btn">Итог дня</button>');
  eveningBtn.addEventListener('click', () => openEveningSummary({ auto: false }));
  head.appendChild(eveningBtn);
  root.appendChild(head);

  // Статистика
  let totalItems = 0, doneItems = 0, overdue = [], dueToday = [];
  for (const d of list) {
    if (!d.plan) continue;
    const frozen = typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d);
    for (const it of d.plan.items) {
      totalItems++;
      if (it.status === 'done') doneItems++;
      else if (frozen) continue;
      else if (today > it.dueDate) overdue.push({ d, it });
      else if (new Date(it.dueDate).toDateString() === new Date().toDateString()) dueToday.push({ d, it });
    }
  }
  const streak = calcStreak();
  root.appendChild(el(`<div class="dash-grid">
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="flame"></span>Серия дней</div><div class="stat-value flame">${streak}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="book"></span>Дисциплин</div><div class="stat-value accent">${list.length}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="check"></span>Этапов закрыто</div><div class="stat-value accent">${doneItems} / ${totalItems}</div></div>
    <div class="stat-card"><div class="stat-label"><span class="icon" data-icon="alert"></span>Просрочено</div><div class="stat-value" style="color:${overdue.length ? 'var(--bad)' : 'var(--good)'}">${overdue.length}</div></div>
  </div>`));

  const dashNow = calendarToday();
  const dayStats = getDashboardDayStats(dashNow);
  winsToastOnProgress(dayStats, dayKey(dashNow));
  const todayGrid = el('<div class="dash-today-grid"></div>');
  const nowCard = renderNowCard(buildNowActions(dashNow));
  if (nowCard) todayGrid.appendChild(nowCard);
  todayGrid.appendChild(renderWinsCard(dayStats));
  root.appendChild(todayGrid);
  if (typeof renderQuestsCard === 'function') {
    const questsCard = renderQuestsCard();
    if (questsCard) root.appendChild(questsCard);
  }

  if (typeof renderPomodoroCard === 'function') root.appendChild(renderPomodoroCard());
  if (typeof renderUsageCard === 'function') {
    const usageCard = renderUsageCard();
    if (usageCard) root.appendChild(usageCard);
  }
  root.appendChild(renderWeekCard());
  if (typeof renderPastYouCard === 'function') root.appendChild(renderPastYouCard());

  // Просрочки: штраф как путь возврата — закрыл один этап, снял 15 XP
  const penalty = typeof computeXpPenalty === 'function' ? computeXpPenalty() : null;
  if (penalty && penalty.count) {
    const first = penalty.list[0];
    const unit = typeof OVERDUE_XP_PENALTY === 'number' ? OVERDUE_XP_PENALTY : 15;
    const overdueBlock = el(`<div class="dash-block dash-overdue">
      <div class="dash-block-title"><span class="icon" data-icon="alert"></span>Просрочки</div>
      <div class="dash-overdue-text">Просрочено ${penalty.count} ${pluralize(penalty.count, ['этап', 'этапа', 'этапов'])}, −${penalty.penalty} XP. Закрой один сегодня — вернёшь +${unit} XP</div>
      ${first ? `<button class="btn small primary dash-overdue-open" type="button">Открыть: ${escapeHtml(first.title)}</button>` : ''}
    </div>`);
    const openBtn = overdueBlock.querySelector('.dash-overdue-open');
    if (openBtn && first) {
      openBtn.addEventListener('click', () => {
        if (typeof requestStageOpen === 'function') requestStageOpen(first.discId, first.stageId, '');
        navigate('discipline', first.discId, 'plan');
      });
    }
    root.appendChild(overdueBlock);
  }

  // Напоминания
  if (overdue.length || dueToday.length) {
    const block = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="clock"></span>Требуют внимания</div></div>');
    for (const { d, it } of overdue) {
      const r = el(`<div class="reminder overdue">
        <span class="icon" data-icon="alert"></span>
        <div class="rem-text"><strong>${escapeHtml(it.title)}</strong> — просрочено (срок был ${fmtDate(it.dueDate)})<div class="rem-sub">${escapeHtml(d.name)}</div></div>
      </div>`);
      r.querySelector('.rem-text').style.cursor = 'pointer';
      r.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      block.appendChild(r);
    }
    for (const { d, it } of dueToday) {
      const r = el(`<div class="reminder today">
        <span class="icon" data-icon="clock"></span>
        <div class="rem-text"><strong>${escapeHtml(it.title)}</strong> — срок сегодня<div class="rem-sub">${escapeHtml(d.name)}</div></div>
      </div>`);
      r.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      block.appendChild(r);
    }
    root.appendChild(block);
  }

  const dueMistakes = getDueMistakes();
  if (dueMistakes.length) {
    const topics = [...new Set(dueMistakes.map(m => m.topic))].slice(0, 3).join(', ');
    const srsReminder = el(`<div class="reminder today" style="cursor:pointer">
      <span class="icon" data-icon="target"></span>
      <div class="rem-text"><strong>Работа над ошибками:</strong> ${dueMistakes.length} заданий готовы к SRS-повторению<div class="rem-sub">${escapeHtml(topics)}</div></div>
    </div>`);
    srsReminder.addEventListener('click', () => navigate('mistakes'));
    root.appendChild(srsReminder);
  }

  // График активности (12 недель)
  const act = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="activity"></span>Активность за 12 недель</div></div>`);
  renderActivityHeatmap(act);
  root.appendChild(act);

  // Виджет достижений
  const s = getAch();
  const xp = totalXP();
  const rank = rankInfo(xp);
  const recent = Object.entries(s.unlocked).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([id]) => GENERIC_ACHIEVEMENTS.find(x => x.id === id)).filter(Boolean);
  const wid = el(`<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="award"></span>Достижения</div></div>`);
  const collection = typeof getAchievementCollection === 'function' ? getAchievementCollection() : null;
  const widCard = el(`<div class="ach-widget">
    <div class="ach-widget-rank">
      <div class="ach-widget-title"><span class="ach-widget-avatar">${avatarHTML(getProfile())}</span> ${rank.name} · ${xp} XP</div>
      ${collection ? `<span class="ach-widget-count" title="Открыто ачивок">${collection.unlocked}/${collection.total}</span>` : ''}
      <div class="progressbar"><div style="width:${rank.pct}%"></div></div>
      <div class="disc-meta" style="margin-top:6px">${rank.next ? `до ранга «${rank.next.name}»: ещё ${rank.next.min - xp} XP` : 'максимальный ранг'}</div>
    </div>
    <div class="ach-widget-list"></div>
  </div>`);
  const widList = widCard.querySelector('.ach-widget-list');
  if (recent.length) {
    for (const a of recent) {
      widList.appendChild(el(`<div class="ach-widget-item"><span class="icon" data-icon="${a.icon}"></span>${escapeHtml(a.name)}</div>`));
    }
  } else {
    widList.appendChild(el('<div class="disc-meta">Ачивок пока нет — закройте первый этап плана!</div>'));
  }
  widCard.addEventListener('click', () => navigate('profile'));
  wid.appendChild(widCard);
  // «Почти готово»: ближайшие к получению счётчиковые ачивки
  const almost = achAlmostDone(s);
  if (almost.length) {
    const almostBlock = el(`<section class="dash-almost">
      <h3>Почти готово</h3>
      <ul></ul>
    </section>`);
    const almostList = almostBlock.querySelector('ul');
    for (const a of almost) {
      const item = el(`<li class="dash-almost__item">
        <span class="dash-almost__title">${escapeHtml(a.title)}</span>
        <span class="dash-almost__hint">ещё ${a.remaining} ${escapeHtml(pluralize(a.remaining, a.unitForms))} до «${escapeHtml(a.genitive || a.title)}»</span>
        ${achBarHTML(a.current, a.threshold, `${a.title}: ${a.current} из ${a.threshold}`, { showLabel: true })}
      </li>`);
      item.addEventListener('click', () => navigate('profile'));
      almostList.appendChild(item);
    }
    wid.appendChild(almostBlock);
  }
  root.appendChild(wid);

  // Карточки дисциплин
  const dcards = el('<div class="dash-block"><div class="dash-block-title"><span class="icon" data-icon="book"></span>Мои дисциплины</div></div>');
  if (!list.length) {
    dcards.appendChild(el('<div class="empty-state"><span class="icon" data-icon="graduation"></span><div>Создайте первую дисциплину кнопкой «+» в панели слева</div></div>'));
  } else {
    const gridEl = el('<div class="disc-cards-grid"></div>');
    for (const d of list) {
      const total = d.plan ? d.plan.items.length : 0;
      const done = d.plan ? d.plan.items.filter(i => i.status === 'done').length : 0;
      const pct = total ? Math.round(done / total * 100) : 0;
      const rp = disciplineRankProgress(d.id);
      const rankHtml = rp ? `<div class="rank-progress rank-progress--compact">
        <div class="rank-progress__head">
          <span class="rank-progress__rank">${escapeHtml(rp.current.title)}${rp.next ? ` → ${escapeHtml(rp.next.title)}` : ''}</span>
          <span class="rank-progress__xp">${rp.xpCurrent} / ${rp.xpNext} XP</span>
        </div>
        ${achBarHTML(rp.xpCurrent, rp.xpNext, rp.next ? `До ранга «${rp.next.genitive}»: ${rp.xpCurrent} из ${rp.xpNext} XP` : `Ранг «${rp.current.title}»: ${rp.xpCurrent} XP`, { showLabel: false, small: true })}
        <div class="rank-progress__hint">${rp.next ? `До «${escapeHtml(rp.next.genitive)}»: ${rp.xpRemaining} XP` : 'Максимальный ранг'}${rp.locked ? ' · откроется после экзамена' : ''}</div>
      </div>` : '';
      const frozen = typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d);
      const card = el(`<div class="disc-card${frozen ? ' disc-card--frozen' : ''}">
        <div class="disc-name"><span class="icon" data-icon="book"></span>${escapeHtml(d.name)}${frozen ? ' ' + freezeBadgeHtml() : ''}</div>
        <div class="disc-meta">${d.plan ? escapeHtml(d.plan.goal) : 'План ещё не создан'}</div>
        <div class="progressbar"><div style="width:${pct}%"></div></div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">${total ? `закрыто ${done} из ${total} · ${pct}%` : 'нажмите, чтобы начать'}</div>
        ${rankHtml}
      </div>`);
      card.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      gridEl.appendChild(card);
    }
    dcards.appendChild(gridEl);
  }
  root.appendChild(dcards);
  hydrateIcons(root);
  maybeAutoShowEveningSummary(root);
  if (dashPendingFocus) {
    const target = root.querySelector(dashPendingFocus);
    dashPendingFocus = '';
    if (target && typeof target.scrollIntoView === 'function') {
      try { target.scrollIntoView({ block: 'center' }); } catch { /* прокрутка не критична */ }
    }
  }
}


/* Карточка «Расход ИИ»: скрыта, если журнал пуст и лимиты не заданы */
function renderUsageCard() {
  if (typeof getUsageLog !== 'function' || typeof getUsageToday !== 'function') return null;
  const log = getUsageLog();
  const today = getUsageToday();
  const b = today.budget;
  const hasLimits = b.dayTokens > 0 || b.monthTokens > 0 || b.dayUsd > 0 || b.monthUsd > 0;
  if (!log.length && !hasLimits) return null;
  let pct = 0, progressLabel = '';
  if (b.dayTokens > 0) {
    pct = Math.min(100, Math.round(today.stats.totalTokens / b.dayTokens * 100));
    progressLabel = fmtTokens(today.stats.totalTokens) + ' из ' + fmtTokens(b.dayTokens) + ' токенов';
  } else if (b.dayUsd > 0) {
    pct = Math.min(100, Math.round(today.stats.costUsd / b.dayUsd * 100));
    progressLabel = fmtUsd(today.stats.costUsd) + ' из ' + fmtUsd(b.dayUsd);
  }
  const card = el(`<div class="dash-block usage-card">
    <div class="dash-block-title"><span class="icon" data-icon="activity"></span>Расход ИИ за сегодня</div>
    <div class="usage-card-body">
      <div class="usage-card-main">${escapeHtml(fmtTokens(today.stats.totalTokens))} токенов · ${escapeHtml(fmtUsd(today.stats.costUsd))}</div>
      <div class="disc-meta">запросов: ${today.stats.calls}${today.stats.estimatedTokens ? ' · оценка по длине текста: ' + escapeHtml(fmtTokens(today.stats.estimatedTokens)) : ''}</div>
      ${progressLabel ? `<div class="progressbar" style="margin-top:8px"><div style="width:${pct}%"></div></div><div class="disc-meta" style="margin-top:4px">${escapeHtml(progressLabel)}</div>` : ''}
    </div>
  </div>`);
  card.style.cursor = 'pointer';
  card.addEventListener('click', () => { if (typeof openSettingsTab === 'function') openSettingsTab('usage'); });
  return card;
}
