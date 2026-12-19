import * as vscode from 'vscode';
import { AppContext } from './app-context';
import { explainSelection } from './commands/explain';
import { reviewFile } from './commands/review';
import { checkSolution } from './commands/check';
import { startPractice } from './commands/practice';
import { repeatMistake } from './commands/repeat';
import { applyHotkeys } from './commands/hotkeys';
import { exportBackup, importBackup } from './integration/backup';
import { promptApiKey } from './integration/config';
import { HomeViewProvider } from './ui/home';
import { registerSelection } from './ui/selection';

let app: AppContext | null = null;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const output = vscode.window.createOutputChannel('AI-тютор');
  context.subscriptions.push(output);
  const current = new AppContext(context, output);
  app = current;
  context.subscriptions.push({ dispose: () => current.dispose() });

  await current.initialize();
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(HomeViewProvider.viewType, current.homeView, {
      webviewOptions: { retainContextWhenHidden: true }
    })
  );

  const register = (id: string, handler: (...args: any[]) => any) => {
    context.subscriptions.push(vscode.commands.registerCommand(id, handler));
  };

  register('aiTutor.explainSelection', () => explainSelection(current));
  register('aiTutor.reviewFile', () => reviewFile(current));
  register('aiTutor.checkSolution', () => checkSolution(current));
  register('aiTutor.startPractice', () => startPractice(current));
  register('aiTutor.repeatMistake', (id?: string) => repeatMistake(current, id));
  register('aiTutor.focus.toggle', () => current.togglePomodoro());
  register('aiTutor.openMistakes', async () => {
    try {
      await vscode.commands.executeCommand('aiTutor.mistakes.focus');
    } catch {
      await vscode.commands.executeCommand('workbench.view.extension.aiTutor');
    }
  });
  register('aiTutor.syncNow', async () => {
    const changed = await current.sync.syncNow();
    void vscode.window.showInformationMessage(changed
      ? 'AI-тютор: sync-файл обновлён.'
      : 'AI-тютор: sync-файл уже актуален.');
  });
  register('aiTutor.importBackup', () => importBackup(current.sync));
  register('aiTutor.exportBackup', () => exportBackup(current.sync, current.config));
  register('aiTutor.configureApiKey', () => promptApiKey(current.config));
  register('aiTutor.setup', () => current.showSetup());
  register('aiTutor.testConnection', async () => {
    const result = await current.testConnection({ baseUrl: '', model: '', apiKey: '' });
    if (result.ok) {
      void vscode.window.showInformationMessage(`AI-тютор: соединение работает (${result.latencyMs} мс).`);
      return;
    }
    const action = await vscode.window.showErrorMessage(
      `AI-тютор: ${result.message}${result.hint ? `\n${result.hint}` : ''}`,
      'Настроить',
      'Показать лог'
    );
    if (action === 'Настроить') void vscode.commands.executeCommand('aiTutor.setup');
    else if (action === 'Показать лог') output.show(true);
  });
  register('aiTutor.clearApiKey', async () => {
    const choice = await vscode.window.showWarningMessage(
      'Удалить API-ключ из SecretStorage?',
      { modal: true },
      'Удалить'
    );
    if (choice === 'Удалить') {
      await current.config.clearApiKey();
      void vscode.window.showInformationMessage('AI-тютор: API-ключ удалён.');
    }
  });
  register('aiTutor.applyHotkeys', () => applyHotkeys(current));
  register('aiTutor.openLine', async (first?: unknown, second?: unknown) => {
    let uriText = '';
    let line = 1;
    if (first && typeof first === 'object') {
      const payload = first as Record<string, unknown>;
      uriText = String(payload.uri || '');
      line = Number(payload.line) || 1;
    } else {
      uriText = String(first || '');
      line = Number(second) || 1;
    }
    if (!uriText) return;
    try {
      const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(uriText));
      const editor = await vscode.window.showTextDocument(document, { preview: false, viewColumn: vscode.ViewColumn.One });
      const position = new vscode.Position(Math.max(0, line - 1), 0);
      editor.selection = new vscode.Selection(position, position);
      editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenter);
    } catch (error) {
      void vscode.window.showErrorMessage(`AI-тютор: не удалось открыть строку: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  register('aiTutor.showLog', () => output.show(true));

  registerSelection(context);
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
    if (event.affectsConfiguration('aiTutor')) current.refreshFromConfig();
  }));

  if (!vscode.workspace.workspaceFolders?.length) {
    void vscode.window.showWarningMessage('AI-тютор: откройте папку проекта — без неё sync-файл и практика недоступны.');
  }

  if (!current.config.hasApiKey && !context.globalState.get<boolean>('aiTutor.setupPrompted')) {
    void context.globalState.update('aiTutor.setupPrompted', true);
    void vscode.window.showInformationMessage(
      'AI-тютор: подключите модель — укажите Base URL и API-ключ.',
      'Настроить'
    ).then(action => {
      if (action === 'Настроить') void vscode.commands.executeCommand('aiTutor.setup');
    });
  }
}

export function deactivate(): void {
  app?.dispose();
  app = null;
}