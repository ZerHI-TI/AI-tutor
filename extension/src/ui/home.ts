import * as vscode from 'vscode';
import { ConnectionTestResult } from '../core/net';
import { HomeState } from './home-state';
import { webviewHtml } from './base';

export interface HomeHost {
  getHomeState(): HomeState;
  saveAiSettings(values: { baseUrl: string; model: string; apiKey: string }): Promise<void>;
  testConnection(values: { baseUrl: string; model: string; apiKey: string }): Promise<ConnectionTestResult>;
  clearApiKeyFromSettings(): Promise<void>;
  repeatMistake(id: string): void;
  startPractice(): void;
  togglePomodoro(): void;
  resetPomodoro(): void;
  syncNow(): Promise<void>;
}

interface IncomingMessage {
  type?: string;
  id?: string;
  action?: string;
  values?: { baseUrl?: string; model?: string; apiKey?: string };
}

export class HomeViewProvider implements vscode.WebviewViewProvider {
  static readonly viewType = 'aiTutor.mistakes';

  private view: vscode.WebviewView | null = null;
  private ready = false;
  private pendingSettings = false;
  private connection: HomeState['connection'] = { state: 'unknown' };

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly host: HomeHost
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    this.ready = false;
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
    };
    view.webview.onDidReceiveMessage(message => void this.onMessage(message as IncomingMessage));
    view.onDidDispose(() => {
      this.view = null;
      this.ready = false;
    });
    view.webview.html = webviewHtml(
      view.webview,
      this.extensionUri,
      shellBody(),
      homeScript(),
      { bodyClass: 'dashboard', state: this.snapshot() }
    );
  }

  refresh(): void {
    if (!this.view || !this.ready) return;
    this.post({ type: 'state', state: this.snapshot() });
  }

  async showSettings(): Promise<void> {
    try {
      await vscode.commands.executeCommand('aiTutor.mistakes.focus');
    } catch {
      try {
        await vscode.commands.executeCommand('workbench.view.extension.aiTutor');
      } catch {
        // вид недоступен — команда всё равно откроет панель настроек при следующем рендере
      }
    }
    this.pendingSettings = true;
    if (this.ready) {
      this.pendingSettings = false;
      this.post({ type: 'openSettings' });
    }
  }

  dispose(): void {
    this.view = null;
    this.ready = false;
  }

  private snapshot(): HomeState {
    const state = this.host.getHomeState();
    return { ...state, connection: this.connection };
  }

  private post(message: unknown): void {
    void this.view?.webview.postMessage(message);
  }

  private async onMessage(message: IncomingMessage): Promise<void> {
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'ready':
        this.ready = true;
        this.post({ type: 'state', state: this.snapshot() });
        if (this.pendingSettings) {
          this.pendingSettings = false;
          this.post({ type: 'openSettings' });
        }
        return;
      case 'repeat':
        if (typeof message.id === 'string' && message.id) this.host.repeatMistake(message.id);
        return;
      case 'startPractice':
        this.host.startPractice();
        return;
      case 'focus':
        if (message.action === 'reset') this.host.resetPomodoro();
        else this.host.togglePomodoro();
        this.refresh();
        return;
      case 'syncNow':
        await this.host.syncNow();
        this.refresh();
        return;
      case 'saveConfig': {
        const values = message.values || {};
        try {
          await this.host.saveAiSettings({
            baseUrl: String(values.baseUrl || ''),
            model: String(values.model || ''),
            apiKey: String(values.apiKey || '')
          });
          this.connection = { state: 'unknown' };
          this.post({ type: 'saved' });
          this.refresh();
        } catch (error) {
          this.post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
        }
        return;
      }
      case 'testConnection': {
        const values = message.values || {};
        this.post({ type: 'testing' });
        const result = await this.host.testConnection({
          baseUrl: String(values.baseUrl || ''),
          model: String(values.model || ''),
          apiKey: String(values.apiKey || '')
        });
        this.connection = result.ok
          ? { state: 'ok', message: result.message, latencyMs: result.latencyMs }
          : { state: 'fail', message: result.message, hint: result.hint };
        this.post({ type: 'testResult', result });
        this.refresh();
        return;
      }
      case 'clearKey':
        await this.host.clearApiKeyFromSettings();
        this.connection = { state: 'unknown' };
        this.post({ type: 'saved', message: 'Ключ удалён.' });
        this.refresh();
        return;
      default:
        return;
    }
  }
}

