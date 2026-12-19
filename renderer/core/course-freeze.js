'use strict';

/* ================= Заморозка курса ================= */
function isDisciplineFrozen(disc) {
  if (!disc) return false;
  const f = disc.freeze && typeof disc.freeze === 'object' ? disc.freeze : null;
  return !!(f && f.active);
}

function effectiveCourseNow(disc, now) {
  const base = Number.isFinite(Number(now)) && now != null ? Number(now) : (typeof calendarToday === 'function' ? calendarToday() : Date.now());
  if (!isDisciplineFrozen(disc)) return base;
  const started = Number(disc.freeze && disc.freeze.startedAt);
  return Number.isFinite(started) && started > 0 ? Math.min(base, started) : base;
}

function freezeLocalDayKey(ts) {
  return typeof dayKey === 'function' ? dayKey(ts) : (typeof modelDayKey === 'function' ? modelDayKey(ts) : '');
}

function freezeDaySerial(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const check = new Date(y, mo - 1, d);
  if (check.getFullYear() !== y || check.getMonth() !== mo - 1 || check.getDate() !== d) return null;
  return Math.round(Date.UTC(y, mo - 1, d) / 86400000);
}

function freezeLocalDayDiff(fromKey, toKey) {
  const a = freezeDaySerial(fromKey);
  const b = freezeDaySerial(toKey);
  if (a == null || b == null) return 0;
  return Math.max(0, b - a);
}

function shiftTimestampLocalDays(ts, days) {
  const n = Math.round(Number(days) || 0);
  const value = Number(ts);
  if (!n || !Number.isFinite(value) || value <= 0) return ts;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return ts;
  d.setDate(d.getDate() + n);
  return d.getTime();
}

function freezeStateOf(disc) {
  return normalizeFreeze(disc && disc.freeze);
}

function freezeDiscipline(disc) {
  if (!disc) return false;
  const now = typeof calendarToday === 'function' ? calendarToday() : Date.now();
  const prev = freezeStateOf(disc);
  if (prev.active) return false;
  disc.freeze = {
    active: true,
    startedAt: now,
    startedDay: freezeLocalDayKey(now),
    totalDays: prev.totalDays || 0
  };
  if (typeof saveDiscipline === 'function') saveDiscipline(disc);
  return true;
}

function unfreezeDiscipline(disc) {
  if (!disc || !isDisciplineFrozen(disc)) return { ok: false, shiftDays: 0 };
  const now = typeof calendarToday === 'function' ? calendarToday() : Date.now();
  const freeze = freezeStateOf(disc);
  const todayKey = freezeLocalDayKey(now);
  const shiftDays = freezeLocalDayDiff(freeze.startedDay, todayKey);
  const startKey = freeze.startedDay;
  let shifted = 0;

  if (disc.plan && Array.isArray(disc.plan.items)) {
    for (const item of disc.plan.items) {
      if (!item || item.status === 'done') continue;
      const due = Number(item.dueDate);
      if (Number.isFinite(due) && due > 0 && startKey && freezeLocalDayKey(due) >= startKey) {
        item.dueDate = shiftTimestampLocalDays(due, shiftDays);
        shifted++;
      }
      const unlock = Number(item.unlockDate);
      if (Number.isFinite(unlock) && unlock > 0 && startKey && freezeLocalDayKey(unlock) >= startKey) {
        item.unlockDate = shiftTimestampLocalDays(unlock, shiftDays);
      }
    }
  }

  disc.freeze = {
    active: false,
    startedAt: 0,
    startedDay: '',
    totalDays: Math.max(0, (freeze.totalDays || 0) + shiftDays)
  };
  if (typeof saveDiscipline === 'function') saveDiscipline(disc);
  if (typeof checkOverduePenalties === 'function') {
    try { checkOverduePenalties(); } catch { /* пересчёт не должен ломать разморозку */ }
  }
  if (typeof updateCalendarBadge === 'function') {
    try { updateCalendarBadge(); } catch { /* пусто */ }
  }
  if (typeof updateMistakesBadge === 'function') {
    try { updateMistakesBadge(); } catch { /* пусто */ }
  }
  if (typeof refreshCalendarRelated === 'function') {
    try { refreshCalendarRelated(); } catch { /* пусто */ }
  }
  if (typeof notifications !== 'undefined' && notifications && typeof notifications.rescan === 'function') {
    try { notifications.rescan(); } catch { /* пусто */ }
  }
  return { ok: true, shiftDays, shifted, totalDays: disc.freeze.totalDays };
}

function freezeBadgeHtml() {
  return '<span class="freeze-badge" title="Курс заморожен"><span class="icon" data-icon="pause"></span>Заморожен</span>';
}

function toggleCourseFreeze(disc, onDone) {
  if (!disc) return;
  const frozen = isDisciplineFrozen(disc);
  const title = frozen ? 'Разморозить курс?' : 'Заморозить курс?';
  const message = frozen
    ? 'Сроки незавершённых этапов сдвинутся на число полных дней заморозки. Старые просрочки вернутся в расчёт.'
    : 'Пока курс заморожен, сроки не двигаются, новые этапы не открываются, просрочки и напоминания не начисляются.';
  const run = () => {
    let result = null;
    if (frozen) result = unfreezeDiscipline(disc);
    else freezeDiscipline(disc);
    if (typeof showToast === 'function') {
      if (frozen) showToast(result && result.shiftDays ? `Курс разморожен, сроки сдвинуты на ${result.shiftDays} дн.` : 'Курс разморожен');
      else showToast('Курс заморожен');
    }
    if (typeof renderSidebar === 'function') renderSidebar();
    if (typeof onDone === 'function') onDone(result);
  };
  if (typeof showConfirmModal === 'function') showConfirmModal(title, message, run);
  else run();
}

function renderFreezeControl(host, disc, onDone) {
  const frozen = isDisciplineFrozen(disc);
  const wrap = el(`<span class="freeze-control">${frozen ? freezeBadgeHtml() : ''}</span>`);
  const btn = el(`<button class="btn small freeze-btn" type="button"><span class="icon" data-icon="${frozen ? 'play' : 'pause'}"></span>${frozen ? 'Разморозить курс' : 'Заморозить курс'}</button>`);
  btn.addEventListener('click', () => toggleCourseFreeze(disc, onDone));
  wrap.appendChild(btn);
  host.appendChild(wrap);
  return wrap;
}
