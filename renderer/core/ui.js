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
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Простой markdown → HTML
function md(text) {
  let t = String(text).replace(/\r\n?/g, '\n');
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
      if (line.trim() && !/^<h\d|^<pre|^<blockquote|^<table|^\u0000/.test(line.trim())) html += '<p>' + line + '</p>';
      else html += line;
    }
  }
  if (inUl) html += '</ul>';
  if (inOl) html += '</ol>';
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]);
}
