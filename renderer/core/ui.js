'use strict';

/* ================= Утилиты UI ================= */
const loader = document.getElementById('loader');
const loaderText = document.getElementById('loader-text');
const loaderDetail = document.getElementById('loader-detail');
const loaderPreview = document.getElementById('loader-preview');
let loaderStart = 0, loaderTimer = null, loaderBase = '';

function showLoader(text) {
  loaderBase = text || 'Генерация...';
  loaderStart = Date.now();
  loaderText.textContent = loaderBase;
  loaderDetail.textContent = 'Отправка запроса...';
  loaderPreview.classList.add('hidden');
  loaderPreview.textContent = '';
  loader.classList.remove('hidden');
  clearInterval(loaderTimer);
  loaderTimer = setInterval(() => {
    const s = Math.floor((Date.now() - loaderStart) / 1000);
    loaderText.textContent = loaderBase + (s > 0 ? ` (${s} с)` : '');
  }, 1000);
}

function hideLoader() {
  clearInterval(loaderTimer);
  loader.classList.add('hidden');
}

document.getElementById('loader-cancel').addEventListener('click', () => {
  loaderDetail.textContent = 'Отменяю...';
  cancelActiveAI();
  cancelBookParse();
});

// Вызывается на каждый потоковый чанк от модели
function loaderChunk(content) {
  loaderDetail.textContent = `Получено ${content.length} символов · модель пишет ответ`;
  loaderPreview.classList.remove('hidden');
  loaderPreview.textContent = content.slice(-800);
  loaderPreview.scrollTop = loaderPreview.scrollHeight;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function showError(container, e) {
  const div = document.createElement('div');
  div.className = 'error-box';
  div.textContent = e.message;
  container.appendChild(div);
}
function fmtDate(d) { return new Date(d).toLocaleDateString('ru-RU'); }
function startOfDay(ts) { const dt = new Date(ts); dt.setHours(0, 0, 0, 0); return dt.getTime(); }
/* Русская плюрализация: pluralize(3, ['слово','слова','слов']) → 'слова' */
function pluralize(n, forms) {
  const list = Array.isArray(forms) && forms.length >= 3 ? forms : ['', '', ''];
  const abs = Math.abs(Math.round(Number(n) || 0));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return list[2];
  if (mod10 === 1) return list[0];
  if (mod10 >= 2 && mod10 <= 4) return list[1];
  return list[2];
}

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* ================= Формулы (LaTeX → KaTeX) ================= */
// Плейсхолдеры из Private Use Area: переживают escapeHtml и markdown-преобразования
const MATH_OPEN = '\uE000';
const MATH_CLOSE = '\uE001';
const MATH_PLACEHOLDER_RE = /[\uE000]M(\d+)\uE001/g;
const MATH_CACHE_LIMIT = 500;
const mathCache = new Map();

function getKatex() {
  try {
    if (typeof katex !== 'undefined' && katex && typeof katex.renderToString === 'function') return katex;
  } catch { /* KaTeX не подключён */ }
  try {
    if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') return window.katex;
  } catch { /* нет window */ }
  return null;
}

// Извлекает формулы до markdown-разметки: $$…$$, \[…\], \(…\), $…$
function extractMath(text) {
  const src = String(text).replace(/\r\n?/g, '\n');
  const spans = [];
  let masked = '';
  let i = 0;

  const push = (tex, display) => {
    spans.push({ tex, display });
    masked += MATH_OPEN + 'M' + (spans.length - 1) + MATH_CLOSE;
  };

  while (i < src.length) {
    // блок кода ```…``` — формулы внутри не трогаем
    if (src.startsWith('```', i)) {
      const fenceNl = src.indexOf('\n', i + 3);
      if (fenceNl !== -1) {
        const close = src.indexOf('```', fenceNl + 1);
        const stop = close === -1 ? src.length : close + 3;
        masked += src.slice(i, stop);
        i = stop;
        continue;
      }
    }
    // инлайн-код `…`
    if (src[i] === '`') {
      const nl = src.indexOf('\n', i + 1);
      const close = src.indexOf('`', i + 1);
      if (close > i + 1 && (nl === -1 || close < nl)) {
        masked += src.slice(i, close + 1);
        i = close + 1;
        continue;
      }
      masked += src[i++];
      continue;
    }
    // \$ — литерал «$», формулу не открывает
    if (src[i] === '\\' && src[i + 1] === '$') {
      masked += '$';
      i += 2;
      continue;
    }
    // $$…$$ — display, приоритет над одиночным $
    if (src.startsWith('$$', i)) {
      const close = src.indexOf('$$', i + 2);
      if (close > i + 2) {
        push(src.slice(i + 2, close), true);
        i = close + 2;
        continue;
      }
      masked += '$$';
      i += 2;
      continue;
    }
    // \[…\] — display
    if (src[i] === '\\' && src[i + 1] === '[') {
      const close = src.indexOf('\\]', i + 2);
      if (close !== -1) {
        push(src.slice(i + 2, close), true);
        i = close + 2;
        continue;
      }
      masked += '\\[';
      i += 2;
      continue;
    }
    // \(…\) — inline
    if (src[i] === '\\' && src[i + 1] === '(') {
      const close = src.indexOf('\\)', i + 2);
      if (close !== -1) {
        push(src.slice(i + 2, close), false);
        i = close + 2;
        continue;
      }
      masked += '\\(';
      i += 2;
      continue;
    }
    // $…$ — inline с ограничениями (пробелы у делимитеров, цифра после закрывающего)
    if (src[i] === '$' && i + 1 < src.length && !/\s/.test(src[i + 1])) {
      const nl = src.indexOf('\n', i + 1);
      const limit = nl === -1 ? src.length : nl;
      let close = -1;
      for (let j = i + 1; j < limit; j++) {
        if (src[j] !== '$' || src[j - 1] === '\\' || /\s/.test(src[j - 1])) continue;
        if (/[0-9]/.test(src[j + 1] || '')) continue;
        close = j;
        break;
      }
      if (close !== -1) {
        push(src.slice(i + 1, close), false);
        i = close + 1;
        continue;
      }
    }
    masked += src[i++];
  }
  return { masked, spans };
}

function renderMath(span) {
  const katexLib = getKatex();
  if (!katexLib) return `<span class="math-fallback">${escapeHtml(span.tex)}</span>`;
  const key = (span.display ? '1:' : '0:') + span.tex;
  const cached = mathCache.get(key);
  if (cached !== undefined) return cached;
  let html;
  try {
    html = katexLib.renderToString(span.tex, {
      displayMode: !!span.display,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml'
    });
  } catch {
    return `<span class="math-fallback">${escapeHtml(span.tex)}</span>`;
  }
  if (mathCache.size >= MATH_CACHE_LIMIT) mathCache.clear();
  mathCache.set(key, html);
  return html;
}

function restoreMath(html, spans) {
  return String(html).replace(MATH_PLACEHOLDER_RE, (placeholder, idx) => {
    const span = spans[+idx];
    return span ? renderMath(span) : placeholder;
  });
}

// Простой markdown → HTML
function md(text) {
  const { masked, spans } = extractMath(text);
  let t = masked;
  const blocks = [];
  const stash = html => { blocks.push(html); return '\u0000' + (blocks.length - 1) + '\u0000'; };
  t = escapeHtml(t);
  t = t.replace(/```(\w*)[ \t]*\n([\s\S]*?)(?:```|$)/g, (_, lang, code) => stash('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>'));
  // картинки — только data:URL (картинки из PDF-книг); внешние URL не подставляем
  t = t.replace(/!\[([^\]]*)\]\((data:image\/[a-z0-9.+-]+;base64,[^)\s]+)\)/gi,
    (_, alt, src) => stash(`<img class="book-img" alt="${alt}" src="${src}">`));
  t = t.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  t = t.replace(/^#### (.*)$/gm, '<h4>$1</h4>');
  t = t.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  t = t.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  t = t.replace(/^# (.*)$/gm, '<h2>$1</h2>');
  t = t.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
  // таблицы: блоки строк, начинающихся с |
  t = t.replace(/(?:^[ \t]*\|.*\|[ \t]*$\n?)+/gm, block => {
    const rows = block.trim().split('\n')
      .map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    const isSep = r => r.every(c => /^:?-{2,}:?$/.test(c));
    let html = '<table>', bodyFrom = 0;
    if (rows.length > 1 && isSep(rows[1])) {
      html += '<thead><tr>' + rows[0].map(c => `<th>${c}</th>`).join('') + '</tr></thead>';
      bodyFrom = 2;
    }
    html += '<tbody>' + rows.slice(bodyFrom)
      .filter(r => !isSep(r))
      .map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') +
      '</tbody></table>';
    return html;
  });
  const lines = t.split('\n');
  const isDisplayOnly = line => {
    const m = line.trim().match(/^\uE000M(\d+)\uE001$/);
    return !!(m && spans[+m[1]] && spans[+m[1]].display);
  };
  let html = '', inUl = false, inOl = false;
  for (const line of lines) {
    const ul = line.match(/^\s*[-*•] (.*)$/);
    const ol = line.match(/^\s*\d+[.)] (.*)$/);
    if (ul) {
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += '<li>' + ul[1] + '</li>';
    } else if (ol) {
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += '<li>' + ol[1] + '</li>';
    } else {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
      if (line.trim() && !isDisplayOnly(line) && !/^<h\d|^<pre|^<blockquote|^<table|^\u0000/.test(line.trim())) html += '<p>' + line + '</p>';
      else html += line;
    }
  }
  if (inUl) html += '</ul>';
  if (inOl) html += '</ol>';
  return restoreMath(html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]), spans);
}

