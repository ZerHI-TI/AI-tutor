import * as vscode from 'vscode';
import { dayKey } from '../core/calendar';
import { normalizeSyncDocument } from '../core/storage';
import { ConfigService } from './config';
import { SyncService } from './sync';

function backupName(): string {
  return `ai-tutor-backup-${dayKey(Date.now())}.json`;
}

export async function exportBackup(sync: SyncService, config: ConfigService): Promise<void> {
  const state = sync.getAll();
  if (!state.disciplines.length) {
    const proceed = await vscode.window.showWarningMessage(
      'AI-тютор: в sync нет дисциплин. Такой бэкап может стереть планы при импорте в Electron. Сначала синхронизируйте дисциплины из приложения.',
      { modal: true },
      'Всё равно экспортировать'
    );
    if (proceed !== 'Всё равно экспортировать') return;
  }
  const data = {
    version: 1,
    exportedAt: new Date().toISOString(),
    disciplines: state.disciplines,
    activity: state.activity,
    achievements: state.ach_state,
    topicMastery: state.topic_mastery,
    mistakeJournal: state.mistake_journal,
    pomodoroSessions: state.pomodoro_sessions,
    pomodoro_streak: state.pomodoro_streak,
    quests: state.store_quests,
    usageLog: state.usage_log,
    usageBudget: state.usage_budget,
    usagePrices: state.usage_prices,
    calendarSettings: state.calendar_settings,
    hotkeys: state.hotkeys,
    api: {
      baseUrl: config.ai.baseUrl,
      model: config.ai.model,
      roles: config.ai.roles
    }
  };
  const folder = sync.workspaceUri;
  const defaultUri = folder
    ? vscode.Uri.joinPath(folder, '.ai-tutor', backupName())
    : vscode.Uri.file(backupName());
  const target = await vscode.window.showSaveDialog({
    title: 'AI-тютор: экспорт бэкапа для Electron',
    defaultUri,
    filters: { JSON: ['json'] }
  });
  if (!target) return;
  try {
    await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(JSON.stringify(data, null, 2)));
    void vscode.window.showInformationMessage(`AI-тютор: бэкап сохранён в ${vscode.workspace.asRelativePath(target, false)}.`);
  } catch (error) {
    void vscode.window.showErrorMessage(`AI-тютор: не удалось сохранить бэкап: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function has(obj: unknown, key: string): boolean {
  return !!obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);
}

export async function importBackup(sync: SyncService): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    title: 'AI-тютор: импорт бэкапа Electron',
    canSelectMany: false,
    filters: { JSON: ['json'] },
    openLabel: 'Импортировать'
  });
  if (!picked || !picked[0]) return;
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(await vscode.workspace.fs.readFile(picked[0])));
  } catch (error) {
    void vscode.window.showErrorMessage(`AI-тютор: файл не читается как JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  if (!data || typeof data !== 'object') {
    void vscode.window.showErrorMessage('AI-тютор: файл не похож на бэкап.');
    return;
  }
  const source = data as Record<string, unknown>;
  const keys: Record<string, unknown> = {};
  const map: Array<[string, string]> = [
    ['topicMastery', 'topic_mastery'],
    ['mistakeJournal', 'mistake_journal'],
    ['achievements', 'ach_state'],
    ['usageLog', 'usage_log'],
    ['usageBudget', 'usage_budget'],
    ['usagePrices', 'usage_prices'],
    ['pomodoroSessions', 'pomodoro_sessions'],
    ['pomodoro_streak', 'pomodoro_streak'],
    ['quests', 'store_quests'],
    ['activity', 'activity'],
    ['calendarSettings', 'calendar_settings'],
    ['hotkeys', 'hotkeys']
  ];
  for (const [from, to] of map) {
    if (has(source, from)) keys[to] = source[from];
  }
  if (!Object.keys(keys).length) {
    void vscode.window.showWarningMessage('AI-тютор: в бэкапе нет поддерживаемых данных.');
    return;
  }
  const ts = Number(Date.parse(String(source.exportedAt || ''))) || Date.now();
  const document = normalizeSyncDocument({
    version: 1,
    keys: Object.fromEntries(Object.entries(keys).map(([key, value]) => [key, { value, ts }]))
  });
  const proceed = await vscode.window.showWarningMessage(
    'Импортировать данные из бэкапа и слить их с текущим sync? Дисциплины плагин не изменяет.',
    { modal: true },
    'Импортировать'
  );
  if (proceed !== 'Импортировать') return;
  const changed = await sync.mergeIncoming(document);
  await sync.flush();
  void vscode.window.showInformationMessage(
    changed ? 'AI-тютор: бэкап импортирован и слит с текущими данными.' : 'AI-тютор: бэкап не добавил новых данных.'
  );
}