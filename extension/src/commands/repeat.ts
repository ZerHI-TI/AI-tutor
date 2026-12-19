import * as vscode from 'vscode';
import { buildAdaptivePrompt, getDueMistakes } from '../core/mastery';
import { buildSrsPrompt } from '../core/prompt';
import { validateCodeTask } from '../core/validation';
import type { AppContext } from '../app-context';
import { createPracticeFile, ensureApiKey } from './util';

export async function repeatMistake(app: AppContext, mistakeId?: string): Promise<void> {
  const entries = app.sync.get('mistake_journal');
  const mistake = mistakeId
    ? entries.find(entry => entry.id === mistakeId)
    : getDueMistakes(entries, Date.now())[0];
  if (!mistake) {
    void vscode.window.showInformationMessage(
      mistakeId ? 'AI-тютор: ошибка не найдена.' : 'AI-тютор: доступных повторений нет. Все ошибки отработаны.'
    );
    return;
  }
  if (mistake.resolvedAt) {
    void vscode.window.showInformationMessage('AI-тютор: эта ошибка уже отработана.');
    return;
  }
  if (!(await ensureApiKey(app))) return;

  const adaptive = app.config.adaptiveEnabled
    ? buildAdaptivePrompt(mistake.topic, app.sync.get('topic_mastery'), entries, mistake.discId)
    : '';
  const prompt = buildSrsPrompt(mistake, adaptive);
  let data: unknown;
  try {
    data = await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: `AI-тютор: готовлю повторение по теме «${mistake.topic}»`,
      cancellable: false
    }, () => app.ai.genJSON(prompt.system, prompt.user, 'codeTask'));
  } catch (error) {
    app.logger.error('srs_generate_error', error);
    void vscode.window.showErrorMessage(`AI-тютор: не удалось создать повторение: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const task = validateCodeTask(data, {
    title: `Повторение: ${mistake.topic}`,
    difficulty: mistake.difficulty || 6
  });
  if (!task) {
    void vscode.window.showErrorMessage('AI-тютор: модель вернула повторение без условия. Попробуйте ещё раз.');
    return;
  }
  const editor = await createPracticeFile(app, task, {
    kind: 'srs',
    topic: mistake.topic,
    discId: mistake.discId,
    mistakeId: mistake.id
  });
  if (!editor) return;
  void vscode.window.showInformationMessage('AI-тютор: повторение открыто. Решите задачу и запустите проверку решения.');
}