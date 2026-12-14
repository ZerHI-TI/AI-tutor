'use strict';

/* ================= Внешний вид (темы, акцент, шрифт) ================= */
const THEMES = [
  { id: 'dark', label: 'Тёмная', colors: ['#0f1117', '#171a23', '#6c8cff'] },
  { id: 'light', label: 'Светлая', colors: ['#f4f6fb', '#ffffff', '#4f6ef7'] }
];
const ACCENTS = ['#6c8cff', '#8b6cff', '#4ade80', '#f59e0b', '#ef476f', '#22d3ee'];

function applyAppearance() {
  const theme = localStorage.getItem('ui_theme') || 'dark';
  const accent = localStorage.getItem('ui_accent') || '';
  const font = localStorage.getItem('ui_font') || 'default';
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  if (font !== 'default') document.documentElement.dataset.font = font;
  else delete document.documentElement.dataset.font;
  document.documentElement.style.setProperty('--accent', accent || (theme === 'light' ? '#4f6ef7' : '#6c8cff'));
}

function renderAppearanceControls() {
  const presetBox = document.getElementById('theme-presets');
  if (!presetBox) return;
  const cur = localStorage.getItem('ui_theme') || 'dark';
  presetBox.innerHTML = '';
  for (const t of THEMES) {
    const b = el(`<button class="theme-swatch${cur === t.id ? ' active' : ''}">
      <span class="swatch-colors">${t.colors.map(c => `<i style="background:${c}"></i>`).join('')}</span>
      ${t.label}</button>`);
    b.addEventListener('click', () => { localStorage.setItem('ui_theme', t.id); applyAppearance(); renderAppearanceControls(); });
    presetBox.appendChild(b);
  }
  const accentRow = document.getElementById('accent-row');
  const curAccent = localStorage.getItem('ui_accent') || '';
  accentRow.querySelectorAll('.accent-dot, .accent-picker').forEach(x => x.remove());
  for (const c of ACCENTS) {
    const dot = el(`<button class="accent-dot${curAccent === c ? ' active' : ''}" title="${c}" style="background:${c}"></button>`);
    dot.addEventListener('click', () => { localStorage.setItem('ui_accent', c); applyAppearance(); renderAppearanceControls(); });
    accentRow.appendChild(dot);
  }
  const picker = el(`<input type="color" class="accent-picker" title="Свой цвет акцента" value="${curAccent || '#6c8cff'}">`);
  // только change: событие input пересоздаёт элемент во время выбора и рушит диалог выбора цвета
  picker.addEventListener('change', () => { localStorage.setItem('ui_accent', picker.value); applyAppearance(); renderAppearanceControls(); });
  accentRow.appendChild(picker);
  const fontSel = document.getElementById('ui-font');
  fontSel.value = localStorage.getItem('ui_font') || 'default';
  fontSel.onchange = () => { localStorage.setItem('ui_font', fontSel.value); applyAppearance(); };
}

/* ================= Настройки API (страница) ================= */
const setBase = document.getElementById('set-baseurl');
const setKey = document.getElementById('set-apikey');
const setModel = document.getElementById('set-model');
const setMsg = document.getElementById('settings-msg');
setBase.value = settings.baseUrl;
setKey.value = settings.apiKey;
setModel.value = settings.model;

document.getElementById('settings-save').addEventListener('click', () => {
  localStorage.setItem('api_baseurl', setBase.value.trim());
  localStorage.setItem('api_key', setKey.value.trim());
  localStorage.setItem('api_model', setModel.value.trim());
  // роли моделей
  const roles = {};
  for (const role of Object.keys(ROLES)) {
    const m = document.getElementById('role-model-' + role);
    const t = document.getElementById('role-max-' + role);
    const e = document.getElementById('role-endpoint-' + role);
    if (m && (m.value.trim() || (t && t.value.trim()) || (e && e.value.trim()))) {
      roles[role] = {};
      if (m.value.trim()) roles[role].model = m.value.trim();
      if (t && t.value.trim()) roles[role].maxTokens = +t.value.trim();
      if (e && e.value.trim()) roles[role].endpoint = e.value.trim();
    }
  }
  localStorage.setItem('api_roles', JSON.stringify(roles));
  updateApiStatus();
  setMsg.textContent = 'Настройки сохранены';
  setMsg.className = 'settings-msg ok';
});

