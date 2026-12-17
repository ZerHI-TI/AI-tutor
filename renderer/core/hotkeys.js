'use strict';

/* ================= Горячие клавиши ================= */
const HOTKEYS_KEY = 'hotkeys';
const HOTKEYS_HISTORY_LIMIT = 50;
const HOTKEY_MODIFIER_KEYS = new Set(['control', 'shift', 'alt', 'meta', 'os', 'altgraph', 'capslock', 'fn', 'function', 'super', 'hyper', 'symbol']);
const HOTKEY_RESERVED_COMBOS = ['Escape', 'Shift+Enter', 'Ctrl+K'];

const ACTIONS = [
  { id: 'nav:cmdk', title: 'Командная палитра', section: 'Навигация', defaultCombo: 'Ctrl+K', reserved: true, informational: true },
  { id: 'nav:section:1', title: 'Дашборд', section: 'Навигация', defaultCombo: 'Ctrl+1', run: () => navigate('dashboard') },
  { id: 'nav:section:2', title: 'Практика', section: 'Навигация', defaultCombo: 'Ctrl+2', run: () => navigate('practice') },
  { id: 'nav:section:3', title: 'Проекты', section: 'Навигация', defaultCombo: 'Ctrl+3', run: () => navigate('projects') },
  { id: 'nav:section:4', title: 'Книги', section: 'Навигация', defaultCombo: 'Ctrl+4', run: () => navigate('books') },
  { id: 'nav:section:5', title: 'Ошибки', section: 'Навигация', defaultCombo: 'Ctrl+5', run: () => navigate('mistakes') },
  { id: 'nav:section:6', title: 'Профиль', section: 'Навигация', defaultCombo: 'Ctrl+6', run: () => navigate('profile') },
  { id: 'nav:section:7', title: 'Настройки', section: 'Навигация', defaultCombo: 'Ctrl+7', run: () => navigate('settings') },
  { id: 'nav:section:8', title: 'Календарь', section: 'Навигация', defaultCombo: 'Ctrl+8', run: () => navigate('calendar') },
  { id: 'nav:back', title: 'Назад по истории', section: 'Навигация', defaultCombo: 'Alt+ArrowLeft', run: () => navigateBack() },
  { id: 'nav:forward', title: 'Вперёд по истории', section: 'Навигация', defaultCombo: 'Alt+ArrowRight', run: () => navigateForward() },
  { id: 'calendar:prev', title: 'Предыдущая неделя', section: 'Навигация', defaultCombo: 'Ctrl+Shift+ArrowLeft', run: () => (typeof calendarShiftPeriod === 'function' ? calendarShiftPeriod(-1) : false) },
  { id: 'calendar:next', title: 'Следующая неделя', section: 'Навигация', defaultCombo: 'Ctrl+Shift+ArrowRight', run: () => (typeof calendarShiftPeriod === 'function' ? calendarShiftPeriod(1) : false) },
  { id: 'nav:sidebar', title: 'Свернуть / развернуть сайдбар', section: 'Навигация', defaultCombo: 'Ctrl+B', run: () => toggleSidebar() },
  { id: 'nav:help', title: 'Список горячих клавиш', section: 'Навигация', defaultCombo: 'Ctrl+/', run: () => toggleHotkeyHelp() },
  { id: 'undo.last', title: 'Отменить последнее действие', section: 'Навигация', defaultCombo: 'Ctrl+Z', run: () => undoRunLastHotkey() },
  { id: 'mindmap.open', title: 'Карта понятий (глава/этап)', section: 'Навигация', defaultCombo: 'Ctrl+Shift+M', run: () => (typeof openMindmapForContext === 'function' ? openMindmapForContext() : false) },
  { id: 'chat:send', title: 'Отправить сообщение', section: 'Чат', defaultCombo: 'Ctrl+Enter', run: () => sendActiveChat() },
  { id: 'chat:newline', title: 'Перенос строки', section: 'Чат', defaultCombo: 'Shift+Enter', reserved: true, informational: true },
  { id: 'chat:cancel', title: 'Отмена генерации / закрыть панель', section: 'Чат', defaultCombo: 'Escape', reserved: true, run: () => hotkeyEscape() },
  { id: 'chat:focus', title: 'Перейти к полю чата', section: 'Чат', defaultCombo: 'Alt+C', run: () => focusActiveChat() },
  { id: 'pomodoro.toggle', title: 'Старт/пауза таймера', section: 'Фокус', defaultCombo: 'Ctrl+Shift+P', run: () => pomodoroToggle() },
  { id: 'pomodoro.focus', title: 'Режим фокуса (оверлей)', section: 'Фокус', defaultCombo: 'Ctrl+Shift+O', run: () => togglePomodoroFocus() },
  { id: 'pomodoro.skip', title: 'Пропустить этап', section: 'Фокус', defaultCombo: '', run: () => pomodoroSkip() }
];

