'use strict';

/* ================= Навигация ================= */
let current = { type: 'dashboard', discId: null, tab: 'plan', bookId: null, chapterId: null };
let pendingChatContext = null; // {discId, itemId, itemTitle}
let pendingBookChatContext = null; // {bookId, chapterId, chapterTitle}
let navHistory = [];
let navIndex = -1;
let navFromHistory = false;
const NAV_HISTORY_LIMIT = 50;

function navRoute(type, discId = null, tab = 'plan', bookId = null, chapterId = null, projectId = null) {
  return { type, discId, tab, bookId, chapterId, projectId };
}

function navSameRoute(a, b) {
  return !!a && !!b && a.type === b.type && a.discId === b.discId && a.tab === b.tab &&
    a.bookId === b.bookId && a.chapterId === b.chapterId && a.projectId === b.projectId;
}

function navPushRoute(route) {
  if (navSameRoute(navHistory[navIndex], route)) return;
  navHistory = navHistory.slice(0, navIndex + 1);
  navHistory.push(route);
  if (navHistory.length > NAV_HISTORY_LIMIT) navHistory = navHistory.slice(-NAV_HISTORY_LIMIT);
  navIndex = navHistory.length - 1;
}

/* Стек слоёв поверх приложения (модалки, оверлеи): Esc закрывает верхний */
let navLayers = [];

function navPushLayer(id, close) {
  if (!id || typeof close !== 'function') return false;
  navLayers = navLayers.filter(l => l.id !== id);
  navLayers.push({ id, close });
  return true;
}

function navPopLayer(id) {
  const before = navLayers.length;
  navLayers = navLayers.filter(l => l.id !== id);
  return navLayers.length !== before;
}

function navLayerIsOpen(id) {
  return navLayers.some(l => l.id === id);
}

function closeTopNavLayer() {
  const top = navLayers[navLayers.length - 1];
  if (!top) return false;
  navLayers = navLayers.slice(0, -1);
  try { top.close(); } catch { /* слой мог быть уже удалён */ }
  return true;
}

function navigateBack() {
  if (navIndex <= 0) return false;
  navIndex--;
  navFromHistory = true;
  const r = navHistory[navIndex];
  navigate(r.type, r.discId, r.tab, r.bookId, r.chapterId, r.projectId);
  return true;
}

function navigateForward() {
  if (navIndex < 0 || navIndex >= navHistory.length - 1) return false;
  navIndex++;
  navFromHistory = true;
  const r = navHistory[navIndex];
  navigate(r.type, r.discId, r.tab, r.bookId, r.chapterId, r.projectId);
  return true;
}

function navigate(type, discId = null, tab = 'plan', bookId = null, chapterId = null, projectId = null) {
  if (typeof notifications !== 'undefined') notifications.rescan();
  const route = navRoute(type, discId, tab, bookId, chapterId, projectId);
  if (!navFromHistory) navPushRoute(route);
  navFromHistory = false;
  current = route;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('nav-dashboard').classList.toggle('active', type === 'dashboard');
  document.getElementById('nav-calendar').classList.toggle('active', type === 'calendar');
  document.getElementById('nav-profile').classList.toggle('active', type === 'profile');
  document.getElementById('nav-settings').classList.toggle('active', type === 'settings');
  document.getElementById('nav-books').classList.toggle('active', type === 'books' || type === 'book');
  document.getElementById('nav-practice').classList.toggle('active', type === 'practice');
  document.getElementById('nav-mistakes').classList.toggle('active', type === 'mistakes');
  document.getElementById('nav-projects').classList.toggle('active', type === 'projects' || type === 'project');
  updateMistakesBadge();
  if (typeof updateCalendarBadge === 'function') updateCalendarBadge();
  if (type === 'dashboard') {
    renderDashboard();
    document.getElementById('view-dashboard').classList.add('active');
  } else if (type === 'calendar') {
    renderCalendar();
    document.getElementById('view-calendar').classList.add('active');
  } else if (type === 'profile') {
    renderProfile();
    document.getElementById('view-profile').classList.add('active');
  } else if (type === 'settings') {
    renderAppearanceControls();
    if (typeof renderNotificationControls !== 'undefined') renderNotificationControls();
    if (typeof renderHotkeySettings === 'function') renderHotkeySettings();
    document.getElementById('view-settings').classList.add('active');
  } else if (type === 'practice') {
    renderPractice();
    document.getElementById('view-practice').classList.add('active');
  } else if (type === 'mistakes') {
    renderMistakes();
    document.getElementById('view-mistakes').classList.add('active');
  } else if (type === 'projects') {
    renderProjects();
    document.getElementById('view-projects').classList.add('active');
  } else if (type === 'project') {
    renderProject();
    document.getElementById('view-project').classList.add('active');
  } else if (type === 'books') {
    renderBooks();
    document.getElementById('view-books').classList.add('active');
  } else if (type === 'book') {
    renderBook();
    document.getElementById('view-book').classList.add('active');
  } else {
    renderDiscipline();
    document.getElementById('view-discipline').classList.add('active');
  }
  renderSidebar();
  document.getElementById('main').scrollTop = 0;
  if (typeof applyHotkeyTitles === 'function') applyHotkeyTitles();
}

