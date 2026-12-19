'use strict';

/* ================= Календарь: экран, DnD, модалки ================= */

let calendarViewDate = null;
let calendarFilterDisc = 'all';
/* Chromium отдаёт getData() только в dragstart/drop, а в dragover возвращает ''.
   Поэтому полезная нагрузка запоминается при старте перетаскивания. */
let calendarDragPayload = null;

function calendarCurrentYear() { return new Date(calendarToday()).getFullYear(); }

function calendarWeekTitle(start) {
  const days = getWeekDays(start);
  if (!days.length) return '';
  const a = days[0], b = days[6];
  const year = (a.getFullYear() !== calendarCurrentYear() || b.getFullYear() !== calendarCurrentYear()) ? ` ${b.getFullYear()}` : '';
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${CALENDAR_MONTHS[a.getMonth()]}${year}`;
  return `${a.getDate()} ${CALENDAR_MONTHS[a.getMonth()]} – ${b.getDate()} ${CALENDAR_MONTHS[b.getMonth()]}${year}`;
}

function calendarMonthTitle(date) {
  return `${CALENDAR_MONTHS_NOM[date.getMonth()]} ${date.getFullYear()}`;
}

function renderCalendar() {
  const root = document.getElementById('view-calendar');
  if (!root) return;
  const settings = getCalendarSettings();
  if (!calendarViewDate) calendarViewDate = new Date(calendarToday());
  root.innerHTML = '';
  root.classList.toggle('view-calendar--month', settings.viewMode === 'month');

  const weekStart = getWeekStart(calendarViewDate, settings.firstDayOfWeek);
  const title = settings.viewMode === 'month' ? calendarMonthTitle(calendarViewDate) : calendarWeekTitle(weekStart);

  const toolbar = el(`<div class="cal-toolbar">
    <div class="cal-nav">
      <button class="btn small cal-prev" title="Предыдущий период (Ctrl+Shift+←)">‹</button>
      <div class="cal-title">${escapeHtml(title)}</div>
      <button class="btn small cal-next" title="Следующий период (Ctrl+Shift+→)">›</button>
      <button class="btn small cal-today">Сегодня</button>
    </div>
    <div class="cal-tools">
      <select class="cal-filter" title="Фильтр по дисциплине"></select>
      <div class="cal-mode">
        <button class="btn small${settings.viewMode === 'week' ? ' primary' : ''}" data-mode="week">Неделя</button>
        <button class="btn small${settings.viewMode === 'month' ? ' primary' : ''}" data-mode="month">Месяц</button>
      </div>
    </div>
  </div>`);

  const filter = toolbar.querySelector('.cal-filter');
  filter.appendChild(el('<option value="all">Все дисциплины</option>'));
  for (const d of store.disciplines) {
    if (!d.plan || !Array.isArray(d.plan.items) || !d.plan.items.length) continue;
    const opt = el(`<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`);
    filter.appendChild(opt);
  }
  filter.value = calendarFilterDisc;
  if (filter.value !== calendarFilterDisc) { calendarFilterDisc = 'all'; filter.value = 'all'; }
  filter.addEventListener('change', () => { calendarFilterDisc = filter.value; renderCalendar(); });

  toolbar.querySelector('.cal-prev').addEventListener('click', () => calendarShiftPeriod(-1));
  toolbar.querySelector('.cal-next').addEventListener('click', () => calendarShiftPeriod(1));
  toolbar.querySelector('.cal-today').addEventListener('click', () => calendarGoToday());
  toolbar.querySelectorAll('[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      setCalendarSettings({ viewMode: btn.dataset.mode });
      renderCalendar();
    });
  });
  root.appendChild(toolbar);

  const withPlan = store.disciplines.filter(d => d.plan && Array.isArray(d.plan.items) && d.plan.items.length);
  if (!withPlan.length) {
    root.appendChild(calendarEmptyState());
  } else if (settings.viewMode === 'month') {
    root.appendChild(renderMonthGrid(calendarViewDate.getFullYear(), calendarViewDate.getMonth()));
    root.appendChild(renderLoadBar(calendarMonthLoadColumns()));
  } else {
    root.appendChild(renderWeekGrid(weekStart));
    root.appendChild(renderLoadBar(getWeekLoad(weekStart).days));
  }

  root.appendChild(renderUndatedSection());
  root.appendChild(renderCalendarSettings());
  if (typeof hydrateIcons === 'function') hydrateIcons(root);
}

function calendarEmptyState() {
  const block = el(`<div class="empty-state">
    <span class="icon" data-icon="calendar"></span>
    <div>Пока нет плана с этапами.<br>Создайте программу обучения — этапы сразу появятся в календаре.</div>
  </div>`);
  const controls = el('<div class="controls" style="justify-content:center;margin-top:16px"></div>');
  const first = store.disciplines[0];
  const btn = el('<button class="btn primary">Сгенерировать план</button>');
  btn.addEventListener('click', () => {
    if (first) navigate('discipline', first.id, 'plan');
    else navigate('dashboard');
  });
  controls.appendChild(btn);
  block.appendChild(controls);
  return block;
}

function calendarFilterEntries(entries) {
  const settings = getCalendarSettings();
  return entries.filter(e => {
    if (calendarFilterDisc !== 'all' && e.discId !== calendarFilterDisc) return false;
    if (!settings.showCompleted && e.completed) return false;
    return true;
  });
}

function renderWeekGrid(weekStart) {
  const settings = getCalendarSettings();
  const start = getWeekStart(weekStart, settings.firstDayOfWeek);
  const load = getWeekLoad(start);
  const entries = collectStageEntries();
  const grid = el('<div class="cal-grid cal-grid--week"></div>');
  for (const day of load.days) grid.appendChild(renderDayCell(day, 0, entries));
  return grid;
}

function renderMonthGrid(year, month) {
  const settings = getCalendarSettings();
  const load = getMonthLoad(year, month);
  const entries = collectStageEntries();
  const grid = el('<div class="cal-grid cal-grid--month"></div>');
  for (const day of load.days) {
    const cell = renderDayCell(day, 3, entries);
    cell.classList.toggle('cal-day--outside', !day.inMonth);
    cell.dataset.month = day.inMonth ? 'current' : 'other';
    grid.appendChild(cell);
  }
  return grid;
}

function renderDayCell(day, limit, allEntries) {
  const settings = getCalendarSettings();
  const today = dayKey(calendarToday());
  const cell = el(`<div class="cal-day" data-day="${day.key}">
    <div class="cal-day-head">
      <span class="cal-dow">${CALENDAR_DOW[day.date.getDay()]}</span>
      <span class="cal-date">${day.date.getDate()}</span>
    </div>
    <div class="cal-day-body"></div>
  </div>`);
  cell.classList.toggle('cal-day--today', day.key === today);
  cell.classList.toggle('cal-day--weekend', day.date.getDay() === 0 || day.date.getDay() === 6);
  cell.classList.toggle('cal-day--overload', !!day.overload);

  const source = Array.isArray(allEntries) ? allEntries.filter(e => e.dueKey === day.key).sort(calendarSortEntries) : getStagesForDay(day.key);
  const entries = calendarFilterEntries(source);
  const body = cell.querySelector('.cal-day-body');
  const shown = limit > 0 ? entries.slice(0, limit) : entries;
  for (const entry of shown) body.appendChild(calendarChip(entry));
  if (limit > 0 && entries.length > limit) {
    body.appendChild(el(`<div class="cal-day-more">+${entries.length - limit}</div>`));
  }
  attachCalendarDrop(cell, day.key);
  return cell;
}

function calendarChip(entry) {
  const settings = getCalendarSettings();
  const today = dayKey(calendarToday());
  const frozen = !!entry.frozen || (typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(getDiscipline(entry.discId)));
  const status = entry.completed ? 'завершено' : frozen ? 'Заморожен' : entry.dueKey && entry.dueKey < today ? 'просрочено' : entry.dueKey === today ? 'сегодня' : '';
  const chip = el(`<div class="cal-stage-chip${entry.completed ? ' cal-stage-chip--done' : ''}${status === 'просрочено' ? ' cal-stage-chip--overdue' : ''}${frozen ? ' cal-stage-chip--frozen' : ''}" tabindex="0" role="button" draggable="false" title="${escapeHtml(entry.discName + ' · ' + entry.title + (frozen ? ' · курс заморожен' : ''))}">
    <span class="cal-chip-title">${escapeHtml(entry.title)}</span>
    ${status ? `<span class="cal-chip-status">${status}</span>` : ''}
  </div>`);
  chip.style.setProperty('--cal-color', entry.color);
  chip.dataset.disc = entry.discId;
  chip.dataset.stage = entry.stageId;

  if (!entry.completed && !frozen) {
    chip.setAttribute('draggable', 'true');
    chip.addEventListener('dragstart', e => {
      calendarDragPayload = { discId: entry.discId, stageId: entry.stageId };
      chip.classList.add('cal-chip--dragging');
      if (!e.dataTransfer) return;
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', `${entry.discId}::${entry.stageId}`);
        e.dataTransfer.setData('application/x-ai-tutor-stage', `${entry.discId}::${entry.stageId}`);
      } catch { /* отдельные платформы запрещают setData */ }
    });
    chip.addEventListener('dragend', () => {
      calendarDragPayload = null;
      chip.classList.remove('cal-chip--dragging');
      clearCalendarDropClasses();
    });
  }
  chip.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openStageDateEditor(entry.discId, entry.stageId);
    }
  });
  if (settings.showCompleted === false && entry.completed) chip.classList.add('hidden');
  return chip;
}

function calendarReadPayload(e) {
  if (calendarDragPayload) return calendarDragPayload;
  try {
    const dt = e && e.dataTransfer;
    if (!dt) return null;
    let raw = '';
    try { raw = dt.getData('application/x-ai-tutor-stage') || dt.getData('text/plain'); } catch { raw = ''; }
    const m = /^([^:]+)::(.+)$/.exec(String(raw || ''));
    return m ? { discId: m[1], stageId: m[2] } : null;
  } catch {
    return null;
  }
}

function clearCalendarDropClasses() {
  document.querySelectorAll('.cal-day--drop, .cal-day--drop-invalid').forEach(node => {
    node.classList.remove('cal-day--drop', 'cal-day--drop-invalid');
  });
}

function attachCalendarDrop(cell, key) {
  cell.addEventListener('dragover', e => {
    const payload = calendarReadPayload(e);
    if (!payload) return;
    const check = planStageMove(payload.discId, payload.stageId, key);
    if (check.ok) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      cell.classList.add('cal-day--drop');
      cell.classList.remove('cal-day--drop-invalid');
    } else {
      cell.classList.remove('cal-day--drop');
      cell.classList.add('cal-day--drop-invalid');
    }
  });
  cell.addEventListener('dragleave', e => {
    if (e.relatedTarget && cell.contains(e.relatedTarget)) return;
    cell.classList.remove('cal-day--drop', 'cal-day--drop-invalid');
  });
  cell.addEventListener('drop', e => {
    e.preventDefault();
    const payload = calendarReadPayload(e);
    calendarDragPayload = null;
    clearCalendarDropClasses();
    if (!payload) return;
    const result = setStageDueDate(payload.discId, payload.stageId, key);
    if (!result.ok) calendarToast(result.error || 'Не удалось перенести срок', null, 'bad');
  });
}

function renderLoadBar(days) {
  const settings = getCalendarSettings();
  const block = el(`<div class="cal-load">
    <div class="cal-load-title">Загрузка <span class="cal-load-cap">норма: ${settings.dayCapacity} этапа/день</span></div>
    <div class="cal-load-days"></div>
  </div>`);
  const row = block.querySelector('.cal-load-days');
  for (const day of days) {
    const pct = Math.min(100, Math.round((day.open / Math.max(1, settings.dayCapacity)) * 100));
    const item = el(`<div class="cal-load-day${day.overload ? ' cal-load-day--over' : ''}" title="${day.key}: ${day.open} из ${settings.dayCapacity}">
      <span class="cal-load-dow">${CALENDAR_DOW[day.date.getDay()]}</span>
      <span class="cal-load-bar"><i style="width:${pct}%"></i></span>
      <b>${day.open}</b>
    </div>`);
    row.appendChild(item);
  }
  return block;
}

function calendarMonthLoadColumns() {
  const load = getMonthLoad(calendarViewDate.getFullYear(), calendarViewDate.getMonth());
  return load.days.filter(day => day.inMonth);
}

function renderUndatedSection() {
  const entries = calendarFilterEntries(getUndatedStages());
  const block = el(`<div class="cal-undated">
    <div class="cal-undated-title">Без срока <span class="badge">${entries.length}</span></div>
    <div class="cal-undated-list"></div>
  </div>`);
  const list = block.querySelector('.cal-undated-list');
  if (!entries.length) {
    list.appendChild(el('<div class="cal-undated-empty">Все этапы имеют срок. Перетащите этап на день или нажмите Enter на карточке.</div>'));
  } else {
    for (const entry of entries) list.appendChild(calendarChip(entry));
  }
  return block;
}

/* ---------- Настройки календаря ---------- */
function renderCalendarSettings() {
  const settings = getCalendarSettings();
  const panel = el(`<details class="cal-settings" id="calendar-settings">
    <summary>Настройки календаря</summary>
    <div class="cal-settings-grid">
      <label>Первый день недели
        <select data-cal-setting="firstDayOfWeek">
          <option value="1">Понедельник</option>
          <option value="0">Воскресенье</option>
        </select>
      </label>
      <label>Этапов в день до перегруза
        <input type="number" min="1" max="50" step="1" data-cal-setting="dayCapacity">
      </label>
      <label>Дней на этап по умолчанию
        <input type="number" min="1" max="60" step="1" data-cal-setting="defaultStageDays">
      </label>
      <label class="cal-settings-check"><input type="checkbox" data-cal-setting="showCompleted"> Показывать завершённые</label>
      <label class="cal-settings-check"><input type="checkbox" data-cal-setting="skipWeekendsInAuto"> Пропускать выходные в авто-распределении</label>
      <div class="cal-settings-workdays">
        <span>Рабочие дни:</span>
        <div class="cal-workday-list"></div>
      </div>
    </div>
  </details>`);

  const set = (name, value) => {
    setCalendarSettings({ [name]: value });
    renderCalendar();
  };
  panel.querySelector('[data-cal-setting="firstDayOfWeek"]').value = String(settings.firstDayOfWeek);
  panel.querySelector('[data-cal-setting="firstDayOfWeek"]').addEventListener('change', e => set('firstDayOfWeek', Number(e.target.value) === 0 ? 0 : 1));
  panel.querySelector('[data-cal-setting="dayCapacity"]').value = String(settings.dayCapacity);
  panel.querySelector('[data-cal-setting="dayCapacity"]').addEventListener('change', e => set('dayCapacity', e.target.value));
  panel.querySelector('[data-cal-setting="defaultStageDays"]').value = String(settings.defaultStageDays);
  panel.querySelector('[data-cal-setting="defaultStageDays"]').addEventListener('change', e => set('defaultStageDays', e.target.value));
  panel.querySelector('[data-cal-setting="showCompleted"]').checked = settings.showCompleted;
  panel.querySelector('[data-cal-setting="showCompleted"]').addEventListener('change', e => set('showCompleted', e.target.checked));
  panel.querySelector('[data-cal-setting="skipWeekendsInAuto"]').checked = settings.skipWeekendsInAuto;
  panel.querySelector('[data-cal-setting="skipWeekendsInAuto"]').addEventListener('change', e => set('skipWeekendsInAuto', e.target.checked));

  const wdList = panel.querySelector('.cal-workday-list');
  const order = [1, 2, 3, 4, 5, 6, 0];
  for (const day of order) {
    const idx = CALENDAR_DOW[day];
    const label = el(`<label class="cal-workday"><input type="checkbox" value="${day}"> ${idx}</label>`);
    const box = label.querySelector('input');
    box.checked = settings.workdays.includes(day);
    box.addEventListener('change', () => {
      const values = [...wdList.querySelectorAll('input:checked')].map(x => Number(x.value));
      if (!values.length) { box.checked = true; return; }
      setCalendarSettings({ workdays: values });
      renderCalendar();
    });
    wdList.appendChild(label);
  }
  return panel;
}

/* ---------- Периоды ---------- */
function calendarShiftPeriod(delta) {
  const settings = getCalendarSettings();
  if (!current || current.type !== 'calendar') navigate('calendar');
  if (!calendarViewDate) calendarViewDate = new Date(calendarToday());
  if (settings.viewMode === 'month') {
    calendarViewDate = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + delta, 1);
  } else {
    calendarViewDate = addDays(calendarViewDate, delta * 7);
  }
  renderCalendar();
  return true;
}

function calendarGoToday() {
  calendarViewDate = new Date(calendarToday());
  renderCalendar();
  return true;
}

/* ---------- Модалка выбора даты ---------- */
function openStageDateEditor(discId, stageId) {
  const d = getDiscipline(discId);
  const item = d && d.plan && Array.isArray(d.plan.items) ? d.plan.items.find(i => i.id === stageId) : null;
  if (!item) return null;
  if (item.status === 'done') {
    calendarToast('Завершённый этап нельзя перенести', null, 'bad');
    return null;
  }
  showInputModal(`Срок этапа: ${item.title}`, 'ГГГГ-ММ-ДД', value => {
    const result = setStageDueDate(discId, stageId, value);
    if (!result.ok) calendarToast(result.error || 'Не удалось изменить срок', null, 'bad');
  }, {
    type: 'date',
    value: stageDueKey(item) || dayKey(calendarToday()),
    min: dayKey(calendarToday()),
    okLabel: 'Сохранить'
  });
  return true;
}

/* ---------- Модалка авто-распределения ---------- */
function openAutoDistributeModal(discId) {
  const d = getDiscipline(discId);
  if (!d || !d.plan || !Array.isArray(d.plan.items) || !d.plan.items.length) {
    calendarToast('В плане нет этапов', null, 'bad');
    return null;
  }
  const settings = getCalendarSettings();
  const today = calendarToday();
  let startKey = dayKey(today);
  if (settings.skipWeekendsInAuto) {
    let start = new Date(today);
    let guard = 0;
    while (!settings.workdays.includes(start.getDay()) && guard++ < 21) start = addDays(start, 1);
    startKey = dayKey(start);
  }
  const defaultMode = d.plan.deadline ? 'byFinish' : 'byDuration';
  const finishValue = parseDayKey(d.plan.deadline) ? d.plan.deadline : dayKey(addDays(today, 30));

  const overlay = el(`<div class="modal-overlay">
    <div class="modal cal-modal">
      <h3>Авто-распределить: ${escapeHtml(d.name)}</h3>
      <p class="hint">Этапы получат сроки по порядку плана. Завершённые не меняются, начатые — по желанию.</p>
      <div class="cal-auto-form">
        <label>Старт <input type="date" class="cal-auto-start" value="${startKey}"></label>
        <div class="cal-auto-mode">
          <label><input type="radio" class="cal-auto-by-finish" name="cal-auto-mode"> По дате финиша</label>
          <label><input type="radio" class="cal-auto-by-duration" name="cal-auto-mode"> По длительности этапа</label>
        </div>
        <label class="cal-auto-finish-row">Финиш <input type="date" class="cal-auto-finish" value="${escapeHtml(finishValue)}"></label>
        <label class="cal-auto-days-row">Дней на этап <input type="number" min="1" max="60" class="cal-auto-days" value="${settings.defaultStageDays}"></label>
        <label class="cal-auto-check"><input type="checkbox" class="cal-auto-weekends" checked> Пропускать выходные</label>
        <label class="cal-auto-check"><input type="checkbox" class="cal-auto-keep"> Не трогать начатые этапы</label>
      </div>
      <div class="cal-auto-preview"></div>
      <div class="modal-actions">
        <button class="btn modal-cancel">Отмена</button>
        <button class="btn primary cal-auto-apply">Применить</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);

  const startInput = overlay.querySelector('.cal-auto-start');
  const finishInput = overlay.querySelector('.cal-auto-finish');
  const daysInput = overlay.querySelector('.cal-auto-days');
  const weekendsBox = overlay.querySelector('.cal-auto-weekends');
  const keepBox = overlay.querySelector('.cal-auto-keep');
  const finishRadio = overlay.querySelector('.cal-auto-by-finish');
  const durationRadio = overlay.querySelector('.cal-auto-by-duration');
  const preview = overlay.querySelector('.cal-auto-preview');
  const applyBtn = overlay.querySelector('.cal-auto-apply');

  weekendsBox.checked = settings.skipWeekendsInAuto;
  if (defaultMode === 'byFinish') finishRadio.checked = true; else durationRadio.checked = true;

  const readOpts = () => ({
    startDate: startInput.value,
    mode: finishRadio.checked ? 'byFinish' : 'byDuration',
    finishDate: finishInput.value,
    stageDays: daysInput.value,
    skipWeekends: weekendsBox.checked,
    keepStarted: keepBox.checked
  });

  const syncRows = () => {
    const byFinish = finishRadio.checked;
    overlay.querySelector('.cal-auto-finish-row').classList.toggle('hidden', !byFinish);
    overlay.querySelector('.cal-auto-days-row').classList.toggle('hidden', byFinish);
    daysInput.disabled = byFinish;
  };

  const refresh = () => {
    syncRows();
    const plan = autoDistributePlan(discId, readOpts());
    preview.innerHTML = '';
    if (!plan.ok) {
      preview.appendChild(el(`<div class="cal-auto-error">${escapeHtml(plan.error)}</div>`));
      applyBtn.disabled = true;
      return;
    }
    applyBtn.disabled = !plan.changes.length;
    if (!plan.changes.length) {
      preview.appendChild(el('<div class="cal-auto-error">Сроки уже соответствуют параметрам.</div>'));
      return;
    }
    const table = el('<table class="cal-auto-table"><thead><tr><th>Этап</th><th>Было</th><th>Станет</th></tr></thead><tbody></tbody></table>');
    const tbody = table.querySelector('tbody');
    for (const ch of plan.changes) {
      const changed = ch.from !== ch.to;
      tbody.appendChild(el(`<tr class="${changed ? 'cal-auto-changed' : ''}">
        <td>${escapeHtml(ch.title)}</td>
        <td>${escapeHtml(ch.from || '—')}</td>
        <td>${escapeHtml(ch.to)}</td>
      </tr>`));
    }
    preview.appendChild(table);
    if (plan.warnings && plan.warnings.length) {
      for (const w of plan.warnings) preview.appendChild(el(`<div class="cal-auto-warning">${escapeHtml(w)}</div>`));
    }
  };

  overlay.querySelectorAll('.cal-auto-form input').forEach(input => {
    input.addEventListener('change', refresh);
    input.addEventListener('input', refresh);
  });

  const close = () => overlay.remove();
  overlay.querySelector('.modal-cancel').addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  applyBtn.addEventListener('click', () => {
    const plan = autoDistributePlan(discId, readOpts());
    if (!plan.ok) { calendarToast(plan.error, null, 'bad'); return; }
    if (!plan.changes.length) { calendarToast('Сроки уже распределены'); return; }
    close();
    showConfirmModal('Применить распределение?', `Изменится этапов: ${plan.changes.length}. Сроки можно будет отменить тостом.`, () => {
      applyAutoDistribute(discId, plan.changes);
    });
  });

  refresh();
  return overlay;
}

