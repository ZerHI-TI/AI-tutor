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
        <span class="calendar-week-disc">${escapeHtml(entry.discName)}</span>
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

function renderDashboard() {
  checkOverduePenalties(); // списание XP за просроченные этапы
  if (typeof notifications !== 'undefined') notifications.rescan();
  const root = document.getElementById('view-dashboard');
  root.innerHTML = '';
  const list = store.disciplines;
  const today = Date.now();

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
  root.appendChild(el(`<h1><span class="icon" data-icon="home"></span>${greeting}!</h1>`));

  // Статистика
  let totalItems = 0, doneItems = 0, overdue = [], dueToday = [];
  for (const d of list) {
    if (!d.plan) continue;
    for (const it of d.plan.items) {
      totalItems++;
      if (it.status === 'done') doneItems++;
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

  if (typeof renderPomodoroCard === 'function') root.appendChild(renderPomodoroCard());
  root.appendChild(renderWeekCard());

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
  const widCard = el(`<div class="ach-widget">
    <div class="ach-widget-rank">
      <div class="ach-widget-title"><span class="ach-widget-avatar">${avatarHTML(getProfile())}</span> ${rank.name} · ${xp} XP</div>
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
      const card = el(`<div class="disc-card">
        <div class="disc-name"><span class="icon" data-icon="book"></span>${escapeHtml(d.name)}</div>
        <div class="disc-meta">${d.plan ? escapeHtml(d.plan.goal) : 'План ещё не создан'}</div>
        <div class="progressbar"><div style="width:${pct}%"></div></div>
        <div class="disc-meta" style="margin-top:8px;margin-bottom:0">${total ? `закрыто ${done} из ${total} · ${pct}%` : 'нажмите, чтобы начать'}</div>
      </div>`);
      card.addEventListener('click', () => navigate('discipline', d.id, 'plan'));
      gridEl.appendChild(card);
    }
    dcards.appendChild(gridEl);
  }
  root.appendChild(dcards);
  hydrateIcons(root);
}