/* ---------- Форма ролей моделей ---------- */
function renderRolesForm() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('api_roles') || '{}'); } catch { /* пусто */ }
  const box = document.getElementById('roles-form');
  box.innerHTML = '';
  for (const [role, r] of Object.entries(ROLES)) {
    const cfg = saved[role] || {};
    box.appendChild(el(`<div class="role-row">
      <div class="role-label">${r.label}</div>
      <div class="role-fields">
        <input id="role-model-${role}" type="text" placeholder="основная модель" value="${escapeHtml(cfg.model || '')}">
        <input id="role-max-${role}" type="number" min="256" step="256" placeholder="${r.defaultMax}" value="${cfg.maxTokens || ''}" title="Макс. токенов ответа">
        ${r.endpoint ? `<input id="role-endpoint-${role}" type="text" placeholder="${escapeHtml(r.endpoint)}" value="${escapeHtml(cfg.endpoint || '')}" style="flex-basis:100%" title="Полный адрес endpoint генерации. Пусто — определяется автоматически по Base URL.">` : ''}
      </div>
    </div>`));
  }
}
renderRolesForm();

document.getElementById('settings-test').addEventListener('click', async () => {
  setMsg.textContent = 'Проверяю соединение...';
  setMsg.className = 'settings-msg';
  try {
    const res = await fetch(setBase.value.trim().replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(setKey.value.trim() ? { 'Authorization': 'Bearer ' + setKey.value.trim() } : {})
      },
      body: JSON.stringify({
        model: setModel.value.trim(),
        messages: [{ role: 'user', content: 'Ответь одним словом: ok' }],
        max_tokens: 10
      })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200));
    setMsg.textContent = 'Соединение работает!';
    setMsg.className = 'settings-msg ok';
  } catch (e) {
    setMsg.textContent = 'Ошибка: ' + e.message;
    setMsg.className = 'settings-msg err';
  }
});

document.querySelectorAll('.preset').forEach(btn => {
  btn.addEventListener('click', () => {
    setBase.value = btn.dataset.url;
    setModel.value = btn.dataset.model;
  });
});

/* ---------- Бэкап (страница настроек) ---------- */
document.getElementById('backup-export').addEventListener('click', exportBackup);
document.getElementById('backup-import').addEventListener('click', () => {
  document.getElementById('backup-file').click();
});
document.getElementById('backup-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    showConfirmModal('Ошибка импорта', 'Файл не читается как JSON.', () => {});
    return;
  }
  showConfirmModal('Импортировать бэкап?', 'Текущие дисциплины и прогресс будут заменены данными из файла.', () => {
    try {
      importBackup(data);
      location.reload();
    } catch (err) {
      notifyError('Ошибка импорта: ' + err.message);
    }
  });
});

/* ---------- Логи (страница настроек) ---------- */
const LOG_KIND_LABELS = {
  json_parse_fail: 'Невалидный JSON от модели',
  duplicate_tasks: 'Дубли заданий',
  api_http_error: 'Ошибка API',
  api_network_error: 'Сетевая ошибка'
};

function renderLogs() {
  const logs = getLogs();
  document.getElementById('logs-count').textContent = logs.length ? `записей: ${logs.length}` : 'пусто';
  const list = document.getElementById('logs-list');
  list.innerHTML = '';
  for (const e of logs.slice(0, 50)) {
    list.appendChild(el(`<div class="log-entry">
      <div class="log-head"><strong>${escapeHtml(LOG_KIND_LABELS[e.kind] || e.kind)}</strong> · ${e.date}</div>
      <div class="log-detail">${escapeHtml(e.detail)}</div>
    </div>`));
  }
}