/* ================= Сайдбар: сворачивание ================= */
let sidebarCollapsed = false;
try { sidebarCollapsed = localStorage.getItem('ui_sidebar_collapsed') === '1'; } catch { /* хранилище недоступно */ }

function applySidebarState() {
  const app = document.getElementById('app');
  if (app) app.classList.toggle('sidebar-collapsed', sidebarCollapsed);
  const toggle = document.getElementById('sidebar-toggle');
  if (toggle) toggle.classList.toggle('hidden', !sidebarCollapsed);
}

function setSidebarCollapsed(value) {
  sidebarCollapsed = !!value;
  try { localStorage.setItem('ui_sidebar_collapsed', sidebarCollapsed ? '1' : '0'); } catch { /* хранилище недоступно */ }
  applySidebarState();
}

function toggleSidebar() {
  setSidebarCollapsed(!sidebarCollapsed);
  return true;
}

applySidebarState();
const sidebarToggle = document.getElementById('sidebar-toggle');
if (sidebarToggle) sidebarToggle.addEventListener('click', () => setSidebarCollapsed(false));

document.getElementById('nav-dashboard').addEventListener('click', () => navigate('dashboard'));
document.getElementById('nav-calendar').addEventListener('click', () => navigate('calendar'));
document.getElementById('nav-profile').addEventListener('click', () => navigate('profile'));
document.getElementById('nav-practice').addEventListener('click', () => navigate('practice'));
document.getElementById('nav-mistakes').addEventListener('click', () => navigate('mistakes'));
document.getElementById('nav-projects').addEventListener('click', () => navigate('projects'));

function updateMistakesBadge() {
  const badge = document.getElementById('mistakes-badge');
  if (!badge || typeof getDueMistakes !== 'function') return;
  const n = getDueMistakes().length;
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.classList.toggle('hidden', n === 0);
}
document.getElementById('nav-books').addEventListener('click', () => navigate('books'));
document.getElementById('nav-settings').addEventListener('click', () => navigate('settings'));

/* Пасхалка: 100 кликов по логотипу → ачивка «Щёлкунчик» */
(function clickerEasterEgg() {
  let clicks = +(localStorage.getItem('logo_clicks') || 0);
  const logo = document.querySelector('.logo');
  if (!logo) return;
  logo.title = 'AI-тьютор';
  logo.addEventListener('click', () => {
    clicks++;
    localStorage.setItem('logo_clicks', clicks);
    if (clicks === 100) unlockAchievement('clicker');
  });
})();

/* ================= Сайдбар: дерево дисциплин ================= */
const DISC_TABS = [
  { id: 'plan', label: 'План и уроки', icon: 'calendar' },
  { id: 'chat', label: 'Чат с тьютором', icon: 'chat' },
  { id: 'exam', label: 'Итоговый экзамен', icon: 'award' },
  { id: 'settings', label: 'Настройки дисциплины', icon: 'settings' }
];
let expandedDiscs = new Set(JSON.parse(localStorage.getItem('expanded_discs') || '[]'));

function renderSidebar() {
  const tree = document.getElementById('discipline-tree');
  tree.innerHTML = '';
  const list = store.disciplines;
  if (!list.length) {
    tree.appendChild(el('<div style="color:var(--muted);font-size:13px;padding:6px 12px">Пока пусто. Нажмите «+», чтобы создать дисциплину.</div>'));
    return;
  }
  for (const d of list) {
    const isActive = current.type === 'discipline' && current.discId === d.id;
    const isOpen = expandedDiscs.has(d.id) || isActive;
    const box = el(`<div class="tree-discipline${isOpen ? ' open' : ''}"></div>`);
    const frozen = typeof isDisciplineFrozen === 'function' && isDisciplineFrozen(d);
    const head = el(`<div class="tree-head${isActive ? ' active' : ''}">
      <span class="icon chev" data-icon="chevron"></span>
      <span class="icon" data-icon="book"></span>
      <span class="tree-name">${escapeHtml(d.name)}</span>
      ${frozen ? '<span class="freeze-badge" title="Курс заморожен">Заморожен</span>' : ''}
    </div>`);
    head.addEventListener('click', () => {
      if (expandedDiscs.has(d.id)) expandedDiscs.delete(d.id); else expandedDiscs.add(d.id);
      localStorage.setItem('expanded_discs', JSON.stringify([...expandedDiscs]));
      navigate('discipline', d.id, current.tab);
    });
    box.appendChild(head);
    const children = el('<div class="tree-children"></div>');
    for (const t of DISC_TABS) {
      const sub = el(`<div class="tree-sub${isActive && current.tab === t.id ? ' active' : ''}">
        <span class="icon" data-icon="${t.icon}"></span>${t.label}
      </div>`);
      sub.addEventListener('click', e => { e.stopPropagation(); navigate('discipline', d.id, t.id); });
      children.appendChild(sub);
    }
    box.appendChild(children);
    tree.appendChild(box);
  }
  hydrateIcons(tree);
}