function shellBody(): string {
  return `
    <header class="app-head">
      <div class="brand">
        <div class="brand-mark">AI</div>
        <div class="grow">
          <h1>AI-тютор</h1>
          <div class="sub" id="subtitle">Загрузка…</div>
        </div>
      </div>
      <div class="head-actions">
        <button class="ghost" id="sync-btn" title="Синхронизировать сейчас" aria-label="Синхронизировать сейчас">↻</button>
        <button class="ghost" id="settings-btn" title="Настройки API" aria-label="Настройки API">⚙</button>
      </div>
    </header>

    <div class="banner" id="setup-banner" hidden>
      <div class="banner-text" id="setup-text"></div>
      <button class="small" id="setup-open">Настроить</button>
    </div>

    <section class="card settings-card" id="settings-card" hidden>
      <div class="row between" style="margin-bottom:10px">
        <h2 style="font-size:12px">Настройки API</h2>
        <button class="ghost" id="settings-close" title="Закрыть" aria-label="Закрыть">×</button>
      </div>
      <div class="field">
        <label for="base-url">Base URL</label>
        <input id="base-url" type="text" spellcheck="false" placeholder="https://api.openai.com/v1">
      </div>
      <div class="presets" id="presets"></div>
      <div class="field">
        <label for="model">Модель</label>
        <input id="model" type="text" spellcheck="false" placeholder="gpt-4o-mini">
      </div>
      <div class="field">
        <label for="api-key">API-ключ</label>
        <input id="api-key" type="password" autocomplete="off" placeholder="Ключ хранится в SecretStorage">
      </div>
      <div class="row wrap-row">
        <button class="small" id="save-settings">Сохранить</button>
        <button class="small secondary" id="test-settings">Проверить соединение</button>
        <button class="small secondary" id="clear-key">Удалить ключ</button>
      </div>
      <div class="test-result" id="test-result" hidden></div>
      <p class="hint">Ключ хранится в SecretStorage VS Code и не попадает в sync-файл, бэкап или логи.</p>
    </section>

    <nav class="tabs" role="tablist" aria-label="Разделы AI-тютор">
      <button class="tab" role="tab" data-tab="mistakes" aria-selected="true" aria-controls="panel-mistakes">Ошибки <span class="badge" id="due-badge">0</span></button>
      <button class="tab" role="tab" data-tab="focus" aria-selected="false" aria-controls="panel-focus">Фокус</button>
      <button class="tab" role="tab" data-tab="progress" aria-selected="false" aria-controls="panel-progress">Прогресс</button>
    </nav>

    <section id="panel-mistakes" role="tabpanel" data-panel="mistakes">
      <div class="section-head">
        <div class="row">
          <h2>Повторение</h2>
          <span class="chip plain" id="mistakes-total">0</span>
        </div>
        <div class="row">
          <button class="small secondary" id="filter-due">Пора</button>
          <button class="small" data-practice="1">Практика</button>
        </div>
      </div>
      <div id="mistakes-list"></div>
    </section>

    <section id="panel-focus" role="tabpanel" data-panel="focus" hidden>
      <div class="card">
        <div class="ring-wrap">
          <svg class="ring" viewBox="0 0 132 132" aria-hidden="true">
            <circle class="track" cx="66" cy="66" r="58"></circle>
            <circle class="value" id="ring-value" cx="66" cy="66" r="58"></circle>
          </svg>
          <div class="ring-text">
            <b id="timer-text">00:00</b>
            <span id="timer-mode">Фокус</span>
          </div>
        </div>
        <div class="focus-actions">
          <button id="focus-toggle">Старт</button>
          <button class="secondary" id="focus-reset">Сброс</button>
        </div>
        <div class="meter-label">
          <span>Цель дня</span>
          <span id="goal-label">0 / 90 мин</span>
        </div>
        <div class="meter"><i id="goal-meter" style="width:0%"></i></div>
        <div class="meta" style="justify-content:space-between;margin-top:8px">
          <span id="streak-label">Серия: 0</span>
          <span id="freeze-label"></span>
        </div>
      </div>
    </section>

    <section id="panel-progress" role="tabpanel" data-panel="progress" hidden>
      <div class="metric-grid">
        <div class="metric"><b id="metric-focus">0 мин</b><span>фокус сегодня</span></div>
        <div class="metric"><b id="metric-due">0</b><span>ошибок к повторению</span></div>
        <div class="metric"><b id="metric-tokens">0</b><span>токенов за день</span></div>
        <div class="metric"><b id="metric-cost">$0</b><span>расход за день</span></div>
      </div>
      <div class="card">
        <div class="section-head">
          <h2>14 дней</h2>
          <span class="hint">минуты фокуса</span>
        </div>
        <div class="bars" id="bars"></div>
      </div>
      <div class="card">
        <div class="row between"><span class="muted">Ачивки</span><b id="metric-ach">0</b></div>
        <div class="row between" style="margin-top:6px"><span class="muted">Синхронизация</span><span id="sync-state" class="chip plain"></span></div>
        <div class="row" style="margin-top:8px">
          <button class="small secondary" id="sync-now">Синхронизировать сейчас</button>
        </div>
      </div>
    </section>`;
}

