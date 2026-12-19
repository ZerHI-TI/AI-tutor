import * as vscode from 'vscode';
import { buildAdaptivePrompt, getAdaptiveDifficulty, getTopicMastery } from '../core/mastery';
import { buildTaskPrompt } from '../core/prompt';
import { validateCodeTask } from '../core/validation';
import type { AppContext } from '../app-context';
import { createPracticeFile, ensureApiKey } from './util';

interface TopicPick extends vscode.QuickPickItem {
  topic: string;
  discId: string | null;
  custom?: boolean;
}

export async function startPractice(app: AppContext): Promise<void> {
  if (!(await ensureApiKey(app))) return;
  const masteryState = app.sync.get('topic_mastery');
  const discNames = new Map(app.sync.get('disciplines').map(disc => [disc.id, disc.name]));
  const topics = Object.values(masteryState).sort((a, b) => a.score - b.score || b.updatedAt - a.updatedAt);
  const picks: TopicPick[] = topics.map(entry => ({
    label: entry.topic,
    description: `${entry.score}/100${entry.discId ? ` · ${discNames.get(entry.discId) || entry.discId}` : ''}`,
    detail: entry.totalChecks ? `Проверок: ${entry.totalChecks} · точность ${entry.accuracy}%` : 'Ещё нет истории',
    topic: entry.topic,
    discId: entry.discId
  }));
  picks.push({ label: '$(edit) Своя тема', description: 'Ввести тему вручную', topic: '', discId: null, custom: true });

  const selected = await vscode.window.showQuickPick(picks, {
    title: 'AI-тютор: практика',
    placeHolder: topics.length ? 'Выберите тему (слабые — сверху)' : 'Введите свою тему',
    matchOnDescription: true
  });
  if (!selected) return;

  let topic = selected.topic;
  let discId = selected.discId;
  if (selected.custom || !topic) {
    const input = await vscode.window.showInputBox({
      title: 'AI-тютор: тема практики',
      prompt: 'Например: рекурсия, SQL JOIN, обработка ошибок',
      ignoreFocusOut: true,
      validateInput: value => value.trim() ? undefined : 'Введите тему'
    });
    if (!input) return;
    topic = input.trim();
    discId = null;
  }

  const difficulty = app.config.adaptiveEnabled ? getAdaptiveDifficulty(masteryState, topic, discId) : 'normal';
  const adaptive = app.config.adaptiveEnabled
    ? buildAdaptivePrompt(topic, masteryState, app.sync.get('mistake_journal'), discId)
    : '';
  const prompt = buildTaskPrompt(topic, difficulty, adaptive);

  let data: unknown;
  try {
    data = await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: `AI-тютор: генерирую задачу по теме «${topic}»`,
      cancellable: false
    }, () => app.ai.genJSON(prompt.system, prompt.user, 'codeTask'));
  } catch (error) {
    app.logger.error('practice_generate_error', error);
    void vscode.window.showErrorMessage(`AI-тютор: не удалось создать задачу: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const task = validateCodeTask(data, { title: `Практика: ${topic}`, difficulty: difficulty === 'easy' ? 3 : difficulty === 'hard' ? 11 : 6 });
  if (!task) {
    void vscode.window.showErrorMessage('AI-тютор: модель вернула задачу без условия. Попробуйте ещё раз.');
    return;
  }
  const editor = await createPracticeFile(app, task, { kind: 'practice', topic, discId });
  if (!editor) return;
  void vscode.window.showInformationMessage(
    `AI-тютор: задача создана. Решите её и запустите «AI-тютор: проверить решение» (Ctrl+Alt+C).`
  );
}