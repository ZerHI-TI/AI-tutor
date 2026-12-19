import * as vscode from 'vscode';
import { buildExplainPrompt } from '../core/prompt';
import type { AppContext } from '../app-context';
import { ensureApiKey, relativeFileLabel } from './util';

export async function explainSelection(app: AppContext): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    void vscode.window.showInformationMessage('AI-тютор: откройте файл и выделите фрагмент.');
    return;
  }
  const selection = editor.selection;
  const code = editor.document.getText(selection);
  if (!code.trim()) {
    void vscode.window.showInformationMessage('AI-тютор: сначала выделите код для объяснения.');
    return;
  }
  if (!(await ensureApiKey(app))) return;

  const prompt = buildExplainPrompt(
    code,
    editor.document.languageId,
    relativeFileLabel(editor.document.uri)
  );
  const controller = app.beginRequest();
  const panel = app.reviewPanel;
  panel.open('AI-тютор: объяснение', 'Думаю…', {
    status: prompt.truncated ? 'Материал сокращён до 6000 символов.' : 'Генерирую объяснение…',
    busy: true,
    sourceUri: editor.document.uri,
    model: app.config.ai.model,
    onCancel: () => controller.abort(),
    onRetry: () => { void explainSelection(app); }
  });

  try {
    const content = await app.ai.callAI([
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user }
    ], {
      role: 'codeExplain',
      onChunk: text => panel.update(text, 'Генерирую объяснение…', true),
      signal: controller.signal
    });
    panel.update(String(content), prompt.truncated ? 'Готово. Материал был сокращён до 6000 символов.' : 'Готово.', false);
    app.recordActivity();
  } catch (error) {
    if (controller.signal.aborted) {
      panel.setStatus('Объяснение отменено.', false);
    } else {
      app.logger.error('explain_error', error);
      panel.setError(error instanceof Error ? error.message : String(error), { retry: true });
    }
  } finally {
    app.finishRequest(controller);
  }
}