/* Модальное окно подтверждения (нативный confirm() в Electron глушит фокус окна) */
function showConfirmModal(title, message, onConfirm) {
  const overlay = el(`<div class="modal-overlay">
    <div class="modal">
      <h3>${escapeHtml(title)}</h3>
      <p class="hint" style="margin-bottom:16px">${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn modal-cancel">Отмена</button>
        <button class="btn danger modal-yes">Подтвердить</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('.modal-cancel').addEventListener('click', close);
  overlay.querySelector('.modal-yes').addEventListener('click', () => { close(); onConfirm(); });
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function esc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc); }
  });
}

/* Модальное окно с полем ввода (prompt() в Electron не поддерживается).
   opts.type === 'date' — поле даты с min/value; opts.okLabel меняет подпись кнопки. */
function showInputModal(title, placeholder, onSubmit, opts = {}) {
  const isDate = opts && opts.type === 'date';
  const value = opts && opts.value != null ? String(opts.value) : '';
  const min = opts && opts.min ? ` min="${escapeHtml(opts.min)}"` : '';
  const okLabel = opts && opts.okLabel ? String(opts.okLabel) : 'Создать';
  const multiline = !!(opts && opts.multiline);
  const overlay = el(`<div class="modal-overlay">
    <div class="modal${multiline ? ' modal-multiline' : ''}">
      <h3>${escapeHtml(title)}</h3>
      ${multiline
        ? `<textarea class="modal-textarea" rows="12" placeholder="${escapeHtml(placeholder)}">${escapeHtml(value)}</textarea>`
        : `<input type="${isDate ? 'date' : 'text'}" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}"${min}>`}
      <div class="modal-actions">
        <button class="btn modal-cancel">Отмена</button>
        <button class="btn primary modal-ok">${escapeHtml(okLabel)}</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  const input = overlay.querySelector('input, textarea');
  input.focus();
  const close = () => overlay.remove();
  const submit = () => {
    const v = input.value.trim();
    if (!v) { input.style.borderColor = 'var(--bad)'; return; }
    close();
    onSubmit(v);
  };
  overlay.querySelector('.modal-cancel').addEventListener('click', close);
  overlay.querySelector('.modal-ok').addEventListener('click', submit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') submit();
    if (e.key === 'Escape') close();
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
}

document.getElementById('add-discipline').addEventListener('click', () => {
  showInputModal('Новая дисциплина', 'Например: Математика, Английский, Python', (name) => {
    const disc = {
      id: 'd' + Date.now(),
      name,
      createdAt: Date.now(),
      settings: { ...DEFAULT_DISC_SETTINGS },
      plan: null,
      exam: null,
      freeze: { active: false, startedAt: 0, startedDay: '', totalDays: 0 },
      chat: [],
      journal: []
    };
    saveDiscipline(disc);
    unlockAchievement('first_disc');
    if (store.disciplines.length >= 3) unlockAchievement('discs_3');
    expandedDiscs.add(disc.id);
    localStorage.setItem('expanded_discs', JSON.stringify([...expandedDiscs]));
    addJournal(disc, `Создана дисциплина <strong>${escapeHtml(disc.name)}</strong>`, 'pass');
    navigate('discipline', disc.id, 'plan');
  });
});

function addJournal(disc, text, type) {
  disc.journal.unshift({ date: new Date().toLocaleString('ru-RU'), text, type });
  disc.journal = disc.journal.slice(0, 200);
  saveDiscipline(disc);
}

/* ================= API-статус ================= */
function updateApiStatus() {
  const elS = document.getElementById('api-status');
  if (settings.apiKey || settings.baseUrl.includes('localhost')) {
    elS.textContent = 'API настроен: ' + settings.model;
    elS.className = 'api-status ok';
  } else {
    elS.textContent = 'API не настроен';
    elS.className = 'api-status bad';
  }
}