document.getElementById('logs-refresh').addEventListener('click', renderLogs);
document.getElementById('logs-clear').addEventListener('click', () => {
  localStorage.removeItem('app_logs');
  renderLogs();
});
document.getElementById('logs-download').addEventListener('click', () => {
  const logs = getLogs();
  const text = logs.map(e => `[${e.date}] ${e.kind}\n${e.detail}\n`).join('\n');
  const blob = new Blob([text || 'Лог пуст'], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ai-tutor-logs.log';
  a.click();
  URL.revokeObjectURL(a.href);
});
renderLogs();

/* ---------- Обновление приложения (страница настроек) ---------- */
// Версия последнего релиза берётся из latest.yml на GitHub Releases —
// это тот же файл, по которому приложение скачивает обновление.
const UPDATE_LATEST_YML_URL = 'https://github.com/ZerHI-TI/AI-tutor/releases/latest/download/latest.yml';

function parseVersion(v) {
  return (String(v || '').match(/\d+/g) || [0]).slice(0, 3).map(Number);
}
function compareVersions(a, b) {
  const pa = parseVersion(a), pb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

(async () => {
  const verEl = document.getElementById('update-version');
  const msgEl = document.getElementById('update-msg');
  const checkBtn = document.getElementById('update-check');
  const runBtn = document.getElementById('update-run');
  const setMsg = (text, cls) => { msgEl.textContent = text; msgEl.className = 'settings-msg' + (cls ? ' ' + cls : ''); };

  if (!window.tutor) {
    verEl.textContent = 'Обновление доступно только в Electron-приложении.';
    checkBtn.classList.add('hidden');
    return;
  }

  let current = null;
  try {
    const info = await window.tutor.appInfo();
    current = info.version;
    verEl.textContent = `Текущая версия: ${info.version}` + (info.commit ? ` (${info.commit})` : '');
  } catch (e) {
    verEl.textContent = 'Не удалось определить версию.';
  }

  const fetchRemoteVersion = async () => {
    const res = await fetch(UPDATE_LATEST_YML_URL + '?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const m = /^version:\s*([\w.+-]+)\s*$/m.exec(await res.text());
    if (!m) throw new Error('неожиданный формат latest.yml');
    return m[1];
  };

  const runUpdate = async (onStatus) => {
    onStatus('Скачиваю обновление... Приложение перезапустится автоматически.');
    if (window.tutor.onUpdateStatus) {
      window.tutor.onUpdateStatus((text) => onStatus(text));
    }
    try {
      const r = await window.tutor.updateApp();
      if (!r.ok) { onStatus('Ошибка обновления: ' + (r.error || ''), 'err'); return false; }
      if (!r.updated) { onStatus('Уже последняя версия.'); return false; }
      return true;
    } catch (e) {
      onStatus('Ошибка обновления: ' + e.message, 'err');
      return false;
    }
  };

  /* Всплывающее уведомление о новой версии с кнопкой обновления */
  function showUpdateToast(remoteVersion) {
    if (document.getElementById('update-toast')) return;
    let wrap = document.getElementById('ach-toasts');
    if (!wrap) {
      wrap = el('<div id="ach-toasts" class="ach-toasts"></div>');
      document.body.appendChild(wrap);
    }
    const t = el(`<div id="update-toast" class="ach-toast update-toast">
      <span class="icon">${icon('download')}</span>
      <div>
        <div class="ach-toast-title">Доступна новая версия: ${escapeHtml(remoteVersion)}</div>
        <div class="ach-toast-sub">Обновите приложение до последней версии</div>
      </div>
      <button class="btn small primary update-toast-btn">Обновить</button>
    </div>`);
    wrap.appendChild(t);
    const btn = t.querySelector('.update-toast-btn');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const ok = await runUpdate((text) => { t.querySelector('.ach-toast-sub').textContent = text; });
      if (!ok) btn.disabled = false;
    });
  }

  let remote = null;
  checkBtn.addEventListener('click', async () => {
    setMsg('Проверяю наличие обновлений...');
    checkBtn.disabled = true;
    try {
      remote = await fetchRemoteVersion();
      if (current && remote && compareVersions(remote, current) > 0) {
        setMsg(`Доступна новая версия: ${remote}.`, 'ok');
        runBtn.classList.remove('hidden');
        showUpdateToast(remote);
      } else {
        setMsg('У вас последняя версия.');
        runBtn.classList.add('hidden');
      }
    } catch (e) {
      setMsg('Не удалось проверить обновления: ' + e.message, 'err');
    }
    checkBtn.disabled = false;
  });

  runBtn.addEventListener('click', async () => {
    runBtn.disabled = true;
    const ok = await runUpdate(setMsg);
    if (!ok) runBtn.disabled = false;
  });

  // Автопроверка обновления при запуске приложения — без навязчивых ошибок, если сети нет
  (async () => {
    try {
      const r = await fetchRemoteVersion();
      if (current && r && compareVersions(r, current) > 0) {
        setMsg(`Доступна новая версия: ${r}.`, 'ok');
        runBtn.classList.remove('hidden');
        showUpdateToast(r);
      }
    } catch { /* офлайн или репозиторий недоступен — молчим */ }
  })();
})();


/* ---------- Настройки уведомлений ---------- */
function renderNotificationControls() {
  const box = document.getElementById('notifications-form');
  if (!box) return;
  const cfg = notifications.config;
  box.innerHTML = '';

  const row = (html) => el(`<div class="row" style="align-items:center;margin-bottom:10px">${html}</div>`);
  const toggle = (id, checked) => `<label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;flex:1 1 auto">
    <input type="checkbox" id="${id}" ${checked ? 'checked' : ''}>
    <span>${id === 'notify-enabled' ? 'Включить уведомления' : ''}</span>
  </label>`;

  const master = row(toggle('notify-enabled', cfg.enabled));
  box.appendChild(master);

  for (const [key, meta] of Object.entries(NOTIF_TRIGGERS)) {
    const t = cfg.triggers[key] || { enabled: false, time: meta.defaultTime };
    const r = row(`
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0;flex:1 1 180px">
        <input type="checkbox" id="notify-trigger-${key}" ${t.enabled ? 'checked' : ''}>
        ${meta.label}
      </label>
      <label style="display:flex;align-items:center;gap:6px;margin:0;font-size:13px">
        время <input type="time" id="notify-time-${key}" value="${t.time}" style="padding:4px 8px">
      </label>
    `);
    box.appendChild(r);
  }

  const quiet = row(`
    <label style="margin:0;font-size:13px">Тихие часы с <input type="time" id="notify-quiet-from" value="${cfg.quietFrom}" style="padding:4px 8px"></label>
    <label style="margin:0;font-size:13px">до <input type="time" id="notify-quiet-to" value="${cfg.quietTo}" style="padding:4px 8px"></label>
  `);
  box.appendChild(quiet);

  const weekend = row(`
    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin:0">
      <input type="checkbox" id="notify-quiet-weekend" ${cfg.quietWeekend ? 'checked' : ''}>
      Без уведомлений на выходных
    </label>
  `);
  box.appendChild(weekend);

  const testBtn = el('<button class="btn small" id="notify-test">Проверить уведомление</button>');
  box.appendChild(testBtn);

  master.querySelector('input').addEventListener('change', e => {
    notifications.setEnabled(e.target.checked);
  });

  for (const key of Object.keys(NOTIF_TRIGGERS)) {
    const tcb = document.getElementById(`notify-trigger-${key}`);
    const time = document.getElementById(`notify-time-${key}`);
    tcb.addEventListener('change', () => notifications.setTrigger(key, tcb.checked, time.value));
    time.addEventListener('change', () => notifications.setTrigger(key, tcb.checked, time.value));
  }

  const qFrom = document.getElementById('notify-quiet-from');
  const qTo = document.getElementById('notify-quiet-to');
  const qWeekend = document.getElementById('notify-quiet-weekend');
  [qFrom, qTo, qWeekend].forEach(el => el.addEventListener('change', () => {
    notifications.setQuiet(qFrom.value, qTo.value, qWeekend.checked);
  }));

  testBtn.addEventListener('click', () => {
    if (window.notify && window.notify.show) {
      window.notify.show({ title: 'Тест', body: 'Уведомления работают!', tag: 'test', silent: false }).catch(() => {});
    } else {
      showToast('Уведомления доступны только в Electron-приложении');
    }
  });
}

function showToast(text) {
  showAchToast('AI-тьютор', text, 'award');
}

renderNotificationControls();