const HOTKEY_NAV_TITLES = {
  'nav-dashboard': ['Сегодня', 'nav:section:1'],
  'nav-calendar': ['Календарь', 'nav:section:8'],
  'nav-practice': ['Практика', 'nav:section:2'],
  'nav-projects': ['Проекты', 'nav:section:3'],
  'nav-books': ['Разбор книги', 'nav:section:4'],
  'nav-mistakes': ['Работа над ошибками', 'nav:section:5'],
  'nav-profile': ['Профиль', 'nav:section:6'],
  'nav-settings': ['Настройки', 'nav:section:7']
};

function hotkeyIsMac() {
  try {
    const nav = (typeof navigator !== 'undefined' && navigator) || (typeof window !== 'undefined' && window.navigator);
    const platform = nav ? String(nav.platform || nav.userAgent || '') : '';
    return /Mac|iPhone|iPad|iPod/i.test(platform);
  } catch {
    return false;
  }
}

function hotkeyNormKey(key) {
  if (key == null) return '';
  const k = String(key);
  if (k === 'Esc') return 'Escape';
  if (k === ' ') return 'Space';
  if (k.length === 1) return k.toLowerCase();
  return k;
}

function hotkeyEventKey(e) {
  if (!e) return '';
  const key = hotkeyNormKey(e.key);
  if (key && key !== 'Unidentified' && !HOTKEY_MODIFIER_KEYS.has(key.toLowerCase())) return key;
  const code = String(e.code || '');
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (code === 'Slash') return '/';
  if (code === 'Escape') return 'Escape';
  if (code === 'Enter' || code === 'NumpadEnter') return 'Enter';
  return '';
}

function parseCombo(combo) {
  if (typeof combo !== 'string' || !combo.trim()) return null;
  const parts = { ctrl: false, alt: false, shift: false, meta: false, key: '' };
  for (const token of combo.split('+')) {
    const t = token.trim();
    if (!t) continue;
    const low = t.toLowerCase();
    if (low === 'ctrl' || low === 'control' || low === 'cmd' || low === 'command') parts.ctrl = true;
    else if (low === 'alt' || low === 'option' || low === 'opt') parts.alt = true;
    else if (low === 'shift') parts.shift = true;
    else if (low === 'meta' || low === 'win' || low === 'super') parts.meta = true;
    else {
      if (parts.key) return null;
      parts.key = hotkeyNormKey(t);
    }
  }
  return parts.key ? parts : null;
}

function normalizeCombo(combo) {
  const parts = parseCombo(combo);
  if (!parts) return '';
  const out = [];
  if (parts.ctrl) out.push('Ctrl');
  if (parts.alt) out.push('Alt');
  if (parts.shift) out.push('Shift');
  if (parts.meta) out.push('Meta');
  out.push(parts.key);
  return out.join('+');
}

function comboFromEvent(e) {
  if (!e) return '';
  const key = hotkeyEventKey(e);
  if (!key) return '';
  const out = [];
  if (hotkeyIsMac() ? e.metaKey : e.ctrlKey) out.push('Ctrl');
  if (e.altKey) out.push('Alt');
  if (e.shiftKey) out.push('Shift');
  if (!hotkeyIsMac() && e.metaKey) out.push('Meta');
  out.push(key);
  return out.join('+');
}

