import * as vscode from 'vscode';
import { parseReviewFindingCount } from '../core/validation';
import { buildReviewPrompt } from '../core/prompt';
import type { AppContext } from '../app-context';
import { ensureApiKey, relativeFileLabel } from './util';

export async function reviewFile(app: AppContext): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    void vscode.window.showInformationMessage('AI-тютор: откройте файл для ревью.');
    return;
  }
  if (!(await ensureApiKey(app))) return;
  const code = editor.document.getText();
  if (!code.trim()) {
    void vscode.window.showInformationMessage('AI-тютор: файл пуст.');
    return;
  }
  const prompt = buildReviewPrompt(code, editor.document.languageId, relativeFileLabel(editor.document.uri));
  const controller = app.beginRequest();
  const panel = app.reviewPanel;
  panel.open(`AI-тютор: ревью ${relativeFileLabel(editor.document.uri)}`, 'Читаю файл…', {
    status: prompt.truncated ? 'Файл сокращён до 6000 символов — проверяю начало.' : 'Провожу ревью…',
    busy: true,
    sourceUri: editor.document.uri,
    model: app.config.ai.model,
    onCancel: () => controller.abort(),
    onRetry: () => { void reviewFile(app); }
  });

  try {
    const content = String(await app.ai.callAI([
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user }
    ], {
      role: 'codeReview',
      onChunk: text => panel.update(text, 'Провожу ревью…', true),
      signal: controller.signal
    }));
    const findings = parseReviewFindingCount(content);
    app.recordReview(findings);
    app.recordActivity();
    const status = prompt.truncated
      ? `Готово. Файл был сокращён до 6000 символов. Замечаний: ${findings}.`
      : `Готово. Замечаний: ${findings}.`;
    panel.update(content, status, false);
  } catch (error) {
    if (controller.signal.aborted) {
      panel.setStatus('Ревью отменено.', false);
    } else {
      app.logger.error('review_error', error);
      panel.setError(error instanceof Error ? error.message : String(error), { retry: true });
    }
  } finally {
    app.finishRequest(controller);
  }
}