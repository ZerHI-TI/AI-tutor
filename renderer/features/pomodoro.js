'use strict';

/* ================= Pomodoro: виджет, оверлей, настройки ================= */
const POMODORO_MODE_LABELS = { focus: 'Фокус', short: 'Короткий перерыв', long: 'Длинный перерыв' };
const POMODORO_SETTING_FIELDS = [
  { key: 'focusMin', label: 'Фокус, мин' },
  { key: 'shortMin', label: 'Короткий перерыв, мин' },
  { key: 'longMin', label: 'Длинный перерыв, мин' },
  { key: 'longEvery', label: 'Длинный перерыв каждые, фокусов' },
  { key: 'dailyGoalSessions', label: 'Цель дня, сессий' }
];
const POMODORO_CHECK_FIELDS = [
  { key: 'autoStartBreak', label: 'Автоматически начинать перерыв' },
  { key: 'autoStartFocus', label: 'Автоматически начинать фокус' },
  { key: 'sound', label: 'Звуковой сигнал' },
  { key: 'notify', label: 'Системные уведомления' }
];
const POMODORO_FREEZE_OPTIONS = [0, 1, 2];

let pomodoroTitleBase = null;
let pomodoroUiReady = false;

function pomodoroFormatTime(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

function pomodoroModeLabel(mode) {
  return POMODORO_MODE_LABELS[mode] || POMODORO_MODE_LABELS.focus;
}

function pomodoroToggleLabel(state) {
  if (state.status === 'running') return 'Пауза';
  if (state.status === 'paused') return 'Продолжить';
  return 'Старт';
}

function pomodoroCycleDotsHtml(state) {
  const total = Math.max(2, Math.round(Number(getPomodoroSettings().longEvery) || 4));
  const done = Math.max(0, Math.min(total, Math.round(Number(state.cycleIndex) || 0)));
  let html = '';
  for (let i = 0; i < total; i++) html += `<span class="pomo-dot${i < done ? ' filled' : ''}"></span>`;
  return html;
}

/* ---------- Серия и заморозки: тексты ---------- */
function pomodoroNextMonthLabel(monthKey) {
  const parts = String(monthKey || '').split('-').map(Number);
  if (!parts[0] || !parts[1]) return '';
  const d = new Date(parts[0], parts[1] - 1, 1);
  d.setMonth(d.getMonth() + 1);
  try { return d.toLocaleDateString('ru-RU', { month: 'long' }); } catch { return ''; }
}

function pomodoroStreakText(streak) {
  if (!streak) return '';
  const forms = ACH_COUNTER_UNITS.pomodoroStreak;
  if (streak.current > 0) {
    return `Серия: ${streak.current} ${pluralize(streak.current, forms)} · Лучшее: ${streak.best} · Заморозки: ${streak.freezesLeft}/${streak.freezesTotal}`;
  }
  if (streak.isReturning) {
    return `Возвращение. Лучший результат: ${streak.best} ${pluralize(streak.best, forms)}.`;
  }
  return '';
}

/* Тултип сайдбар-таймера: обновляем не на каждом тике, а при смене состояния/перерисовке */
function updatePomodoroStreakTooltip(streak) {
  const widget = document.getElementById('sidebar-timer');
  if (!widget) return null;
  const info = streak || (typeof getStreakState === 'function' ? getStreakState() : null);
  if (!info || (!info.current && !info.best)) return null;
  widget.title = `Серия ${info.current} · Лучшее ${info.best}`;
  return widget.title;
}

function renderPomodoroFreezes(box) {
  const host = box || document.getElementById('settings-focus');
  const line = host && host.querySelector('.pomo-freezes-line');
  if (!line) return null;
  const freezes = getFreezesState();
  if (freezes.total === 0) line.textContent = 'Заморозки отключены';
  else if (freezes.left > 0) line.textContent = `Заморозки стрика: ${freezes.left}/${freezes.total} в этом месяце`;
  else line.textContent = `Заморозки закончились. Сбросятся 1 ${pomodoroNextMonthLabel(freezes.monthKey) || 'числа'}`;
  return line.textContent;
}

/* Тост «С возвращением» — один раз на дату и только если серия уже оборвана */
function pomodoroMaybeReturnToast() {
  if (typeof getStreakState !== 'function') return false;
  const streak = getStreakState();
  if (!streak.isReturning || streak.best <= 0) return false;
  const stored = getPomodoroStreak();
  if (!stored.lastDay) return false;
  const todayKey = pomodoroDateKey(pomodoroNow());
  if (stored.returnSeenFor === todayKey) return false;
  savePomodoroStreak({ ...stored, returnSeenFor: todayKey });
  return pomodoroToast('С возвращением!', `Лучший результат: ${streak.best} ${pluralize(streak.best, ACH_COUNTER_UNITS.pomodoroStreak)}`);
}

/* ---------- Виджет в сайдбаре ---------- */
function renderPomodoroWidget() {
  const sidebar = document.getElementById('sidebar');
  if (!sidebar) return null;
  let widget = document.getElementById('sidebar-timer');
  if (!widget) {
    widget = el(`<div id="sidebar-timer" class="sidebar-timer">
      <div class="st-head">
        <span class="icon" data-icon="clock"></span>
        <span class="st-mode">Фокус</span>
        <span class="st-time">25:00</span>
      </div>
      <div class="st-cycle"></div>
      <div class="st-actions">
        <button class="btn small st-toggle" type="button">Старт</button>
        <button class="icon-btn st-focus" type="button" aria-label="Режим фокуса" title="Режим фокуса"><span class="icon" data-icon="focus"></span></button>
      </div>
    </div>`);
    const footer = sidebar.querySelector('.sidebar-footer');
    if (footer) sidebar.insertBefore(widget, footer);
    else sidebar.appendChild(widget);
    widget.querySelector('.st-toggle').addEventListener('click', () => pomodoroToggle());
    widget.querySelector('.st-focus').addEventListener('click', () => togglePomodoroFocus());
    hydrateIcons(widget);
  }
  updatePomodoroWidget();
  return widget;
}

function updatePomodoroWidget() {
  const widget = document.getElementById('sidebar-timer');
  if (!widget) return;
  const state = pomodoroGetState();
  const modeEl = widget.querySelector('.st-mode');
  if (modeEl) modeEl.textContent = pomodoroModeLabel(state.mode);
  const timeEl = widget.querySelector('.st-time');
  if (timeEl) timeEl.textContent = pomodoroFormatTime(state.remainingSec);
  const toggle = widget.querySelector('.st-toggle');
  if (toggle) toggle.textContent = pomodoroToggleLabel(state);
  const cycle = widget.querySelector('.st-cycle');
  if (cycle) cycle.innerHTML = pomodoroCycleDotsHtml(state);
}

/* ---------- Focus-overlay ---------- */
function openPomodoroOverlay() {
  if (document.getElementById('focus-overlay')) return false;
  const overlay = el(`<div id="focus-overlay" class="focus-overlay" role="dialog" aria-modal="true" aria-label="Режим фокуса">
    <div class="focus-panel">
      <div class="focus-mode">Фокус</div>
      <div class="focus-time">25:00</div>
      <button class="focus-label" type="button" title="Изменить метку задачи"></button>
      <div class="focus-cycle"></div>
      <div class="focus-actions">
        <button class="btn primary focus-toggle" type="button">Пауза</button>
        <button class="btn focus-stop" type="button"><span class="icon" data-icon="stop"></span>Стоп</button>
        <button class="btn focus-skip" type="button">Пропустить</button>
      </div>
      <div class="focus-hint">Esc — выйти</div>
    </div>
  </div>`);
  document.body.appendChild(overlay);

  overlay.querySelector('.focus-label').addEventListener('click', editPomodoroLabel);
  overlay.querySelector('.focus-toggle').addEventListener('click', () => pomodoroToggle());
  overlay.querySelector('.focus-stop').addEventListener('click', () => pomodoroStop({ confirm: true }));
  overlay.querySelector('.focus-skip').addEventListener('click', () => pomodoroSkip());
  overlay.addEventListener('click', e => { if (e.target === overlay) closePomodoroOverlay(); });
  if (typeof navPushLayer === 'function') navPushLayer('focus-overlay', closePomodoroOverlay);

  hydrateIcons(overlay);
  updatePomodoroOverlay();
  const toggle = overlay.querySelector('.focus-toggle');
  if (toggle && typeof toggle.focus === 'function') toggle.focus();
  return true;
}

function closePomodoroOverlay() {
  if (typeof navPopLayer === 'function') navPopLayer('focus-overlay');
  const overlay = document.getElementById('focus-overlay');
  if (!overlay) return false;
  overlay.remove();
  return true;
}

function togglePomodoroFocus() {
  if (document.getElementById('focus-overlay')) {
    closePomodoroOverlay();
    return false;
  }
  return openPomodoroOverlay();
}

function editPomodoroLabel() {
  if (typeof showInputModal !== 'function') return false;
  const state = pomodoroGetState();
  showInputModal('Метка задачи', state.ctx.label || 'Например: глава 3, повторение', value => {
    pomodoroSetContext({ label: value });
    updatePomodoroOverlay();
  });
  return true;
}

function updatePomodoroOverlay() {
  const overlay = document.getElementById('focus-overlay');
  if (!overlay) return;
  const state = pomodoroGetState();
  const modeEl = overlay.querySelector('.focus-mode');
  if (modeEl) modeEl.textContent = pomodoroModeLabel(state.mode);
  const timeEl = overlay.querySelector('.focus-time');
  if (timeEl) timeEl.textContent = pomodoroFormatTime(state.remainingSec);
  const labelEl = overlay.querySelector('.focus-label');
  if (labelEl) labelEl.textContent = state.ctx.label || 'Без метки — нажмите, чтобы задать';
  const cycle = overlay.querySelector('.focus-cycle');
  if (cycle) cycle.innerHTML = pomodoroCycleDotsHtml(state);
  const toggle = overlay.querySelector('.focus-toggle');
  if (toggle) toggle.textContent = pomodoroToggleLabel(state);
}

/* ---------- Заголовок окна ---------- */
function pomodoroUpdateTitle() {
  if (pomodoroTitleBase == null) pomodoroTitleBase = document.title || 'AI-тьютор';
  const state = pomodoroGetState();
  if (state.status === 'running') document.title = `⏱ ${pomodoroFormatTime(state.remainingSec)} — ${pomodoroTitleBase}`;
  else if (state.status === 'paused') document.title = `⏸ ${pomodoroFormatTime(state.remainingSec)} — ${pomodoroTitleBase}`;
  else document.title = pomodoroTitleBase;
}

/* ---------- Настройки ---------- */
function renderPomodoroSettings() {
  const view = document.getElementById('view-settings');
  let box = document.getElementById('settings-focus');
  if (!box && view) {
    box = el(`<div class="settings-group" id="settings-focus" style="margin-top:24px;max-width:540px">
      <h3>Фокус (Pomodoro)</h3>
      <p class="hint">Длительности этапов, автопереходы, звук и цель дня. Изменения применяются сразу, перезапуск не нужен.</p>
      <div class="pomo-settings-grid">
        ${POMODORO_SETTING_FIELDS.map(f => {
          const [min, max] = POMODORO_LIMITS[f.key];
          return `<label>${f.label}<input type="number" min="${min}" max="${max}" step="1" data-pomo-setting="${f.key}"></label>`;
        }).join('')}
      </div>
      <div class="pomo-settings-checks">
        ${POMODORO_CHECK_FIELDS.map(f => `<label class="check-row"><input type="checkbox" data-pomo-bool="${f.key}"> ${f.label}</label>`).join('')}
      </div>
      <div class="pomo-freezes">
        <div class="pomo-freezes-line"></div>
        <label class="check-row">Заморозки серии в месяц
          <select data-pomo-setting="freezesPerMonth">${POMODORO_FREEZE_OPTIONS.map(v => `<option value="${v}">${v}</option>`).join('')}</select>
        </label>
        <p class="hint">Срабатывают автоматически при пропуске дня. Если пропуск не покрывается остатком целиком, заморозки не тратятся.</p>
      </div>
      <div class="controls" style="margin:14px 0 0">
        <button class="btn small pomo-settings-reset" type="button">Сбросить к дефолтам</button>
        <span class="hint pomo-settings-msg" style="margin:0"></span>
      </div>
    </div>`);
    const hotkeys = document.getElementById('settings-hotkeys');
    if (hotkeys && hotkeys.nextSibling) view.insertBefore(box, hotkeys.nextSibling);
    else view.appendChild(box);
  }
  if (!box) return null;

  const s = getPomodoroSettings();
  box.querySelectorAll('[data-pomo-setting]').forEach(input => { input.value = s[input.dataset.pomoSetting]; });
  box.querySelectorAll('[data-pomo-bool]').forEach(cb => { cb.checked = !!s[cb.dataset.pomoBool]; });
  renderPomodoroFreezes(box);

  if (!box.dataset.bound) {
    box.dataset.bound = '1';
    const msg = box.querySelector('.pomo-settings-msg');
    const flash = text => {
      if (!msg) return;
      msg.textContent = text;
      clearTimeout(flash._timer);
      flash._timer = setTimeout(() => { msg.textContent = ''; }, 2000);
    };
    const apply = (key, raw) => {
      const saved = savePomodoroSettings({ [key]: raw });
      const input = box.querySelector(`[data-pomo-setting="${key}"]`);
      if (input) input.value = saved[key];
      renderPomodoroFreezes(box);
      flash('Сохранено');
    };
    box.querySelectorAll('[data-pomo-setting]').forEach(input => {
      input.addEventListener('change', () => apply(input.dataset.pomoSetting, input.value));
    });
    box.querySelectorAll('[data-pomo-bool]').forEach(cb => {
      cb.addEventListener('change', () => {
        savePomodoroSettings({ [cb.dataset.pomoBool]: cb.checked });
        flash('Сохранено');
      });
    });
    const reset = box.querySelector('.pomo-settings-reset');
    if (reset) reset.addEventListener('click', () => {
      resetPomodoroSettings();
      renderPomodoroSettings();
      flash('Вернули значения по умолчанию');
    });
  }
  return box;
}

/* ---------- Карточка на дашборде ---------- */
function renderPomodoroCard() {
  const today = getFocusToday();
  const goal = Math.max(1, today.goal);
  const pct = Math.min(100, Math.round(today.sessions / goal * 100));
  const streak = typeof getStreakState === 'function' ? getStreakState() : null;
  const streakText = pomodoroStreakText(streak);
  const returning = !!streak && streak.isReturning;
  const returnHint = returning
    ? (streak.todayActive ? 'Начни новую серию — сегодня уже 1 день' : 'Начни новую серию — одна сессия, и день зачтён')
    : '';
  const block = el(`<div class="dash-block pomo-card">
    <div class="dash-block-title"><span class="icon" data-icon="clock"></span>Фокус сегодня</div>
    <div class="pomo-card-body">
      ${streakText ? `<div class="pomo-streak${returning ? ' pomo-streak--returning' : ''}">${escapeHtml(streakText)}</div>` : ''}
      ${returnHint ? `<div class="pomo-streak-hint">${escapeHtml(returnHint)}</div>` : ''}
      <div class="pomo-card-row">
        <div class="pomo-card-text">Фокус: <strong>${today.focusMin} мин</strong> · сессий ${today.sessions} / цель ${goal}</div>
        ${returning ? '<button class="btn small primary pomo-card-start" type="button">Начать серию</button>' : ''}
        <button class="btn small pomo-card-open" type="button"><span class="icon" data-icon="focus"></span>Режим фокуса</button>
      </div>
      <div class="progressbar"><div style="width:${pct}%"></div></div>
      <div class="disc-meta" style="margin-top:8px;margin-bottom:0">${today.sessions >= goal ? 'Цель дня выполнена' : `осталось ${goal - today.sessions} до цели`}</div>
    </div>
  </div>`);
  block.querySelector('.pomo-card-open').addEventListener('click', () => togglePomodoroFocus());
  const start = block.querySelector('.pomo-card-start');
  if (start) start.addEventListener('click', () => {
    pomodoroStart();
    if (typeof openPomodoroOverlay === 'function') openPomodoroOverlay();
  });
  updatePomodoroStreakTooltip(streak);
  hydrateIcons(block);
  return block;
}

/* ---------- Подписка и инициализация ---------- */
function pomodoroRefreshUi() {
  updatePomodoroWidget();
  updatePomodoroOverlay();
  pomodoroUpdateTitle();
}

function pomodoroRefreshViews() {
  pomodoroRefreshUi();
  updatePomodoroStreakTooltip();
  const type = typeof current !== 'undefined' && current ? current.type : null;
  if (type === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
  else if (type === 'profile' && typeof renderProfile === 'function') renderProfile();
}

function pomodoroInitUI() {
  if (pomodoroUiReady) return;
  pomodoroUiReady = true;
  renderPomodoroWidget();
  renderPomodoroSettings();
  pomodoroSubscribe(type => {
    if (type === 'complete' || type === 'stop') pomodoroRefreshViews();
    else pomodoroRefreshUi();
  });
  pomodoroRefreshUi();
  updatePomodoroStreakTooltip();
  pomodoroMaybeReturnToast();
  const notice = pomodoroTakeRestoreNotice();
  if (notice) pomodoroNotify(notice.title, notice.body);
}

pomodoroInitUI();