const HOTKEY_KEY_LABELS = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Escape: 'Esc', Space: 'Пробел'
};

function comboLabel(combo) {
  const parts = parseCombo(combo);
  if (!parts) return '—';
  const out = [];
  if (parts.ctrl) out.push('Ctrl');
  if (parts.alt) out.push('Alt');
  if (parts.shift) out.push('Shift');
  if (parts.meta) out.push('Meta');
  const key = HOTKEY_KEY_LABELS[parts.key] || (parts.key.length === 1 ? parts.key.toUpperCase() : parts.key);
  out.push(key);
  return out.join('+');
}

function getHotkeyOverrides() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(HOTKEYS_KEY) || '{}'); } catch { return {}; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, value] of Object.entries(raw)) {
    if (typeof value !== 'string') continue;
    if (value === '') { out[id] = ''; continue; }
    const parts = parseCombo(value);
    const normalized = normalizeCombo(value);
    if (!parts || !normalized) continue;
    if (!parts.ctrl && !parts.alt) continue;
    if (parts.key === 'Escape') continue;
    out[id] = normalized;
  }
  return out;
}

function getBindings() {
  const bindings = {};
  for (const action of ACTIONS) bindings[action.id] = normalizeCombo(action.defaultCombo);
  for (const [id, combo] of Object.entries(getHotkeyOverrides())) {
    if (Object.prototype.hasOwnProperty.call(bindings, id)) bindings[id] = combo;
  }
  return bindings;
}

function getBinding(id) {
  const bindings = getBindings();
  return Object.prototype.hasOwnProperty.call(bindings, id) ? bindings[id] : '';
}

function hotkeyReservedCombos() {
  const combos = new Set(HOTKEY_RESERVED_COMBOS.map(normalizeCombo));
  for (const action of ACTIONS) {
    if (action.reserved) combos.add(normalizeCombo(action.defaultCombo));
  }
  return combos;
}

function validateHotkeyCombo(id, combo) {
  const action = ACTIONS.find(a => a.id === id);
  if (!action) return { ok: false, reason: 'unknown' };
  if (action.reserved) return { ok: false, reason: 'reserved' };
  const normalized = normalizeCombo(combo);
  if (!normalized) return { ok: false, reason: 'invalid' };
  const parts = parseCombo(normalized);
  if (parts.key === 'Escape') return { ok: false, reason: 'reserved' };
  if (hotkeyReservedCombos().has(normalized)) return { ok: false, reason: 'reserved' };
  if (!parts.ctrl && !parts.alt) return { ok: false, reason: 'modifier' };
  const bindings = getBindings();
  for (const other of ACTIONS) {
    if (other.id === id || other.informational) continue;
    if (bindings[other.id] === normalized) {
      return { ok: false, reason: 'conflict', conflictId: other.id, conflictTitle: other.title };
    }
  }
  return { ok: true, combo: normalized };
}

function hotkeyWriteOverrides(overrides) {
  safeSet(HOTKEYS_KEY, JSON.stringify(overrides));
  applyHotkeyTitles();
}

function setBinding(id, combo, opts = {}) {
  const action = ACTIONS.find(a => a.id === id);
  if (!action) return { ok: false, reason: 'unknown' };
  const check = validateHotkeyCombo(id, combo);
  if (!check.ok) {
    if (check.reason === 'conflict' && opts.replace) {
      const overrides = getHotkeyOverrides();
      overrides[check.conflictId] = '';
      overrides[id] = check.combo || normalizeCombo(combo);
      hotkeyWriteOverrides(overrides);
      return { ok: true, combo: overrides[id], replaced: check.conflictId };
    }
    return check;
  }
  const overrides = getHotkeyOverrides();
  if (normalizeCombo(action.defaultCombo) === check.combo) delete overrides[id];
  else overrides[id] = check.combo;
  hotkeyWriteOverrides(overrides);
  return { ok: true, combo: check.combo };
}

function resetBinding(id) {
  const overrides = getHotkeyOverrides();
  if (!Object.prototype.hasOwnProperty.call(overrides, id)) return false;
  delete overrides[id];
  hotkeyWriteOverrides(overrides);
  return true;
}

