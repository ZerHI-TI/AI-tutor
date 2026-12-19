import * as vscode from 'vscode';
import { escapeHtml, md } from '../core/markdown';
import { BasePanel } from './base';

interface ReviewOptions {
  status?: string;
  busy?: boolean;
  sourceUri?: vscode.Uri | null;
  onCancel?: (() => void) | null;
  onRetry?: (() => void) | null;
  model?: string;
}

interface ReviewError {
  message: string;
  retry: boolean;
}

export class ReviewPanel extends BasePanel {
  private content = '';
  private statusText = '';
  private busy = false;
  private sourceUri: vscode.Uri | null = null;
  private cancelHandler: (() => void) | null = null;
  private retryHandler: (() => void) | null = null;
  private messageSub: vscode.Disposable | null = null;
  private ready = false;
  private shellSet = false;
  private flushTimer: NodeJS.Timeout | null = null;
  private error: ReviewError | null = null;
  private model = '';
  private titleText = 'AI-тютор';

  constructor(extensionUri: vscode.Uri) {
    super(extensionUri, 'aiTutor.review', 'AI-тютор');
  }

  open(title: string, markdown: string, options: ReviewOptions = {}): void {
    const panel = this.showPanel();
    panel.title = title;
    this.titleText = title;
    this.content = markdown;
    this.statusText = options.status || '';
    this.busy = !!options.busy;
    this.sourceUri = options.sourceUri || null;
    this.cancelHandler = options.onCancel || null;
    this.retryHandler = options.onRetry || null;
    this.model = options.model || '';
    this.error = null;
    if (!this.messageSub) {
      this.messageSub = panel.webview.onDidReceiveMessage(message => this.onMessage(message));
    }
    if (!this.shellSet) {
      this.shellSet = true;
      this.ready = false;
      this.setHtml(shellBody(), reviewScript());
    }
    this.scheduleFlush(true);
  }

  update(markdown: string, status?: string, busy?: boolean): void {
    const wasBusy = this.busy;
    this.content = markdown;
    if (status !== undefined) this.statusText = status;
    if (busy !== undefined) this.busy = busy;
    this.error = null;
    this.scheduleFlush(wasBusy && busy === false);
  }

  setStatus(status: string, busy?: boolean): void {
    this.statusText = status;
    if (busy !== undefined) this.busy = busy;
    this.scheduleFlush(true);
  }

  setError(message: string, options: { retry?: boolean } = {}): void {
    this.content = '';
    this.statusText = '';
    this.busy = false;
    this.error = { message, retry: !!options.retry && !!this.retryHandler };
    this.scheduleFlush(true);
  }

  protected override onDisposed(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.messageSub?.dispose();
    this.messageSub = null;
    this.cancelHandler = null;
    this.retryHandler = null;
    this.ready = false;
    this.shellSet = false;
  }

