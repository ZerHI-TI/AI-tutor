import katex from 'katex';

const MATH_OPEN = '\uE000';
const MATH_CLOSE = '\uE001';
const MATH_PLACEHOLDER_RE = /[\uE000]M(\d+)\uE001/g;
const MATH_CACHE_LIMIT = 500;
const mathCache = new Map<string, string>();

export interface MathSpan {
  tex: string;
  display: boolean;
}

export function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function extractMath(text: unknown): { masked: string; spans: MathSpan[] } {
  const source = String(text ?? '').replace(/\r\n?/g, '\n');
  const spans: MathSpan[] = [];
  let masked = '';
  let index = 0;
  const push = (tex: string, display: boolean) => {
    spans.push({ tex, display });
    masked += `${MATH_OPEN}M${spans.length - 1}${MATH_CLOSE}`;
  };

  while (index < source.length) {
    if (source.startsWith('```', index)) {
      const fenceNl = source.indexOf('\n', index + 3);
      if (fenceNl !== -1) {
        const close = source.indexOf('```', fenceNl + 1);
        const stop = close === -1 ? source.length : close + 3;
        masked += source.slice(index, stop);
        index = stop;
        continue;
      }
    }
    if (source[index] === '`') {
      const nl = source.indexOf('\n', index + 1);
      const close = source.indexOf('`', index + 1);
      if (close > index + 1 && (nl === -1 || close < nl)) {
        masked += source.slice(index, close + 1);
        index = close + 1;
        continue;
      }
      masked += source[index++];
      continue;
    }
    if (source[index] === '\\' && source[index + 1] === '$') {
      masked += '$';
      index += 2;
      continue;
    }
    if (source.startsWith('$$', index)) {
      const close = source.indexOf('$$', index + 2);
      if (close > index + 2) {
        push(source.slice(index + 2, close), true);
        index = close + 2;
        continue;
      }
      masked += '$$';
      index += 2;
      continue;
    }
    if (source[index] === '\\' && source[index + 1] === '[') {
      const close = source.indexOf('\\]', index + 2);
      if (close !== -1) {
        push(source.slice(index + 2, close), true);
        index = close + 2;
        continue;
      }
      masked += '\\[';
      index += 2;
      continue;
    }
    if (source[index] === '\\' && source[index + 1] === '(') {
      const close = source.indexOf('\\)', index + 2);
      if (close !== -1) {
        push(source.slice(index + 2, close), false);
        index = close + 2;
        continue;
      }
      masked += '\\(';
      index += 2;
      continue;
    }
    if (source[index] === '$' && index + 1 < source.length && !/\s/.test(source[index + 1])) {
      const nl = source.indexOf('\n', index + 1);
      const limit = nl === -1 ? source.length : nl;
      let close = -1;
      for (let cursor = index + 1; cursor < limit; cursor++) {
        if (source[cursor] !== '$' || source[cursor - 1] === '\\' || /\s/.test(source[cursor - 1])) continue;
        if (/[0-9]/.test(source[cursor + 1] || '')) continue;
        close = cursor;
        break;
      }
      if (close !== -1) {
        push(source.slice(index + 1, close), false);
        index = close + 1;
        continue;
      }
    }
    masked += source[index++];
  }
  return { masked, spans };
}

export function renderMath(span: MathSpan): string {
  const key = `${span.display ? '1' : '0'}:${span.tex}`;
  const cached = mathCache.get(key);
  if (cached !== undefined) return cached;
  let html: string;
  try {
    html = katex.renderToString(span.tex, {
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

export function restoreMath(html: string, spans: MathSpan[]): string {
  return String(html).replace(MATH_PLACEHOLDER_RE, (placeholder, index) => {
    const span = spans[Number(index)];
    return span ? renderMath(span) : placeholder;
  });
}

function renderTable(block: string): string {
  const rows = block.trim().split('\n').map(row => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim()));
  const isSeparator = (row: string[]) => row.every(cell => /^:?-{2,}:?$/.test(cell));
  let html = '<table>';
  let bodyFrom = 0;
  if (rows.length > 1 && isSeparator(rows[1])) {
    html += '<thead><tr>' + rows[0].map(cell => `<th>${cell}</th>`).join('') + '</tr></thead>';
    bodyFrom = 2;
  }
  html += '<tbody>' + rows.slice(bodyFrom)
    .filter(row => !isSeparator(row))
    .map(row => '<tr>' + row.map(cell => `<td>${cell}</td>`).join('') + '</tr>')
    .join('') + '</tbody></table>';
  return html;
}

export function md(text: unknown): string {
  const { masked, spans } = extractMath(text);
  const blocks: string[] = [];
  const stash = (html: string) => {
    blocks.push(html);
    return `\u0000${blocks.length - 1}\u0000`;
  };
  let value = escapeHtml(masked);
  value = value.replace(/```(\w*)[ \t]*\n([\s\S]*?)(?:```|$)/g, (_match, _lang, code: string) =>
    stash('<pre><code>' + code.replace(/\n$/, '') + '</code></pre>')
  );
  value = value.replace(/!\[([^\]]*)\]\((data:image\/[a-z0-9.+-]+;base64,[^)\s]+)\)/gi,
    (_match, alt: string, src: string) => stash(`<img class="book-img" alt="${alt}" src="${src}">`)
  );
  value = value.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  value = value.replace(/^#### (.*)$/gm, '<h4>$1</h4>');
  value = value.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  value = value.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  value = value.replace(/^# (.*)$/gm, '<h2>$1</h2>');
  value = value.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  value = value.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
  value = value.replace(/(?:^[ \t]*\|.*\|[ \t]*$\n?)+/gm, block => renderTable(block));

  const lines = value.split('\n');
  const isDisplayOnly = (line: string) => {
    const match = line.trim().match(/^\uE000M(\d+)\uE001$/);
    return !!(match && spans[Number(match[1])]?.display);
  };
  let html = '';
  let inUl = false;
  let inOl = false;
  for (const line of lines) {
    const ul = line.match(/^\s*[-*•] (.*)$/);
    const ol = line.match(/^\s*\d+[.)] (.*)$/);
    if (ul) {
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += `<li>${ul[1]}</li>`;
    } else if (ol) {
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += `<li>${ol[1]}</li>`;
    } else {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
      if (line.trim() && !isDisplayOnly(line) && !/^<h\d|^<pre|^<blockquote|^<table|^\u0000/.test(line.trim())) html += `<p>${line}</p>`;
      else html += line;
    }
  }
  if (inUl) html += '</ul>';
  if (inOl) html += '</ol>';
  return restoreMath(html.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => blocks[Number(index)] || ''), spans);
}

export function mdInline(text: unknown): string {
  const { masked, spans } = extractMath(text);
  let value = escapeHtml(masked);
  value = value.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  value = value.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
  return restoreMath(value, spans);
}