function resetBindings() {
  try { localStorage.removeItem(HOTKEYS_KEY); } catch { /* хранилище недоступно */ }
  applyHotkeyTitles();
}

function matchEvent(e) {
  if (!e) return null;
  const key = hotkeyEventKey(e);
  if (!key) return null;
  const mac = hotkeyIsMac();
  const primary = mac ? !!e.metaKey : !!e.ctrlKey;
  const extraMeta = mac ? false : !!e.metaKey;
  const bindings = getBindings();
  for (const action of ACTIONS) {
    if (action.informational) continue;
    const combo = bindings[action.id];
    if (!combo) continue;
    const parts = parseCombo(combo);
    if (!parts) continue;
    if (parts.key !== key) continue;
    if (parts.ctrl !== primary) continue;
    if (parts.alt !== !!e.altKey) continue;
    if (parts.shift !== !!e.shiftKey) continue;
    if (parts.meta !== extraMeta) continue;
    if (mac && e.ctrlKey) continue;
    return action;
  }
  return null;
}

/* ---------- Слои и чат ---------- */
function isHotkeyLayerOpen() {
  return !!document.querySelector('#cmdk, #hotkeys-help, #focus-overlay, #mindmap-modal, .modal-overlay');
}

function closeHotkeyHelp() {
  const overlay = document.getElementById('hotkeys-help');
  if (!overlay) return false;
  overlay.remove();
  return true;
}

function hotkeyEscape() {
  if (closeHotkeyHelp()) return true;
  const modals = document.querySelectorAll('.modal-overlay');
  if (modals.length) {
    modals[modals.length - 1].remove();
    return true;
  }
  if (typeof closeTopNavLayer === 'function' && closeTopNavLayer()) return true;
  const panel = document.querySelector('.explain-panel');
  if (panel) {
    panel.remove();
    document.querySelectorAll('.explain-btn').forEach(bar => bar.classList.add('hidden'));
    return true;
  }
  if (typeof activeController !== 'undefined' && activeController) {
    if (typeof cancelActiveAI === 'function') cancelActiveAI();
    return true;
  }
  return false;
}

function isChatFieldVisible(input) {
  if (!input || !input.isConnected) return false;
  if (input.closest('.hidden')) return false;
  if (input.closest('.modal-overlay')) return false;
  const view = input.closest('.view');
  if (view && !view.classList.contains('active')) return false;
  return true;
}

function getActiveChat() {
  const inputs = Array.from(document.querySelectorAll('[data-chat-input]')).filter(isChatFieldVisible);
  if (!inputs.length) return null;
  const input = inputs.includes(document.activeElement) ? document.activeElement : inputs[0];
  const row = input.closest('.chat-input-row');
  const button = row ? row.querySelector('[data-chat-send]') : null;
  return { input, button };
}

function sendActiveChat() {
  const chat = getActiveChat();
  if (!chat || !chat.button) return false;
  chat.button.click();
  return true;
}

function focusActiveChat() {
  const chat = getActiveChat();
  if (!chat) return false;
  if (typeof chat.input.focus === 'function') chat.input.focus();
  return true;
}

/* ---------- Окно помощи ---------- */
function getHotkeyHelp() {
  const bindings = getBindings();
  const sections = [];
  for (const action of ACTIONS) {
    let section = sections.find(s => s.name === action.section);
    if (!section) {
      section = { name: action.section, items: [] };
      sections.push(section);
    }
    section.items.push({
      id: action.id,
      title: action.title,
      combo: bindings[action.id] || '',
      label: bindings[action.id] ? comboLabel(bindings[action.id]) : '—',
      reserved: !!action.reserved
    });
  }
  return sections;
}

function hotkeyHelpHtml() {
  return getHotkeyHelp().map(section => `
    <div class="hotkey-help-section">
      <div class="hotkey-help-title">${escapeHtml(section.name)}</div>
      ${section.items.map(item => `<div class="hotkey-help-row">
        <span>${escapeHtml(item.title)}</span>
        <kbd>${escapeHtml(item.label)}</kbd>
      </div>`).join('')}
    </div>`).join('');
}