  private onMessage(message: any): void {
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'ready':
        this.ready = true;
        this.flushNow();
        return;
      case 'cancel':
        this.cancelHandler?.();
        return;
      case 'retry':
        this.retryHandler?.();
        return;
      case 'copy':
        void vscode.env.clipboard.writeText(this.content).then(
          () => this.post({ type: 'toast', text: 'Скопировано.' }),
          () => this.post({ type: 'toast', text: 'Не удалось скопировать.' })
        );
        return;
      case 'settings':
        void vscode.commands.executeCommand('aiTutor.setup');
        return;
      case 'testConnection':
        void vscode.commands.executeCommand('aiTutor.testConnection');
        return;
      case 'openLine':
        if (!this.sourceUri) return;
        this.openLine(this.sourceUri, Number(message.line));
        return;
      default:
        return;
    }
  }

  private post(message: unknown): void {
    void this.panel?.webview.postMessage(message);
  }

  private scheduleFlush(immediate: boolean): void {
    if (!this.panel) return;
    if (immediate) {
      this.flushNow();
      return;
    }
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, 100);
  }

  private flushNow(): void {
    if (!this.panel || !this.ready) return;
    this.post({
      type: 'content',
      title: this.titleText,
      status: this.statusText,
      busy: this.busy,
      html: this.error ? '' : this.renderMarkdown(),
      error: this.error,
      model: this.model
    });
  }

  private renderMarkdown(): string {
    let html = md(this.content).replace(
      /<h([234])>(Строка|Line)\s+(\d+)([\s\S]*?)<\/h\1>/gi,
      (_match, tag: string, _word: string, line: string, rest: string) =>
        `<h${tag} class="finding" data-line="${line}"><span class="line-badge">${line}</span>${rest}</h${tag}>`
    );
    html = html
      .replace(/<strong>Ошибка\.?<\/strong>/g, '<span class="severity error">Ошибка</span>')
      .replace(/<strong>Предупреждение\.?<\/strong>/g, '<span class="severity warning">Предупреждение</span>');
    return html;
  }

  private async openLine(uri: vscode.Uri, line: number): Promise<void> {
    if (!Number.isFinite(line) || line <= 0) return;
    try {
      const document = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(document, { preview: false, viewColumn: vscode.ViewColumn.One });
      const position = new vscode.Position(Math.max(0, line - 1), 0);
      const range = new vscode.Range(position, position);
      editor.selection = new vscode.Selection(position, position);
      editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
    } catch (error) {
      void vscode.window.showErrorMessage(`AI-тютор: не удалось открыть строку: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

function shellBody(): string {
  return `
    <header class="panel-head">
      <div class="panel-title">
        <h1 id="title">AI-тютор</h1>
        <div class="panel-sub" id="subtitle"></div>
      </div>
      <div class="panel-actions">
        <button class="small secondary" id="copy" hidden>Копировать</button>
        <button class="small secondary" id="retry" hidden>Повторить</button>
        <button class="small secondary" id="settings" title="Настройки API">Настройки</button>
        <button class="small" id="cancel" hidden>Отмена</button>
      </div>
    </header>
    <div class="status" id="status" hidden></div>
    <div class="error-card" id="error-card" hidden>
      <div class="error-title">Не удалось выполнить запрос</div>
      <pre class="error-text" id="error-text"></pre>
      <div class="error-actions">
        <button class="small secondary" id="error-test">Проверить соединение</button>
        <button class="small secondary" id="error-settings">Настроить API</button>
        <button class="small" id="error-retry" hidden>Повторить</button>
      </div>
    </div>
    <div class="markdown" id="content"><div class="empty">Пока пусто…</div></div>`;
}

function reviewScript(): string {
  return `
    const vscode = acquireVsCodeApi();
    const $ = id => document.getElementById(id);
    const content = $('content');
    const status = $('status');
    const subtitle = $('subtitle');
    const errorCard = $('error-card');
    const errorText = $('error-text');
    let lastToastTimer = null;

    function esc(value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
        return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;';
      });
    }

    function toast(text) {
      status.hidden = false;
      status.textContent = text;
      if (lastToastTimer) clearTimeout(lastToastTimer);
      lastToastTimer = setTimeout(() => { status.hidden = true; }, 2500);
    }

    function applyContent(message) {
      $('title').textContent = message.title || 'AI-тютор';
      subtitle.innerHTML = message.model ? '<span class="chip plain">' + esc(message.model) + '</span>' : '';
      status.hidden = !message.status;
      status.textContent = message.status || '';

      const hasError = !!message.error;
      errorCard.hidden = !hasError;
      content.hidden = hasError;
      $('copy').hidden = hasError || !message.html;
      $('cancel').hidden = !message.busy;
      $('retry').hidden = !(hasError && message.error.retry);
      $('error-retry').hidden = !(hasError && message.error.retry);

      if (hasError) {
        errorText.textContent = message.error.message || 'Неизвестная ошибка.';
        return;
      }

      const scroller = document.scrollingElement || document.documentElement;
      const atBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 90;
      const previous = scroller.scrollTop;
      content.innerHTML = message.html || '<div class="empty">Пока пусто…</div>';
      if (message.busy) content.insertAdjacentHTML('beforeend', '<span class="stream-cursor"></span>');
      if (atBottom) scroller.scrollTop = scroller.scrollHeight;
      else scroller.scrollTop = previous;
    }

    $('cancel').addEventListener('click', () => vscode.postMessage({ type: 'cancel' }));
    $('copy').addEventListener('click', () => vscode.postMessage({ type: 'copy' }));
    $('retry').addEventListener('click', () => vscode.postMessage({ type: 'retry' }));
    $('settings').addEventListener('click', () => vscode.postMessage({ type: 'settings' }));
    $('error-test').addEventListener('click', () => vscode.postMessage({ type: 'testConnection' }));
    $('error-settings').addEventListener('click', () => vscode.postMessage({ type: 'settings' }));
    $('error-retry').addEventListener('click', () => vscode.postMessage({ type: 'retry' }));

    content.addEventListener('click', event => {
      const finding = event.target.closest('[data-line]');
      if (!finding) return;
      const line = Number(finding.getAttribute('data-line'));
      if (Number.isFinite(line) && line > 0) vscode.postMessage({ type: 'openLine', line });
    });

    window.addEventListener('message', event => {
      const message = event.data;
      if (!message || typeof message !== 'object') return;
      if (message.type === 'content') {
        applyContent(message);
        return;
      }
      if (message.type === 'toast') toast(message.text || '');
    });

    vscode.postMessage({ type: 'ready' });
  `;
}