/* ---------- Бейдж, тосты, обновление ---------- */
function updateCalendarBadge() {
  const badge = document.getElementById('calendar-badge');
  if (!badge || typeof countOverdueStages !== 'function') return;
  const n = countOverdueStages();
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.classList.toggle('hidden', n === 0);
}

function calendarToast(text, withUndo, kind) {
  if (!text) return null;
  let toast = document.getElementById('calendar-toast');
  if (!toast) {
    toast = el('<div id="calendar-toast" class="cal-toast" role="status"></div>');
    document.body.appendChild(toast);
  }
  toast.className = 'cal-toast' + (kind === 'bad' ? ' cal-toast--bad' : '');
  toast.innerHTML = `<span class="cal-toast-text">${escapeHtml(text)}</span>` +
    (withUndo ? '<button class="btn small cal-toast-undo">Отменить</button>' : '');
  if (withUndo) {
    toast.querySelector('.cal-toast-undo').addEventListener('click', () => {
      if (undoLastCalendarChange()) toast.classList.remove('show');
    });
  }
  toast.classList.add('show');
  clearTimeout(calendarToast._t);
  calendarToast._t = setTimeout(() => toast.classList.remove('show'), 6000);
  return toast;
}

function refreshCalendarRelated() {
  if (typeof current !== 'undefined' && current && current.type === 'calendar' && typeof renderCalendar === 'function') renderCalendar();
  if (typeof renderSidebar === 'function') renderSidebar();
  if (typeof updateCalendarBadge === 'function') updateCalendarBadge();
  if (typeof current !== 'undefined' && current && current.type === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
}