function homeScript(): string {
  return `
    const vscode = acquireVsCodeApi();
    const $ = id => document.getElementById(id);
    const state = { data: window.__AI_TUTOR_STATE__ || null, dueOnly: false };
    const CIRC = 2 * Math.PI * 58;
    let settingsSeen = false;

    function esc(value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
        return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;';
      });
    }

    function clock(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      const minutes = Math.floor(total / 60);
      const rest = total % 60;
      return (minutes < 10 ? '0' : '') + minutes + ':' + (rest < 10 ? '0' : '') + rest;
    }

    function setText(id, text) {
      const el = $(id);
      if (el) el.textContent = text;
    }

    function connectionLabel(connection) {
      if (!connection || connection.state !== 'ok' && connection.state !== 'fail') return 'не проверено';
      if (connection.state === 'ok') return 'соединение ok';
      return 'ошибка соединения';
    }

    function renderHeader(s) {
      const connection = s.connection || { state: 'unknown' };
      const chipClass = connection.state === 'ok' ? 'ok' : connection.state === 'fail' ? 'fail' : 'plain';
      const title = connection.message || 'Соединение ещё не проверялось';
      $('subtitle').innerHTML =
        '<span>' + esc(s.ai.model) + '</span>' +
        '<span class="chip plain">' + esc(s.ai.provider) + '</span>' +
        '<span class="chip ' + chipClass + '" title="' + esc(title) + '">' + esc(connectionLabel(connection)) + '</span>';
    }

    function renderBanner(s) {
      const banner = $('setup-banner');
      if (!s.ai.hasApiKey) {
        banner.hidden = false;
        $('setup-text').innerHTML = '<strong>Модель не подключена</strong>Укажите Base URL и API-ключ, чтобы пользоваться объяснениями, ревью и практикой.';
        $('setup-open').textContent = 'Настроить';
        return;
      }
      if (s.connection && s.connection.state === 'fail') {
        banner.hidden = false;
        $('setup-text').innerHTML = '<strong>Соединение не работает</strong>' + esc(s.connection.message || 'Проверьте Base URL и ключ.');
        $('setup-open').textContent = 'Проверить';
        return;
      }
      banner.hidden = true;
    }

    function mistakeCard(item) {
      let dots = '';
      for (let index = 0; index < 3; index++) dots += '<i class="' + (index < item.stage ? 'on' : '') + '"></i>';
      return '<article class="card">' +
        '<div class="card-head">' +
          '<span class="card-title">' + esc(item.topic) + '</span>' +
          '<span class="chip ' + (item.due ? 'warn' : 'plain') + '">' + esc(item.dueLabel) + '</span>' +
        '</div>' +
        '<div class="clamp">' + esc(item.question) + '</div>' +
        '<div class="meta">' +
          '<span class="srs" title="SRS ' + item.stage + '/3">' + dots + '</span>' +
          '<span>ошибок: ' + item.errorCount + '</span>' +
          (item.discName ? '<span>' + esc(item.discName) + '</span>' : '') +
        '</div>' +
        '<button class="small" data-repeat="' + esc(item.id) + '">Повторить</button>' +
      '</article>';
    }

    function renderMistakes(s) {
      setText('due-badge', String(s.mistakes.due));
      setText('mistakes-total', String(s.mistakes.total));
      const filter = $('filter-due');
      filter.textContent = state.dueOnly ? 'Все' : 'Пора';
      filter.className = state.dueOnly ? 'small' : 'small secondary';
      const items = s.mistakes.items.filter(item => !state.dueOnly || item.due);
      $('mistakes-list').innerHTML = items.length
        ? items.map(mistakeCard).join('')
        : '<div class="empty"><div class="empty-title">Активных ошибок нет</div>' +
          'Неверные ответы из практики и проверок появятся здесь.' +
          '<div style="margin-top:10px"><button class="small secondary" data-practice="1">Начать практику</button></div></div>';
    }

    function renderFocus(s) {
      const p = s.pomodoro;
      setText('focus-toggle', p.status === 'running' ? 'Пауза' : p.status === 'paused' ? 'Продолжить' : 'Старт');
      setText('timer-mode', p.modeLabel);
      setText('goal-label', p.todayFocusMin + ' / ' + p.goalMin + ' мин');
      $('goal-meter').style.width = p.goalPercent + '%';
      setText('streak-label', 'Серия: ' + p.streak + ' · лучшее ' + p.best);
      setText('freeze-label', 'Заморозки: ' + p.freezesLeft + '/' + p.freezesTotal);
      updateTimer();
    }

    function updateTimer() {
      if (!state.data) return;
      const p = state.data.pomodoro;
      const remaining = p.status === 'running' && p.endsAt
        ? Math.max(0, Math.ceil((p.endsAt - Date.now()) / 1000))
        : p.remainingSec;
      setText('timer-text', clock(remaining));
      const planned = Math.max(1, p.plannedSec || 1);
      const ratio = Math.max(0, Math.min(1, (planned - remaining) / planned));
      const ring = $('ring-value');
      if (ring) {
        ring.style.strokeDasharray = String(CIRC);
        ring.style.strokeDashoffset = String(CIRC * (1 - ratio));
      }
    }

    function renderProgress(s) {
      setText('metric-focus', s.progress.focusTodayLabel);
      setText('metric-due', String(s.mistakes.due));
      setText('metric-tokens', s.progress.tokensLabel);
      setText('metric-cost', s.progress.costLabel);
      setText('metric-ach', String(s.progress.achievements));
      const syncState = $('sync-state');
      syncState.textContent = s.sync.enabled ? s.sync.label : 'выключена';
      syncState.className = 'chip ' + (s.sync.enabled ? 'plain' : 'warn');
      let max = 1;
      s.progress.days.forEach(day => { max = Math.max(max, day.focusMin); });
      $('bars').innerHTML = s.progress.days.map(day => {
        const height = Math.max(2, Math.round((day.focusMin / max) * 52));
        return '<div class="bar" title="' + esc(day.title) + '"><i style="height:' + height + 'px"></i><em>' + esc(day.label) + '</em></div>';
      }).join('');
    }

    function renderPresets(s) {
      const list = $('presets');
      if (list.getAttribute('data-ready') === '1') return;
      const presets = (s.presets || []).filter(preset => preset.baseUrl);
      list.innerHTML = presets.length
        ? presets.map(preset =>
            '<button class="small secondary preset" data-base="' + esc(preset.baseUrl) + '" data-model="' + esc(preset.model) + '">' + esc(preset.label) + '</button>'
          ).join('')
        : '<span class="hint">Введите адрес вручную.</span>';
      list.setAttribute('data-ready', '1');
    }

    function fillSettings(s) {
      $('base-url').value = s.ai.baseUrl || '';
      $('model').value = s.ai.model || '';
    }

    function applyState() {
      const s = state.data;
      if (!s) return;
      renderHeader(s);
      renderBanner(s);
      renderMistakes(s);
      renderFocus(s);
      renderProgress(s);
      renderPresets(s);
      if (!settingsSeen) {
        fillSettings(s);
        settingsSeen = true;
      }
    }

    function selectTab(tab) {
      document.querySelectorAll('[data-tab]').forEach(el => {
        el.setAttribute('aria-selected', el.getAttribute('data-tab') === tab ? 'true' : 'false');
      });
      document.querySelectorAll('[data-panel]').forEach(el => {
        el.hidden = el.getAttribute('data-panel') !== tab;
      });
    }

    function openSettings() {
      const card = $('settings-card');
      card.hidden = false;
      if (state.data) {
        if (!$('base-url').value) $('base-url').value = state.data.ai.baseUrl || '';
        if (!$('model').value) $('model').value = state.data.ai.model || '';
      }
      if (typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'nearest' });
      setTimeout(() => $('base-url').focus(), 30);
    }

    function showResult(kind, message, hint) {
      const box = $('test-result');
      box.hidden = false;
      box.className = 'test-result' + (kind ? ' ' + kind : '');
      box.innerHTML = '<div class="message">' + esc(message || '') + '</div>' +
        (hint ? '<div class="hint-line">' + esc(hint) + '</div>' : '');
    }

    function formValues() {
      return {
        baseUrl: $('base-url').value.trim(),
        model: $('model').value.trim(),
        apiKey: $('api-key').value
      };
    }

    document.addEventListener('click', event => {
      const target = event.target;
      const repeat = target.closest('[data-repeat]');
      if (repeat) {
        vscode.postMessage({ type: 'repeat', id: repeat.getAttribute('data-repeat') });
        return;
      }
      const practice = target.closest('[data-practice]');
      if (practice) {
        vscode.postMessage({ type: 'startPractice' });
        return;
      }
      const preset = target.closest('[data-base]');
      if (preset) {
        $('base-url').value = preset.getAttribute('data-base');
        $('model').value = preset.getAttribute('data-model');
        document.querySelectorAll('.preset').forEach(el => {
          el.className = el === preset ? 'small preset' : 'small secondary preset';
        });
        showResult('', 'Пресет выбран. Не забудьте сохранить.');
        return;
      }
      const tab = target.closest('[data-tab]');
      if (tab) selectTab(tab.getAttribute('data-tab'));
    });

    $('settings-btn').addEventListener('click', () => {
      const card = $('settings-card');
      if (card.hidden) openSettings();
      else card.hidden = true;
    });
    $('settings-close').addEventListener('click', () => { $('settings-card').hidden = true; });
    $('setup-open').addEventListener('click', openSettings);
    $('sync-btn').addEventListener('click', () => vscode.postMessage({ type: 'syncNow' }));
    $('sync-now').addEventListener('click', () => vscode.postMessage({ type: 'syncNow' }));
    $('filter-due').addEventListener('click', () => {
      state.dueOnly = !state.dueOnly;
      if (state.data) renderMistakes(state.data);
    });
    $('focus-toggle').addEventListener('click', () => vscode.postMessage({ type: 'focus', action: 'toggle' }));
    $('focus-reset').addEventListener('click', () => vscode.postMessage({ type: 'focus', action: 'reset' }));
    $('save-settings').addEventListener('click', () => {
      vscode.postMessage({ type: 'saveConfig', values: formValues() });
      showResult('', 'Сохраняю…');
    });
    $('test-settings').addEventListener('click', () => {
      vscode.postMessage({ type: 'testConnection', values: formValues() });
      showResult('', 'Проверяю соединение…');
    });
    $('clear-key').addEventListener('click', () => vscode.postMessage({ type: 'clearKey' }));

    window.addEventListener('message', event => {
      const message = event.data;
      if (!message || typeof message !== 'object') return;
      if (message.type === 'state') {
        state.data = message.state;
        applyState();
        return;
      }
      if (message.type === 'openSettings') {
        openSettings();
        return;
      }
      if (message.type === 'testing') {
        showResult('', 'Проверяю соединение…');
        return;
      }
      if (message.type === 'testResult' && message.result) {
        const result = message.result;
        const latency = result.ok ? ' · ' + result.latencyMs + ' мс' : '';
        showResult(result.ok ? 'ok' : 'fail', (result.message || '') + latency, result.hint || '');
        return;
      }
      if (message.type === 'saved') {
        $('api-key').value = '';
        showResult('ok', message.message || 'Сохранено.');
        return;
      }
      if (message.type === 'error') {
        showResult('fail', message.message || 'Не удалось сохранить настройки.');
      }
    });

    applyState();
    vscode.postMessage({ type: 'ready' });
    setInterval(updateTimer, 500);
  `;
}