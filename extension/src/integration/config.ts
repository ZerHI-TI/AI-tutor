import * as vscode from 'vscode';
import { normalizeBaseUrl } from '../core/net';
import { AIConfig, Hotkeys, PomodoroSettings, RoleConfig } from '../core/types';

const API_KEY_SECRET = 'aiTutor.apiKey';

export class ConfigService {
  private apiKey = '';
  private cached: AIConfig = {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
    roles: {}
  };

  constructor(private readonly context: vscode.ExtensionContext) {}

  async initialize(): Promise<void> {
    this.apiKey = (await this.context.secrets.get(API_KEY_SECRET)) || '';
    this.refresh();
  }

  refresh(): void {
    const config = vscode.workspace.getConfiguration('aiTutor');
    const baseUrl = String(config.get<string>('apiBase', '') || '').trim().replace(/\/+$/, '') || 'https://api.openai.com/v1';
    const model = String(config.get<string>('model', '') || '').trim() || 'gpt-4o-mini';
    const roles: Partial<Record<string, RoleConfig>> = {};
    for (const role of ['codeReview', 'codeExplain', 'codeTask', 'codeTest']) {
      const value = config.get<Record<string, unknown>>(`roles.${role}`, {});
      const roleModel = typeof value?.model === 'string' ? value.model.trim() : '';
      const maxTokens = Number(value?.maxTokens);
      if (roleModel || Number.isFinite(maxTokens) && maxTokens > 0) {
        roles[role] = {
          model: roleModel,
          maxTokens: Number.isFinite(maxTokens) && maxTokens > 0 ? maxTokens : 2048
        };
      }
    }
    this.cached = { baseUrl, apiKey: this.apiKey, model, roles };
  }

  get ai(): AIConfig {
    return { ...this.cached, apiKey: this.apiKey, roles: { ...this.cached.roles } };
  }

  get apiKeyValue(): string {
    return this.apiKey;
  }

  get hasApiKey(): boolean {
    return !!this.apiKey;
  }

  async setAi(values: { baseUrl: string; model: string }): Promise<void> {
    const base = normalizeBaseUrl(values.baseUrl);
    if (!base.ok) throw new Error(base.error || 'Некорректный Base URL.');
    const model = String(values.model || '').trim();
    const config = vscode.workspace.getConfiguration('aiTutor');
    await config.update('apiBase', base.url, vscode.ConfigurationTarget.Global);
    await config.update('model', model, vscode.ConfigurationTarget.Global);
    this.refresh();
  }

  async setApiKey(value: string): Promise<void> {
    this.apiKey = value.trim();
    await this.context.secrets.store(API_KEY_SECRET, this.apiKey);
    this.refresh();
  }

  async clearApiKey(): Promise<void> {
    this.apiKey = '';
    await this.context.secrets.delete(API_KEY_SECRET);
    this.refresh();
  }

  get pomodoro(): PomodoroSettings {
    const config = vscode.workspace.getConfiguration('aiTutor');
    return {
      focusMin: config.get<number>('pomodoro.focusMin', 25),
      shortMin: config.get<number>('pomodoro.shortBreakMin', 5),
      longMin: config.get<number>('pomodoro.longBreakMin', 15),
      longEvery: config.get<number>('pomodoro.longEvery', 4),
      autoStartBreak: config.get<boolean>('pomodoro.autoStartBreak', false),
      autoStartFocus: config.get<boolean>('pomodoro.autoStartFocus', false),
      freezesPerMonth: config.get<number>('pomodoro.freezesPerMonth', 2),
      dailyGoalMin: config.get<number>('pomodoro.dailyGoalMin', 90)
    };
  }

  get adaptiveEnabled(): boolean {
    return vscode.workspace.getConfiguration('aiTutor').get<boolean>('adaptive.enabled', true);
  }

  get budgetSettings(): { dailyUsd: number; monthlyUsd: number; action: 'warn' | 'block' } {
    const config = vscode.workspace.getConfiguration('aiTutor');
    return {
      dailyUsd: Math.max(0, Number(config.get<number>('budget.dailyUsd', 0)) || 0),
      monthlyUsd: Math.max(0, Number(config.get<number>('budget.monthlyUsd', 0)) || 0),
      action: config.get<string>('budget.action', 'warn') === 'block' ? 'block' : 'warn'
    };
  }

  get hotkeys(): Hotkeys {
    const value = vscode.workspace.getConfiguration('aiTutor').get<Record<string, string>>('hotkeys', {});
    const result: Hotkeys = {};
    for (const [key, combo] of Object.entries(value || {})) {
      if (key && typeof combo === 'string') result[key] = combo;
    }
    return result;
  }

  get syncFile(): string {
    return vscode.workspace.getConfiguration('aiTutor').get<string>('sync.file', '.ai-tutor/sync.json');
  }
}

export async function promptApiKey(config: ConfigService): Promise<boolean> {
  const value = await vscode.window.showInputBox({
    title: 'AI-тютор: API-ключ',
    prompt: 'Ключ хранится только в SecretStorage VS Code и не попадает в sync-файл или логи.',
    password: true,
    ignoreFocusOut: true,
    placeHolder: 'sk-...'
  });
  if (value == null) return false;
  await config.setApiKey(value);
  void vscode.window.showInformationMessage('AI-тютор: API-ключ сохранён.');
  return true;
}