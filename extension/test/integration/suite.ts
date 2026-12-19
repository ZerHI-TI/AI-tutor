import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

const EXPECTED_COMMANDS = [
  'aiTutor.explainSelection',
  'aiTutor.reviewFile',
  'aiTutor.checkSolution',
  'aiTutor.startPractice',
  'aiTutor.repeatMistake',
  'aiTutor.focus.toggle',
  'aiTutor.openMistakes',
  'aiTutor.syncNow',
  'aiTutor.importBackup',
  'aiTutor.exportBackup',
  'aiTutor.applyHotkeys',
  'aiTutor.openLine',
  'aiTutor.showLog'
];

async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Условие не выполнилось за отведённое время');
}

function readJson(file: string): any {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export async function run(): Promise<void> {
  const extension = vscode.extensions.getExtension('ai-tutor.ai-tutor-vscode');
  assert.ok(extension, 'Расширение ai-tutor.ai-tutor-vscode не найдено');
  await extension.activate();

  const commands = await vscode.commands.getCommands(true);
  for (const id of EXPECTED_COMMANDS) {
    assert.ok(commands.includes(id), `Команда не зарегистрирована: ${id}`);
  }

  const folder = vscode.workspace.workspaceFolders?.[0];
  assert.ok(folder, 'Тестовый workspace не открыт');
  const syncFile = path.join(folder.uri.fsPath, '.ai-tutor', 'sync.json');

  await waitFor(() => fs.existsSync(syncFile), 8000);
  const initial = readJson(syncFile);
  assert.strictEqual(initial.version, 1);
  assert.ok(initial.keys && typeof initial.keys === 'object', 'В sync-файле нет keys');
  for (const key of ['topic_mastery', 'mistake_journal', 'usage_log', 'pomodoro_sessions', 'store_quests', 'ach_state']) {
    assert.ok(key in initial.keys, `В sync-файле нет ключа ${key}`);
  }
  const rawText = fs.readFileSync(syncFile, 'utf8');
  assert.ok(!/api_?key/i.test(rawText), 'API-ключ не должен попадать в sync-файл');

  // Внешнее изменение файла подхватывается syncNow
  initial.keys.activity = { value: { '2026-01-02': 3 }, ts: Date.now() + 1000 };
  fs.writeFileSync(syncFile, JSON.stringify(initial, null, 2));
  await vscode.commands.executeCommand('aiTutor.syncNow');
  await waitFor(() => {
    try {
      const current = readJson(syncFile);
      return current.keys.activity && current.keys.activity.value['2026-01-02'] === 3;
    } catch {
      return false;
    }
  }, 5000);

  // Битый JSON: не падаем, создаётся .broken-копия
  fs.writeFileSync(syncFile, '{ broken json');
  await vscode.commands.executeCommand('aiTutor.syncNow');
  const brokenFiles = fs.readdirSync(path.dirname(syncFile)).filter(name => name.includes('.broken-'));
  assert.ok(brokenFiles.length >= 1, 'Битый sync-файл должен сохраняться в .broken-копию');

  // Восстановление после битого файла: валидный документ снова сливается
  const recovery = {
    version: 1,
    keys: {
      activity: { value: { '2026-01-03': 5 }, ts: Date.now() + 2000 }
    }
  };
  fs.writeFileSync(syncFile, JSON.stringify(recovery, null, 2));
  await vscode.commands.executeCommand('aiTutor.syncNow');
  await waitFor(() => {
    try {
      const current = readJson(syncFile);
      const activity = current.keys.activity && current.keys.activity.value;
      return !!activity && activity['2026-01-03'] === 5 && activity['2026-01-02'] === 3;
    } catch {
      return false;
    }
  }, 5000);

  // Pomodoro: toggle запускает и ставит на паузу без ошибок
  await vscode.commands.executeCommand('aiTutor.focus.toggle');
  await vscode.commands.executeCommand('aiTutor.focus.toggle');
}
