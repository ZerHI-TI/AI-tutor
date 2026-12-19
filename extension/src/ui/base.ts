import * as vscode from 'vscode';

export function nonce(): string {
  return Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
}

export function baseStyles(): string {
  return `
    :root { color-scheme: light dark; }
    * { box-sizing: border-box; }
    html, body { min-height: 100%; }
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size, 13px);
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      margin: 0;
      padding: 0;
    }
    [hidden] { display: none !important; }
    h1, h2, h3, h4 { font-weight: 600; margin: 0; }
    .wrap { max-width: 980px; margin: 0 auto; padding: 18px 20px 40px; }
    .wrap.dashboard { max-width: none; padding: 12px 12px 32px; }
    .row { display: flex; align-items: center; gap: 8px; }
    .between { justify-content: space-between; }
    .wrap-row { flex-wrap: wrap; }
    .grow { flex: 1 1 auto; min-width: 0; }
    .muted { color: var(--vscode-descriptionForeground); }
    .hint { font-size: 11px; line-height: 1.45; color: var(--vscode-descriptionForeground); margin: 8px 0 0; }

    button {
      font-family: inherit;
      font-size: 12px;
      border: 1px solid var(--vscode-button-border, transparent);
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border-radius: 4px;
      padding: 5px 10px;
      cursor: pointer;
    }
    button:hover { background: var(--vscode-button-hoverBackground); }
    button:disabled { opacity: .55; cursor: default; }
    button.secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
    button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
    button.small { padding: 3px 8px; font-size: 11px; }
    button.ghost { background: transparent; border-color: transparent; color: var(--vscode-foreground); }
    button.ghost:hover { background: var(--vscode-toolbar-hoverBackground); }
    button:focus-visible, .tab:focus-visible, input:focus-visible {
      outline: 1px solid var(--vscode-focusBorder);
      outline-offset: 1px;
    }

    input[type="text"], input[type="password"], input[type="number"], select {
      width: 100%;
      font-family: inherit;
      font-size: 12px;
      color: var(--vscode-input-foreground);
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, transparent);
      border-radius: 4px;
      padding: 5px 7px;
    }
    input::placeholder { color: var(--vscode-input-placeholderForeground); }
    label { display: block; font-size: 11px; color: var(--vscode-descriptionForeground); margin-bottom: 4px; }
    .field { margin-bottom: 10px; }

    .app-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
    .brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .brand-mark {
      width: 30px; height: 30px; border-radius: 9px; flex: none;
      display: grid; place-items: center;
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      font-weight: 700; font-size: 11px; letter-spacing: .02em;
    }
    .brand h1 { font-size: 14px; line-height: 1.2; }
    .brand .sub {
      font-size: 11px; color: var(--vscode-descriptionForeground);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      max-width: 210px;
    }
    .head-actions { display: flex; align-items: center; gap: 2px; flex: none; }

    .banner {
      border: 1px solid var(--vscode-inputValidation-warningBorder, var(--vscode-panel-border));
      background: var(--vscode-inputValidation-warningBackground, var(--vscode-editorWidget-background));
      border-radius: 8px;
      padding: 9px 11px;
      margin-bottom: 10px;
      display: flex; align-items: center; gap: 10px;
    }
    .banner .banner-text { flex: 1 1 auto; min-width: 0; font-size: 11px; line-height: 1.4; }
    .banner strong { display: block; font-size: 12px; margin-bottom: 2px; }

    .tabs {
      display: flex; gap: 2px;
      border-bottom: 1px solid var(--vscode-panel-border);
      margin: 4px 0 12px;
    }
    .tab {
      flex: 1 1 0;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      color: var(--vscode-descriptionForeground);
      padding: 7px 4px;
      font-size: 12px;
      cursor: pointer;
    }
    .tab:hover { color: var(--vscode-foreground); background: transparent; }
    .tab[aria-selected="true"] {
      color: var(--vscode-foreground);
      border-bottom-color: var(--vscode-focusBorder);
      font-weight: 600;
    }
    .tab .badge { margin-left: 4px; }

    .badge {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 16px; height: 16px; padding: 0 4px;
      border-radius: 8px;
      font-size: 10px; line-height: 1;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .chip {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 1px 7px; border-radius: 999px;
      font-size: 10px; line-height: 1.6;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
      white-space: nowrap;
    }
    .chip.ok { background: var(--vscode-testing-iconPassed, #2ea04326); color: var(--vscode-testing-iconPassed, #2ea043); }
    .chip.fail { background: var(--vscode-inputValidation-errorBackground); color: var(--vscode-errorForeground); }
    .chip.warn { background: var(--vscode-inputValidation-warningBackground); color: var(--vscode-foreground); }
    .chip.plain { background: var(--vscode-editorWidget-background); color: var(--vscode-descriptionForeground); border: 1px solid var(--vscode-panel-border); }

    .card {
      border: 1px solid var(--vscode-panel-border);
      border-radius: 10px;
      background: var(--vscode-editorWidget-background);
      padding: 10px 12px;
      margin-bottom: 8px;
    }
    .card-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .card-title { font-weight: 600; font-size: 12px; overflow-wrap: anywhere; }
    .card-sub { font-size: 10px; color: var(--vscode-descriptionForeground); }
    .clamp {
      display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;
      overflow: hidden; margin: 5px 0; line-height: 1.4; font-size: 12px;
      overflow-wrap: anywhere;
    }
    .meta { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 10px; color: var(--vscode-descriptionForeground); margin: 6px 0; }
    .srs { display: inline-flex; align-items: center; gap: 3px; }
    .srs i { width: 6px; height: 6px; border-radius: 50%; background: var(--vscode-editorWidget-border, var(--vscode-panel-border)); }
    .srs i.on { background: var(--vscode-focusBorder); }

    .empty {
      color: var(--vscode-descriptionForeground);
      padding: 22px 10px;
      text-align: center;
      font-size: 12px;
      line-height: 1.5;
    }
    .empty .empty-title { color: var(--vscode-foreground); font-weight: 600; margin-bottom: 4px; }

    .section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 2px 0 8px; }
    .section-head h2 { font-size: 12px; }
    .section-head .hint { margin: 0; }

    .ring-wrap { position: relative; width: 132px; height: 132px; margin: 2px auto 8px; }
    .ring { width: 132px; height: 132px; transform: rotate(-90deg); }
    .ring circle { fill: none; stroke-width: 6; }
    .ring .track { stroke: var(--vscode-editorWidget-border, var(--vscode-panel-border)); }
    .ring .value { stroke: var(--vscode-progressBar-background); stroke-linecap: round; transition: stroke-dashoffset .35s linear; }
    .ring-text { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
    .ring-text b { font-size: 25px; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -.5px; }
    .ring-text span { font-size: 10px; color: var(--vscode-descriptionForeground); text-align: center; padding: 0 14px; }
    .focus-actions { display: flex; justify-content: center; gap: 6px; margin: 6px 0 12px; }

    .meter { height: 6px; border-radius: 3px; background: var(--vscode-editorWidget-border, var(--vscode-panel-border)); overflow: hidden; }
    .meter > i { display: block; height: 100%; background: var(--vscode-progressBar-background); border-radius: 3px; }
    .meter-label { display: flex; justify-content: space-between; gap: 8px; font-size: 10px; color: var(--vscode-descriptionForeground); margin-bottom: 4px; }

    .metric-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
    .metric { border: 1px solid var(--vscode-panel-border); border-radius: 9px; background: var(--vscode-editorWidget-background); padding: 8px 10px; min-width: 0; }
    .metric b { display: block; font-size: 17px; line-height: 1.2; font-variant-numeric: tabular-nums; }
    .metric span { display: block; font-size: 10px; color: var(--vscode-descriptionForeground); margin-top: 2px; overflow-wrap: anywhere; }

    .bars { display: flex; align-items: flex-end; gap: 3px; height: 68px; padding-top: 6px; }
    .bar { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 3px; height: 100%; }
    .bar i { width: 100%; max-width: 16px; min-height: 2px; border-radius: 3px 3px 0 0; background: var(--vscode-progressBar-background); opacity: .85; }
    .bar em { font-size: 9px; font-style: normal; color: var(--vscode-descriptionForeground); }

    .settings-card { margin-bottom: 12px; }
    .presets { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 10px; }
    .test-result { margin-top: 9px; font-size: 11px; line-height: 1.45; }
    .test-result .message { overflow-wrap: anywhere; white-space: pre-wrap; }
    .test-result .hint-line { color: var(--vscode-descriptionForeground); margin-top: 3px; }
    .test-result.ok { color: var(--vscode-testing-iconPassed, #2ea043); }
    .test-result.fail { color: var(--vscode-errorForeground); }

    .status { color: var(--vscode-descriptionForeground); font-size: 12px; margin-bottom: 10px; white-space: pre-wrap; }
    .panel-head {
      position: sticky; top: 0; z-index: 3;
      display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
      background: var(--vscode-editor-background);
      padding: 4px 0 8px;
      margin-bottom: 4px;
      border-bottom: 1px solid var(--vscode-panel-border);
    }
    .panel-title { min-width: 0; }
    .panel-title h1 { font-size: 14px; line-height: 1.25; overflow-wrap: anywhere; }
    .panel-sub { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; margin-top: 3px; font-size: 10px; color: var(--vscode-descriptionForeground); }
    .panel-actions { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; flex: none; max-width: 55%; }

    .error-card {
      border: 1px solid var(--vscode-inputValidation-errorBorder, var(--vscode-panel-border));
      background: var(--vscode-inputValidation-errorBackground, var(--vscode-editorWidget-background));
      border-radius: 10px;
      padding: 12px 14px;
      margin: 8px 0 14px;
    }
    .error-title { font-weight: 600; font-size: 13px; margin-bottom: 6px; }
    .error-text {
      margin: 0 0 10px;
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      line-height: 1.5;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: var(--vscode-foreground);
    }
    .error-actions { display: flex; flex-wrap: wrap; gap: 5px; }

    .stream-cursor {
      display: inline-block;
      width: 7px; height: 1em;
      margin-left: 2px;
      vertical-align: -2px;
      background: var(--vscode-editorCursor-foreground, var(--vscode-focusBorder));
      animation: blink 1s steps(2, start) infinite;
    }
    @keyframes blink { 50% { opacity: 0; } }

    .markdown { line-height: 1.55; font-size: 14px; overflow-wrap: anywhere; }
    .markdown h1, .markdown h2, .markdown h3, .markdown h4 { line-height: 1.25; margin: 1.1em 0 .45em; }
    .markdown p { margin: .55em 0; }
    .markdown ul, .markdown ol { margin: .5em 0 .7em 1.3em; padding: 0; }
    .markdown li { margin: .25em 0; }
    .markdown code { font-family: var(--vscode-editor-font-family); background: var(--vscode-textCodeBlock-background); border-radius: 3px; padding: .1em .3em; }
    .markdown pre { background: var(--vscode-textCodeBlock-background); padding: 10px 12px; border-radius: 6px; overflow: auto; }
    .markdown pre code { background: transparent; padding: 0; }
    .markdown blockquote { margin: .7em 0; padding: .2em .9em; border-left: 3px solid var(--vscode-textLink-foreground); color: var(--vscode-descriptionForeground); }
    .markdown table { border-collapse: collapse; margin: .8em 0; width: 100%; }
    .markdown th, .markdown td { border: 1px solid var(--vscode-panel-border); padding: 5px 8px; text-align: left; vertical-align: top; }
    .markdown th { background: var(--vscode-editorWidget-background); }
    .markdown .finding { cursor: pointer; border-left: 3px solid var(--vscode-textLink-foreground); padding-left: 8px; }
    .markdown .finding:hover { background: var(--vscode-list-hoverBackground); }
    .line-badge { display: inline-block; min-width: 2.2em; text-align: center; font-size: 11px; padding: 1px 5px; margin-right: 6px; border-radius: 10px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
    .severity { display: inline-block; margin-right: 6px; padding: 0 5px; border-radius: 3px; font-size: 10px; font-weight: 600; vertical-align: 1px; }
    .severity.error { background: var(--vscode-inputValidation-errorBackground); color: var(--vscode-errorForeground); }
    .severity.warning { background: var(--vscode-inputValidation-warningBackground); color: var(--vscode-foreground); }
    .katex-display { overflow-x: auto; overflow-y: hidden; }
    .math-fallback { color: var(--vscode-descriptionForeground); font-family: var(--vscode-editor-font-family); }
  `;
}