// Короткое всплывающее уведомление с опциональной кнопкой действия
function showToast(text, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  let wrap = document.getElementById('app-toasts');
  if (!wrap) {
    wrap = el('<div id="app-toasts" class="ach-toasts"></div>');
    document.body.appendChild(wrap);
  }
  const action = options.action && options.action.label ? options.action : null;
  const duration = Number(options.duration) > 0 ? Number(options.duration) : 4000;
  const toast = el(`<div class="ach-toast app-toast" role="status">
    <span class="icon">${icon('award')}</span>
    <div class="toast-body"><div class="ach-toast-sub">${escapeHtml(text)}</div></div>
    ${action ? `<button class="btn small toast-action">${escapeHtml(action.label)}</button>` : ''}
  </div>`);
  wrap.appendChild(toast);
  const dismiss = () => {
    if (!toast.isConnected) return;
    toast.classList.add('out');
    setTimeout(() => toast.remove(), 500);
  };
  if (action) {
    toast.querySelector('.toast-action').addEventListener('click', () => {
      toast.remove();
      if (typeof action.onClick !== 'function') return;
      try {
        const result = action.onClick();
        if (result && typeof result.catch === 'function') result.catch(e => appLog('toast_action_error', e && e.message));
      } catch (e) {
        appLog('toast_action_error', e && e.message);
      }
    });
  }
  setTimeout(dismiss, duration);
  return toast;
}

