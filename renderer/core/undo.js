'use strict';

/* ================= Единый стек отмены удалений ================= */
const UNDO_STACK_KEY = 'undo_stack';
const UNDO_LIMIT = 20;
const UNDO_MAX_PAYLOAD_BYTES = 200 * 1024;
const UNDO_TEXT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

let undoStack = [];
let undoSeq = 0;
let undoPruned = false;
const undoHandlers = new Map();

function undoClone(value) {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value));
}

function undoPayloadBytes(payload) {
  let json;
  try { json = JSON.stringify(payload); } catch { return Infinity; }
  if (typeof json !== 'string') return Infinity;
  if (typeof TextEncoder !== 'undefined') {
    try { return new TextEncoder().encode(json).length; } catch { /* фолбэк ниже */ }
  }
  return json.length;
}

function undoIsValidEntry(r) {
  return !!r && typeof r === 'object' && !Array.isArray(r) &&
    typeof r.id === 'string' && r.id &&
    typeof r.kind === 'string' && r.kind &&
    typeof r.label === 'string' &&
    Object.prototype.hasOwnProperty.call(r, 'payload') &&
    typeof r.ts === 'number' && Number.isFinite(r.ts);
}

function undoLoad() {
  let raw = null;
  try { raw = localStorage.getItem(UNDO_STACK_KEY); } catch (e) {
    appLog('undo_load_error', e && e.message);
    undoStack = [];
    return;
  }
  if (!raw) { undoStack = []; return; }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    appLog('undo_stack_corrupt', e && e.message);
    undoStack = [];
    try { safeSet(UNDO_STACK_KEY, '[]'); } catch { /* хранилище недоступно */ }
    return;
  }
  if (!Array.isArray(parsed)) {
    appLog('undo_stack_corrupt', 'undo_stack не является массивом');
    undoStack = [];
    try { safeSet(UNDO_STACK_KEY, '[]'); } catch { /* хранилище недоступно */ }
    return;
  }
  undoStack = parsed.filter(undoIsValidEntry).map(r => ({
    id: r.id,
    ts: r.ts,
    kind: r.kind,
    label: r.label,
    payload: r.payload,
    persisted: r.persisted !== false
  }));
  if (undoStack.length > UNDO_LIMIT) undoStack = undoStack.slice(-UNDO_LIMIT);
}

/* Записи с незарегистрированным kind отбрасываются после загрузки всех модулей:
   undo.js подключается раньше features/*, которые регистрируют обработчики. */
function undoEnsurePruned() {
  if (undoPruned) return;
  undoPruned = true;
  const before = undoStack.length;
  const filtered = undoStack.filter(e => undoHandlers.has(e.kind));
  if (filtered.length !== before) {
    undoStack = filtered;
    undoSave();
  }
}

function undoSave() {
  const data = undoStack
    .filter(e => e.persisted !== false)
    .map(e => ({ id: e.id, ts: e.ts, kind: e.kind, label: e.label, payload: e.payload, persisted: true }));
  safeSet(UNDO_STACK_KEY, JSON.stringify(data));
}

function undoToastText(entry) {
  const label = entry && entry.label ? entry.label : '';
  if (!label) return 'Удалено';
  if (entry.kind === 'stage.delete') return `${label} удалён`;
  return `${label} удалена`;
}

function undoShowToast(entry) {
  if (typeof showToast !== 'function') return null;
  return showToast(undoToastText(entry), {
    duration: 7000,
    action: {
      label: 'Отменить',
      onClick: async () => {
        const ok = await Undo.pop();
        if (ok && typeof showToast === 'function') {
          showToast('Действие отменено', { duration: 2000 });
        }
      }
    }
  });
}

function undoShowError(reason) {
  if (typeof showToast !== 'function') return;
  showToast('Не удалось отменить: ' + (reason || 'действие устарело'), { duration: 5000 });
}