function serializeState(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function webviewHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  body: string,
  script = '',
  options: { bodyClass?: string; state?: unknown } = {}
): string {
  const n = nonce();
  const katexCss = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'katex', 'katex.min.css'));
  const csp = [
    `default-src 'none'`,
    `img-src ${webview.cspSource} data:`,
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `font-src ${webview.cspSource}`,
    `script-src 'nonce-${n}'`
  ].join('; ');
  const state = options.state === undefined ? '' : `<script nonce="${n}">window.__AI_TUTOR_STATE__ = ${serializeState(options.state)};</script>`;
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${katexCss}">
<style>${baseStyles()}</style>
</head>
<body>
${state}
<div class="wrap${options.bodyClass ? ` ${options.bodyClass}` : ''}">${body}</div>
<script nonce="${n}">${script}</script>
</body>
</html>`;
}

export abstract class BasePanel {
  protected panel: vscode.WebviewPanel | null = null;

  constructor(
    protected readonly extensionUri: vscode.Uri,
    private readonly viewType: string,
    private readonly title: string
  ) {}

  protected showPanel(): vscode.WebviewPanel {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Beside, true);
      return this.panel;
    }
    this.panel = vscode.window.createWebviewPanel(
      this.viewType,
      this.title,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
      }
    );
    this.panel.onDidDispose(() => {
      this.panel = null;
      this.onDisposed();
    });
    return this.panel;
  }

  protected onDisposed(): void {}

  protected setHtml(body: string, script = '', state?: unknown): void {
    if (!this.panel) return;
    this.panel.webview.html = webviewHtml(this.panel.webview, this.extensionUri, body, script, { state });
  }

  dispose(): void {
    this.panel?.dispose();
    this.panel = null;
  }
}