function openHotkeyHelp() {
  closeHotkeyHelp();
  const overlay = el(`<div id="hotkeys-help" class="modal-overlay hotkey-help" role="dialog" aria-modal="true" aria-label="Горячие клавиши">
    <div class="modal hotkey-help-modal">
      <h3>Горячие клавиши</h3>
      <div class="hotkey-help-body">${hotkeyHelpHtml()}</div>
      <p class="hint">Комбинации можно изменить в настройках: «Горячие клавиши».</p>
      <div class="modal-actions">
        <button class="btn hotkey-help-close">Закрыть</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) closeHotkeyHelp(); });
  overlay.querySelector('.hotkey-help-close').addEventListener('click', closeHotkeyHelp);
  return overlay;
}

function toggleHotkeyHelp() {
  if (document.getElementById('hotkeys-help')) {
    closeHotkeyHelp();
    return false;
  }
  openHotkeyHelp();
  return true;
}

function refreshHotkeyHelp() {
  if (!document.getElementById('hotkeys-help')) return false;
  const body = document.querySelector('#hotkeys-help .hotkey-help-body');
  if (body) body.innerHTML = hotkeyHelpHtml();
  return true;
}

/* ---------- Подсказки кнопок ---------- */
function applyHotkeyTitles() {
  const bindings = getBindings();
  const suffix = id => (bindings[id] ? ` (${comboLabel(bindings[id])})` : '');
  for (const [elementId, [label, actionId]] of Object.entries(HOTKEY_NAV_TITLES)) {
    const node = document.getElementById(elementId);
    if (node) node.title = label + suffix(actionId);
  }
  const toggle = document.getElementById('sidebar-toggle');
  if (toggle) toggle.title = 'Показать меню' + suffix('nav:sidebar');
  document.querySelectorAll('[data-chat-send]').forEach(button => {
    button.title = 'Отправить' + suffix('chat:send');
  });
  document.querySelectorAll('[data-chat-input]').forEach(input => {
    const hints = [];
    if (bindings['chat:send']) hints.push(comboLabel(bindings['chat:send']) + ' — отправить');
    if (bindings['chat:focus']) hints.push(comboLabel(bindings['chat:focus']) + ' — перейти к чату');
    input.title = hints.join(', ');
  });
}

/* ---------- Обработчик клавиш ---------- */
function hotkeyIsEditableTarget(target) {
  const node = target && target.nodeType === 1 ? target : target && target.parentElement;
  if (!node || typeof node.closest !== 'function') return false;
  if (node.isContentEditable) return true;
  return !!node.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

function hotkeyHandleKeydown(e) {
  if (!e || e.defaultPrevented || e.isComposing) return;
  if (document.getElementById('hotkey-record-modal')) return;
  if (hotkeyEventKey(e) === 'Escape') {
    if (hotkeyEscape()) {
      e.preventDefault();
      e.stopPropagation();
    }
    return;
  }
  const action = matchEvent(e);
  if (!action) return;
  if (action.id === 'nav:help' && document.getElementById('hotkeys-help')) {
    e.preventDefault();
    e.stopPropagation();
    closeHotkeyHelp();
    return;
  }
  const editable = hotkeyIsEditableTarget(e.target);
  const chatAction = action.id === 'chat:send' || action.id === 'chat:focus';
  if (editable && !chatAction) return;
  if (isHotkeyLayerOpen()) {
    /* Поверх оверлея фокуса работают только таймер и переключение оверлея */
    if (document.getElementById('focus-overlay') && (action.id === 'pomodoro.toggle' || action.id === 'pomodoro.focus')) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof action.run === 'function') action.run();
    }
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (typeof action.run === 'function') action.run();
}

let hotkeysInitialized = false;

function initHotkeys() {
  if (hotkeysInitialized) return;
  hotkeysInitialized = true;
  document.addEventListener('keydown', hotkeyHandleKeydown, true);
  applyHotkeyTitles();
}

initHotkeys();