import * as vscode from 'vscode';
import { recordMistake, reviewMistake, updateTopicMastery } from '../core/mastery';
import { buildCheckPrompt } from '../core/prompt';
import { validateSolution } from '../core/validation';
import { detectTestCommand, runTests } from '../integration/tests';
import type { AppContext } from '../app-context';
import { ensureApiKey, formatIssues, workspaceFolder } from './util';

export async function checkSolution(app: AppContext): Promise<void> {
  const state = app.getPracticeState();
  if (!state) {
    const action = await vscode.window.showInformationMessage(
      'AI-тютор: сначала запустите практику или повторение ошибки.',
      'Начать практику'
    );
    if (action === 'Начать практику') void vscode.commands.executeCommand('aiTutor.startPractice');
    return;
  }
  if (!(await ensureApiKey(app))) return;

  let document: vscode.TextDocument | null = null;
  try {
    document = await vscode.workspace.openTextDocument(vscode.Uri.parse(state.fileUri));
    await vscode.window.showTextDocument(document, { preview: false, viewColumn: vscode.ViewColumn.One });
  } catch {
    document = vscode.window.activeTextEditor?.document || null;
  }
  if (!document) {
    void vscode.window.showErrorMessage('AI-тютор: не удалось открыть файл решения.');
    return;
  }
  const code = document.getText();
  if (!code.trim()) {
    void vscode.window.showWarningMessage('AI-тютор: файл решения пуст.');
    return;
  }

  const folder = workspaceFolder();
  let testOutput = '';
  let testsFailed = false;
  if (folder) {
    const testCommand = await detectTestCommand(folder.uri, document.uri);
    if (testCommand) {
      const choice = await vscode.window.showInformationMessage(
        `AI-тютор: найден тестовый запуск (${testCommand.label}). Запустить тесты перед проверкой?`,
        { modal: true },
        'Запустить тесты',
        'Только ИИ'
      );
      if (choice === 'Запустить тесты') {
        const result = await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: 'AI-тютор: запускаю тесты',
          cancellable: false
        }, () => runTests(folder.uri, testCommand));
        testsFailed = result.code !== 0 || result.timedOut;
        testOutput = [
          `$ ${result.command}`,
          result.timedOut ? 'Тесты остановлены по таймауту.' : `Код завершения: ${result.code}`,
          result.output || '(пустой вывод)'
        ].join('\n');
      }
    }
  }

  const prompt = buildCheckPrompt(state.task, code, testOutput);
  let data: unknown;
  try {
    data = await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: 'AI-тютор: проверяю решение',
      cancellable: false
    }, () => app.ai.genJSON(prompt.system, prompt.user, 'codeReview'));
  } catch (error) {
    app.logger.error('check_solution_error', error);
    void vscode.window.showErrorMessage(`AI-тютор: не удалось проверить решение: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const review = validateSolution(data);
  if (!review) {
    void vscode.window.showErrorMessage('AI-тютор: модель вернула некорректную оценку решения.');
    return;
  }
  if (testsFailed) {
    review.accepted = false;
    review.score = 0;
    review.summary = `${review.summary}\n\nТесты не прошли — решение не принято.`;
  }

  const markdown = [
    `## ${review.accepted ? 'Решение принято' : 'Решение не принято'} · ${Math.round(review.score * 100)}%`,
    review.summary,
    formatIssues(review.issues)
  ].filter(Boolean).join('\n\n');
  const panel = app.reviewPanel;
  panel.open('AI-тютор: проверка решения', markdown, {
    status: prompt.truncated ? 'Код сокращён до 6000 символов при проверке.' : testsFailed ? 'Тесты не прошли.' : 'Готово.',
    busy: false,
    sourceUri: document.uri,
    model: app.config.ai.model
  });

  const mastery = updateTopicMastery(app.sync.get('topic_mastery'), {
    topic: state.topic,
    discId: state.discId,
    score: review.accepted ? Math.max(0.8, review.score) : Math.min(0.7, review.score),
    attempts: state.attempts + 1,
    timeSec: Math.max(0, Math.round((Date.now() - state.startedAt) / 1000)),
    difficulty: state.task.difficulty,
    sourceId: state.fileUri
  }, Date.now());
  if (mastery.entry) app.sync.set('topic_mastery', mastery.state);

  if (state.kind === 'srs' && state.mistakeId) {
    const result = reviewMistake(
      app.sync.get('mistake_journal'),
      state.mistakeId,
      review.accepted,
      { userAnswer: code.slice(0, 4000), feedback: review.summary },
      Date.now()
    );
    if (result.entry) {
      app.sync.set('mistake_journal', result.entries);
      if (review.accepted && result.entry.resolvedAt) {
        void vscode.window.showInformationMessage('AI-тютор: ошибка отработана и снята с повторения.');
      }
    }
  } else if (!review.accepted) {
    const result = recordMistake(app.sync.get('mistake_journal'), {
      topic: state.topic,
      discId: state.discId,
      kind: 'task',
      question: state.task.question,
      userAnswer: code.slice(0, 4000),
      feedback: review.summary,
      difficulty: state.task.difficulty
    }, Date.now());
    if (result.entry) app.sync.set('mistake_journal', result.entries);
  }

  app.recordSolution(review.accepted);
  app.recordActivity();
  if (review.accepted) {
    app.quest('practice_answer', 1, { discId: state.discId });
    if (state.kind === 'srs') app.quest('srs_review', 1, { discId: state.discId });
    await app.clearPracticeState();
    void vscode.window.showInformationMessage('AI-тютор: решение принято.');
  } else {
    await app.setPracticeState({ ...state, attempts: state.attempts + 1 });
    void vscode.window.showWarningMessage('AI-тютор: решение не принято. Исправьте код и проверьте снова.');
  }
  await app.sync.flush();
}