function undoPurgePendingTexts() {
  return (async () => {
    try {
      if (typeof bookTextStore === 'undefined' || typeof store_books === 'undefined') return 0;
      if (typeof bookTextStore.all !== 'function') return 0;
      const all = await bookTextStore.all();
      const active = new Set((store_books.list || []).map(b => b.id));
      const pending = new Set(
        undoStack
          .filter(e => e.kind === 'book.delete')
          .map(e => e.payload && e.payload.book && e.payload.book.id)
          .filter(Boolean)
      );
      const now = Date.now();
      let removed = 0;
      for (const item of all || []) {
        const key = String(item && item.key != null ? item.key : '');
        if (!key.startsWith('book_')) continue;
        const id = key.slice(5);
        if (active.has(id)) continue;
        const val = item.value;
        if (!val || typeof val !== 'object' || val.deletedAt == null) continue;
        const deletedAt = Number(val.deletedAt);
        if (!Number.isFinite(deletedAt)) continue;
        if (!pending.has(id) || now - deletedAt > UNDO_TEXT_TTL_MS) {
          await bookTextStore.del(key);
          try { await bookTextStore.del('pdf_' + id); } catch { /* pdf не критичен */ }
          removed++;
        }
      }
      return removed;
    } catch (e) {
      appLog('undo_purge_error', e && e.message);
      return 0;
    }
  })();
}

function undoSafeCall(fn) {
  if (typeof fn !== 'function') return;
  try { fn(); } catch (e) { appLog('undo_refresh_error', e && e.message); }
}

function undoRefreshUI() {
  undoSafeCall(typeof renderSidebar === 'function' ? renderSidebar : null);
  undoSafeCall(typeof updateMistakesBadge === 'function' ? updateMistakesBadge : null);
  undoSafeCall(typeof updateCalendarBadge === 'function' ? updateCalendarBadge : null);
  const type = typeof current !== 'undefined' && current ? current.type : null;
  if (type === 'dashboard') undoSafeCall(typeof renderDashboard === 'function' ? renderDashboard : null);
  else if (type === 'discipline') undoSafeCall(typeof renderDiscipline === 'function' ? renderDiscipline : null);
  else if (type === 'books') undoSafeCall(typeof renderBooks === 'function' ? renderBooks : null);
  else if (type === 'book') undoSafeCall(typeof renderBook === 'function' ? renderBook : null);
  else if (type === 'calendar') undoSafeCall(typeof renderCalendar === 'function' ? renderCalendar : null);
  else if (type === 'profile') undoSafeCall(typeof renderProfile === 'function' ? renderProfile : null);
}

const Undo = {
  registerHandler(kind, restoreFn) {
    if (typeof kind !== 'string' || !kind || typeof restoreFn !== 'function') return false;
    undoHandlers.set(kind, restoreFn);
    return true;
  },

  push(input) {
    undoEnsurePruned();
    if (!input || typeof input.kind !== 'string' || !input.kind) return null;
    let payload;
    try { payload = undoClone(input.payload); }
    catch (e) { appLog('undo_push_error', e && e.message); return null; }
    const bytes = undoPayloadBytes(payload);
    const now = Date.now();
    const entry = {
      id: `u_${now}_${++undoSeq}`,
      ts: now,
      kind: input.kind,
      label: String(input.label || input.kind),
      payload,
      persisted: Number.isFinite(bytes) && bytes <= UNDO_MAX_PAYLOAD_BYTES
    };
    undoStack.push(entry);
    let evicted = false;
    while (undoStack.length > UNDO_LIMIT) {
      undoStack.shift();
      evicted = true;
    }
    undoSave();
    undoShowToast(entry);
    if (evicted) undoPurgePendingTexts();
    return entry;
  },

  last() {
    undoEnsurePruned();
    return undoStack.length ? undoStack[undoStack.length - 1] : null;
  },

  async pop() {
    undoEnsurePruned();
    const entry = undoStack.pop();
    if (!entry) return false;
    undoSave();
    const handler = undoHandlers.get(entry.kind);
    if (typeof handler !== 'function') {
      undoShowError('действие устарело');
      return false;
    }
    let result;
    try {
      result = await handler(entry.payload, entry);
    } catch (e) {
      appLog('undo_restore_error', `${entry.kind}: ${e && e.message}`);
      undoShowError(e && e.message ? e.message : 'действие устарело');
      return false;
    }
    if (!result) {
      undoShowError('действие устарело');
      return false;
    }
    undoRefreshUI();
    return true;
  },

  clear() {
    undoEnsurePruned();
    undoStack = [];
    undoSave();
  },

  list() {
    undoEnsurePruned();
    return undoStack.slice();
  },

  purgePendingTexts: undoPurgePendingTexts
};

window.Undo = Undo;

async function undoRunLastHotkey() {
  if (!Undo.last()) {
    if (typeof showToast === 'function') showToast('Нечего отменять', { duration: 2500 });
    return false;
  }
  return Undo.pop();
}

undoLoad();
