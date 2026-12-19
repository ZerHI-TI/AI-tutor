import * as vscode from 'vscode';
import type { AppContext } from '../app-context';

const COMMAND_BY_ACTION: Record<string, string> = {
  explainSelection: 'aiTutor.explainSelection',
  reviewFile: 'aiTutor.reviewFile',
  checkSolution: 'aiTutor.checkSolution',
  startPractice: 'aiTutor.startPractice',
  repeatMistake: 'aiTutor.repeatMistake',
  'focus.toggle': 'aiTutor.focus.toggle',
  openMistakes: 'aiTutor.openMistakes',
  syncNow: 'aiTutor.syncNow'
};

const DEFAULTS: Record<string, string> = {
  'aiTutor.explainSelection': 'ctrl+alt+e',
  'aiTutor.reviewFile': 'ctrl+alt+r',
  'aiTutor.checkSolution': 'ctrl+alt+c',
  'aiTutor.startPractice': 'ctrl+alt+t',
  'aiTutor.repeatMistake': 'ctrl+alt+m',
  'aiTutor.focus.toggle': 'ctrl+alt+shift+p'
};

function normalizeCombo(value: string): string {
  return String(value || '')
    .toLowerCase()
    .split('+')
    .map(part => part.trim())
    .filter(Boolean)
    .join('+');
}

function validateCombo(combo: string): string | null {
  const normalized = normalizeCombo(combo);
  if (!normalized) return 'пустая комбинация';
  const parts = normalized.split('+');
  if (parts.length < 2) return 'нужен минимум один модификатор и клавиша';
  const primaryModifiers = new Set(['ctrl', 'control', 'alt', 'meta', 'cmd', 'win']);
  const modifiers = new Set([...primaryModifiers, 'shift']);
  if (modifiers.has(parts[parts.length - 1])) return 'не указана клавиша';
  const held = parts.slice(0, -1);
  if (held.some(part => !modifiers.has(part))) return 'неизвестный модификатор';
  if (!held.some(part => primaryModifiers.has(part))) return 'нужен минимум один модификатор Ctrl или Alt';
  return null;
}

export async function applyHotkeys(app: AppContext): Promise<void> {
  const configured = app.config.hotkeys;
  const entries: Array<{ key: string; command: string }> = [];
  const errors: string[] = [];
  const used = new Map<string, string>();

  for (const [action, rawCombo] of Object.entries(configured)) {
    const command = COMMAND_BY_ACTION[action] || (action.startsWith('aiTutor.') ? action : '');
    if (!command) {
      errors.push(`${action}: неизвестное действие`);
      continue;
    }
    const error = validateCombo(rawCombo);
    if (error) {
      errors.push(`${action}: ${error}`);
      continue;
    }
    const combo = normalizeCombo(rawCombo);
    const conflict = used.get(combo);
    if (conflict) {
      errors.push(`${action}: комбинация ${combo} уже занята (${conflict})`);
      continue;
    }
    used.set(combo, action);
    entries.push({ key: combo, command });
  }

  for (const [command, combo] of Object.entries(DEFAULTS)) {
    if (entries.some(entry => entry.command === command)) continue;
    if (used.has(combo)) {
      errors.push(`${command}: стандартная комбинация ${combo} конфликтует с настройкой`);
      continue;
    }
    entries.push({ key: combo, command });
    used.set(combo, command);
  }

  if (errors.length) {
    const choice = await vscode.window.showWarningMessage(
      `AI-тютор: проверьте комбинации:\n${errors.join('\n')}`,
      { modal: true },
      'Открыть настройки'
    );
    if (choice === 'Открыть настройки') void vscode.commands.executeCommand('workbench.action.openSettings', 'aiTutor.hotkeys');
    return;
  }

  const snippet = JSON.stringify(entries, null, 2);
  await vscode.env.clipboard.writeText(snippet);
  try {
    await vscode.commands.executeCommand('workbench.action.openGlobalKeybindingsFile');
  } catch {
    // older VS Code builds may not expose the file command
  }
  void vscode.window.showInformationMessage(
    `AI-тютор: фрагмент keybindings.json (${entries.length}) скопирован в буфер. Вставьте его в открывшийся файл и сохраните.`,
    'Открыть настройки'
  ).then(action => {
    if (action === 'Открыть настройки') void vscode.commands.executeCommand('workbench.action.openSettings', 'aiTutor.hotkeys');
  });
}