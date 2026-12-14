'use strict';

/* ================= Навигация ================= */
let current = { type: 'dashboard', discId: null, tab: 'plan', bookId: null, chapterId: null };
let pendingChatContext = null; // {discId, itemId, itemTitle}
let pendingBookChatContext = null; // {bookId, chapterId, chapterTitle}

function navigate(type, discId = null, tab = 'plan', bookId = null, chapterId = null, projectId = null) {
  if (typeof notifications !== 'undefined') notifications.rescan();
  current = { type, discId, tab, bookId, chapterId, projectId };
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('nav-dashboard').classList.toggle('active', type === 'dashboard');
  document.getElementById('nav-profile').classList.toggle('active', type === 'profile');
  document.getElementById('nav-settings').classList.toggle('active', type === 'settings');
  document.getElementById('nav-books').classList.toggle('active', type === 'books' || type === 'book');
  document.getElementById('nav-practice').classList.toggle('active', type === 'practice');
  document.getElementById('nav-mistakes').classList.toggle('active', type === 'mistakes');
  document.getElementById('nav-projects').classList.toggle('active', type === 'projects' || type === 'project');
  updateMistakesBadge();
  if (type === 'dashboard') {
    renderDashboard();
    document.getElementById('view-dashboard').classList.add('active');
  } else if (type === 'profile') {
    renderProfile();
    document.getElementById('view-profile').classList.add('active');
  } else if (type === 'settings') {
    renderAppearanceControls();
    if (typeof renderNotificationControls !== 'undefined') renderNotificationControls();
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
}

document.getElementById('nav-dashboard').addEventListener('click', () => navigate('dashboard'));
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
    const head = el(`<div class="tree-head${isActive ? ' active' : ''}">
      <span class="icon chev" data-icon="chevron"></span>
      <span class="icon" data-icon="book"></span>
      <span class="tree-name">${escapeHtml(d.name)}</span>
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

/* Модальное окно с полем ввода (prompt() в Electron не поддерживается) */
function showInputModal(title, placeholder, onSubmit) {
  const overlay = el(`<div class="modal-overlay">
    <div class="modal">
      <h3>${escapeHtml(title)}</h3>
      <input type="text" placeholder="${escapeHtml(placeholder)}">
      <div class="modal-actions">
        <button class="btn modal-cancel">Отмена</button>
        <button class="btn primary modal-ok">Создать</button>
      </div>
    </div>
  </div>`);
  document.body.appendChild(overlay);
  const input = overlay.querySelector('input');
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