// Инлайн-markdown для коротких фрагментов (вопросы, ответы, карточки): формулы, код, жирный
function mdInline(text) {
  const { masked, spans } = extractMath(text);
  let t = escapeHtml(masked);
  t = t.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  t = t.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  return restoreMath(t, spans);
}

// Лёгкое конфетти без библиотек: 24 DOM-частицы, уважает prefers-reduced-motion
function fireConfetti() {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (typeof document === 'undefined' || !document.body) return false;
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    layer.setAttribute('aria-hidden', 'true');
    const colors = ['var(--accent)', 'var(--good)', 'var(--warn)', '#8b7cf6'];
    for (let i = 0; i < 24; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = (Math.random() * 100).toFixed(1) + '%';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = Math.round(Math.random() * 140) + 'ms';
      piece.style.setProperty('--drift', Math.round(Math.random() * 90 - 45) + 'px');
      layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 900);
    return true;
  } catch {
    return false;
  }
}
/* ================= Всплывающие меню ================= */
let popupMenuState = null;

function closePopupMenu() {
  const state = popupMenuState;
  if (!state) return false;
  popupMenuState = null;
  state.menu.classList.add('hidden');
  state.trigger.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', state.onDoc, true);
  document.removeEventListener('keydown', state.onKey, true);
  if (typeof navPopLayer === 'function') navPopLayer(state.layerId);
  if (typeof state.onClose === 'function') {
    try { state.onClose(); } catch { /* закрытие не должно ломать интерфейс */ }
  }
  return true;
}

/* Одно открытое меню на приложение: повторный клик по триггеру закрывает его. */
function togglePopupMenu(wrap, trigger, menu, opts = {}) {
  if (!wrap || !trigger || !menu) return false;
  if (popupMenuState && popupMenuState.menu === menu && !menu.classList.contains('hidden')) {
    closePopupMenu();
    return false;
  }
  closePopupMenu();
  const options = opts && typeof opts === 'object' ? opts : {};
  const state = {
    wrap,
    trigger,
    menu,
    layerId: options.layerId || 'popup-menu',
    onClose: typeof options.onClose === 'function' ? options.onClose : null
  };
  state.onDoc = event => {
    if (!wrap.contains(event.target)) closePopupMenu();
  };
  state.onKey = event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    closePopupMenu();
    if (typeof trigger.focus === 'function') trigger.focus();
  };
  menu.classList.remove('hidden');
  trigger.setAttribute('aria-expanded', 'true');
  popupMenuState = state;
  document.addEventListener('pointerdown', state.onDoc, true);
  document.addEventListener('keydown', state.onKey, true);
  if (typeof navPushLayer === 'function') navPushLayer(state.layerId, closePopupMenu);
  if (typeof options.onOpen === 'function') {
    try { options.onOpen(); } catch { /* необязательный хук */ }
  }
  return true;
}