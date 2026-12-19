import * as vscode from 'vscode';
import { activityDay, calcActivityStreak, dayKey } from './core/calendar';
import { AIClient } from './core/api';
import {
  UnlockResult,
  bumpCounter,
  focusAchievements,
  recordReviewAchievements,
  recordSolutionAchievements,
  setCounter,
  unlockAchievement
} from './core/achievements';
import { getDueMistakes } from './core/mastery';
import {
  BudgetInfo,
  PomodoroSession,
  PomodoroSettings,
  PomodoroState,
  PracticeState,
  SyncState,
  UsageBudget
} from './core/types';
import {
  getStreakState,
  mergePomodoroSettings,
  pomodoroDateKey,
  pomodoroRestore,
  pomodoroReset,
  pomodoroSessionDateKey,
  pomodoroTick,
  pomodoroToggle,
  pomodoroPruneSessions,
  recomputeStreak
} from './core/pomodoro';
import { questEvent } from './core/quests';
import { recordUsage as recordUsageEntry, UsageInput } from './core/usage';
import { RingLogger } from './core/logging';
import { ConnectionTestResult, PROVIDER_PRESETS, testConnection as runConnectionTest } from './core/net';
import { ConfigService } from './integration/config';
import { SyncService } from './integration/sync';
import { ReviewPanel } from './ui/review';
import { HomeViewProvider } from './ui/home';
import { buildHomeState, HomeState } from './ui/home-state';
import { StatusBar } from './ui/statusBar';

const POMODORO_STATE_KEY = 'aiTutor.pomodoroState';
const PRACTICE_KEY = 'aiTutor.practice';

export class AppContext {
  readonly config: ConfigService;
  readonly sync: SyncService;
  readonly logger: RingLogger;
  readonly ai: AIClient;
  readonly statusBar: StatusBar;
  readonly reviewPanel: ReviewPanel;
  readonly homeView: HomeViewProvider;
  readonly output: vscode.OutputChannel;

  private pomodoroState: PomodoroState;
  private timer: NodeJS.Timeout | null = null;
  private dueTimer: NodeJS.Timeout | null = null;
  private syncSubscription: vscode.Disposable | null = null;
  private activeAbort: AbortController | null = null;

  constructor(readonly context: vscode.ExtensionContext, output: vscode.OutputChannel) {
    this.output = output;
    this.logger = new RingLogger(output);
    this.config = new ConfigService(context);
    this.sync = new SyncService(context, this.logger);
    this.statusBar = new StatusBar();
    this.reviewPanel = new ReviewPanel(context.extensionUri);
    this.homeView = new HomeViewProvider(context.extensionUri, this);
    this.pomodoroState = pomodoroRestore(null, this.config.pomodoro, Date.now()).state;
    this.ai = new AIClient({
      getConfig: () => this.config.ai,
      getUsageLog: () => this.sync.get('usage_log'),
      getUsageBudget: () => this.currentBudget(),
      getUsagePrices: () => this.sync.get('usage_prices'),
      onUsage: entry => this.addUsage(entry),
      onBudgetWarn: info => {
        void vscode.window.showWarningMessage(
          `AI-тютор: ${info.period === 'month' ? 'месячный' : 'дневной'} лимит расхода превышен.`,
          'Открыть настройки'
        ).then(action => {
          if (action === 'Открыть настройки') void vscode.commands.executeCommand('workbench.action.openSettings', 'aiTutor.budget');
        });
      },
      onBudgetBlock: (info, role) => this.askBudgetBypass(info, role),
      logger: this.logger
    });
  }

  async initialize(): Promise<void> {
    await this.config.initialize();
    await this.sync.initialize();
    this.applyBudgetSettings();
    this.restorePomodoro();
    this.syncSubscription = this.sync.onDidChange(() => {
      this.refreshStatusBar();
      this.homeView.refresh();
    });
    this.startTimer();
    if (!this.dueTimer) {
      this.dueTimer = setInterval(() => this.refreshStatusBar(), 30000);
    }
    this.refreshStatusBar();
    this.homeView.refresh();
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.dueTimer) clearInterval(this.dueTimer);
    this.dueTimer = null;
    this.syncSubscription?.dispose();
    this.homeView.dispose();
    this.reviewPanel.dispose();
    this.statusBar.dispose();
    void this.sync.dispose();
  }

  beginRequest(): AbortController {
    this.activeAbort?.abort();
    const controller = new AbortController();
    this.activeAbort = controller;
    return controller;
  }

  finishRequest(controller: AbortController): void {
    if (this.activeAbort === controller) this.activeAbort = null;
  }

  cancelActiveRequest(): void {
    this.activeAbort?.abort();
    this.activeAbort = null;
  }

  refreshFromConfig(): void {
    this.config.refresh();
    this.applyBudgetSettings();
    this.refreshStatusBar();
    this.homeView.refresh();
    void this.sync.configure();
  }

  getHomeState(): HomeState {
    return buildHomeState({
      now: Date.now(),
      ai: {
        baseUrl: this.config.ai.baseUrl,
        model: this.config.ai.model,
        hasApiKey: this.config.hasApiKey
      },
      sync: {
        label: this.sync.getPathLabel(),
        enabled: vscode.workspace.getConfiguration('aiTutor').get<boolean>('sync.enabled', true)
      },
      pomodoro: this.getPomodoroState(),
      pomodoroSettings: this.getPomodoroSettings(),
      sessions: this.sync.get('pomodoro_sessions'),
      streak: this.sync.get('pomodoro_streak'),
      mistakes: this.sync.get('mistake_journal'),
      activity: this.sync.get('activity'),
      usageLog: this.sync.get('usage_log'),
      unlockedAchievements: Object.keys(this.sync.get('ach_state').unlocked || {}).length,
      presets: PROVIDER_PRESETS
    });
  }

  async saveAiSettings(values: { baseUrl: string; model: string; apiKey: string }): Promise<void> {
    await this.config.setAi({ baseUrl: values.baseUrl, model: values.model });
    if (values.apiKey.trim()) await this.config.setApiKey(values.apiKey);
    this.refreshFromConfig();
  }

  async testConnection(values: { baseUrl: string; model: string; apiKey: string }): Promise<ConnectionTestResult> {
    return runConnectionTest({
      baseUrl: String(values.baseUrl || '').trim() || this.config.ai.baseUrl,
      model: String(values.model || '').trim() || this.config.ai.model,
      apiKey: String(values.apiKey || '').trim() || this.config.apiKeyValue
    });
  }

  async clearApiKeyFromSettings(): Promise<void> {
    const choice = await vscode.window.showWarningMessage(
      'Удалить API-ключ из SecretStorage?',
      { modal: true },
      'Удалить'
    );
    if (choice !== 'Удалить') return;
    await this.config.clearApiKey();
    this.refreshFromConfig();
  }

  repeatMistake(id: string): void {
    void vscode.commands.executeCommand('aiTutor.repeatMistake', id);
  }

  startPractice(): void {
    void vscode.commands.executeCommand('aiTutor.startPractice');
  }

  async syncNow(): Promise<void> {
    await vscode.commands.executeCommand('aiTutor.syncNow');
  }

  resetPomodoro(): void {
    this.pomodoroState = pomodoroReset(this.pomodoroState, this.getPomodoroSettings());
    this.savePomodoroState();
    this.homeView.refresh();
  }

  showSetup(): void {
    void this.homeView.showSettings();
  }

  private applyBudgetSettings(): void {
    const settings = this.config.budgetSettings;
    if (!(settings.dailyUsd > 0 || settings.monthlyUsd > 0)) return;
    const current = this.sync.get('usage_budget');
    const next: UsageBudget = {
      ...current,
      action: settings.action
    };
    if (settings.dailyUsd > 0) next.dayUsd = settings.dailyUsd;
    if (settings.monthlyUsd > 0) next.monthUsd = settings.monthlyUsd;
    if (JSON.stringify(next) !== JSON.stringify(current)) this.sync.set('usage_budget', next);
  }

  currentBudget(): UsageBudget {
    const budget = { ...this.sync.get('usage_budget') };
    const settings = this.config.budgetSettings;
    if (settings.dailyUsd > 0) budget.dayUsd = settings.dailyUsd;
    if (settings.monthlyUsd > 0) budget.monthUsd = settings.monthlyUsd;
    if (settings.dailyUsd > 0 || settings.monthlyUsd > 0) budget.action = settings.action;
    return budget;
  }

  private addUsage(entry: UsageInput): void {
    const result = recordUsageEntry(
      this.sync.get('usage_log'),
      entry,
      this.sync.get('usage_prices'),
      Date.now()
    );
    if (result.entry) this.sync.set('usage_log', result.log);
  }

  private async askBudgetBypass(info: BudgetInfo, role: string): Promise<boolean> {
    const choice = await vscode.window.showWarningMessage(
      `AI-тютор: лимит расхода исчерпан (${info.period === 'month' ? 'месяц' : 'день'}).`,
      { modal: true },
      'Продолжить разово',
      'Открыть настройки'
    );
    if (choice === 'Продолжить разово') return true;
    if (choice === 'Открыть настройки') void vscode.commands.executeCommand('workbench.action.openSettings', 'aiTutor.budget');
    this.logger.warn('budget_exceeded', `${info.period} ${info.metric}: ${info.used}/${info.limit} (${role})`);
    return false;
  }

  quest(type: string, amount = 1, meta: { discId?: string | null; match?: number | null } = {}): void {
    const result = questEvent(
      this.sync.get('store_quests'),
      this.sync.get('ach_state'),
      type,
      amount,
      meta
    );
    this.sync.set('store_quests', result.quests);
    this.sync.set('ach_state', result.ach);
    for (const item of result.completed) {
      void vscode.window.showInformationMessage(`AI-тютор: квест выполнен — ${item.title}${item.xp ? ` (+${item.xp} XP)` : ''}`);
    }
  }

  toastUnlocked(results: UnlockResult[]): void {
    for (const result of results) {
      if (!result.unlocked || !result.def) continue;
      void vscode.window.showInformationMessage(`Ачивка получена: ${result.def.name}`, result.def.desc);
    }
  }

  unlock(id: string): void {
    const result = unlockAchievement(this.sync.get('ach_state'), id, Date.now());
    if (result.unlocked) {
      this.sync.set('ach_state', result.state);
      this.toastUnlocked([result]);
    }
  }

  recordReview(findingCount: number): void {
    const result = recordReviewAchievements(this.sync.get('ach_state'), findingCount, Date.now());
    this.sync.set('ach_state', result.state);
    this.toastUnlocked(result.unlocked);
  }

  recordSolution(accepted: boolean): void {
    const result = recordSolutionAchievements(this.sync.get('ach_state'), accepted, Date.now());
    this.sync.set('ach_state', result.state);
    this.toastUnlocked(result.unlocked);
  }

  /* Учебное действие в VS Code питает ту же активность и серию, что и Electron. */
  recordActivity(now: number = Date.now()): void {
    const day = dayKey(now);
    if (!day) return;
    const activity = { ...this.sync.get('activity') };
    const current = activityDay(activity[day]);
    activity[day] = current.focusSec
      ? { count: current.count + 1, focusSec: current.focusSec }
      : current.count + 1;
    this.sync.set('activity', activity);

    const streak = calcActivityStreak(activity, now);
    let ach = this.sync.get('ach_state');
    let changed = false;
    if (ach.lastActive !== day) {
      ach = { ...ach, lastActive: day };
      changed = true;
    }
    const unlocked: UnlockResult[] = [];
    const unlock = (id: string) => {
      const result = unlockAchievement(ach, id, now);
      if (result.unlocked) {
        ach = result.state;
        changed = true;
        unlocked.push(result);
      }
    };
    if (streak >= 3) unlock('streak_3');
    if (streak >= 7) unlock('streak_7');
    if (streak >= 30) unlock('streak_30');
    const hour = new Date(now).getHours();
    if (hour < 5) unlock('night_owl');
    else if (hour < 7) unlock('early_bird');
    if (changed) {
      this.sync.set('ach_state', ach);
      this.toastUnlocked(unlocked);
    }
  }

  private bump(name: string, amount = 1): void {
    const result = bumpCounter(this.sync.get('ach_state'), name, amount, Date.now());
    this.sync.set('ach_state', result.state);
    this.toastUnlocked(result.unlocked);
  }

  private setStreakCounter(value: number): void {
    const result = setCounter(this.sync.get('ach_state'), 'pomodoroStreak', value, Date.now());
    this.sync.set('ach_state', result.state);
    this.toastUnlocked(result.unlocked);
  }

  getPomodoroState(): PomodoroState {
    return { ...this.pomodoroState, ctx: { ...this.pomodoroState.ctx } };
  }

  getPomodoroSettings(): PomodoroSettings {
    return mergePomodoroSettings(this.config.pomodoro);
  }

  savePomodoroState(): void {
    void this.context.globalState.update(POMODORO_STATE_KEY, this.pomodoroState);
    this.refreshStatusBar();
  }

  private restorePomodoro(): void {
    const raw = this.context.globalState.get(POMODORO_STATE_KEY);
    const result = pomodoroRestore(raw, this.getPomodoroSettings(), Date.now());
    this.pomodoroState = result.state;
    if (result.session) this.logPomodoroSession(result.session);
    this.savePomodoroState();
    if (result.completed) {
      void vscode.window.showInformationMessage('AI-тютор: сессия фокуса завершилась, пока редактор был закрыт.');
    }
  }

  togglePomodoro(): void {
    const before = this.pomodoroState.status;
    if (before === 'idle') {
      const file = vscode.window.activeTextEditor?.document.fileName;
      const label = file ? file.split(/[\\/]/).pop() || null : null;
      this.pomodoroState = pomodoroToggle(this.pomodoroState, this.getPomodoroSettings(), Date.now());
      this.pomodoroState.ctx = { ...this.pomodoroState.ctx, label };
    } else {
      this.pomodoroState = pomodoroToggle(this.pomodoroState, this.getPomodoroSettings(), Date.now());
    }
    this.savePomodoroState();
    this.homeView.refresh();
    if (this.pomodoroState.status === 'running') {
      void vscode.window.showInformationMessage('AI-тютор: фокус запущен.');
    } else if (this.pomodoroState.status === 'paused') {
      void vscode.window.showInformationMessage('AI-тютор: фокус на паузе.');
    }
  }

  private startTimer(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tickPomodoro(), 250);
  }

  private tickPomodoro(): void {
    const before = this.pomodoroState;
    const result = pomodoroTick(before, this.getPomodoroSettings(), Date.now());
    if (result.session) {
      this.logPomodoroSession(result.session);
      const finishedMode = result.session.mode;
      if (finishedMode === 'focus') {
        void vscode.window.showInformationMessage('AI-тютор: фокус завершён. Пора сделать перерыв.');
      } else {
        void vscode.window.showInformationMessage('AI-тютор: перерыв закончен. Пора вернуться к фокусу.');
      }
    }
    this.pomodoroState = result.state;
    if (result.autoStart) {
      this.pomodoroState = pomodoroToggle(this.pomodoroState, this.getPomodoroSettings(), Date.now());
    }
    if (before.status !== this.pomodoroState.status || before.remainingSec !== this.pomodoroState.remainingSec) {
      this.savePomodoroState();
    }
    if (before.status !== this.pomodoroState.status || before.mode !== this.pomodoroState.mode) {
      this.homeView.refresh();
    }
  }

  private logPomodoroSession(record: PomodoroSession): void {
    const sessions = pomodoroPruneSessions([...this.sync.get('pomodoro_sessions'), record], Date.now());
    this.sync.set('pomodoro_sessions', sessions);
    if (record.mode === 'focus' && record.actualSec >= 60) {
      const day = pomodoroSessionDateKey(record);
      const activity = { ...this.sync.get('activity') };
      const current = activityDay(activity[day]);
      activity[day] = {
        count: current.count,
        focusSec: current.focusSec + record.actualSec
      };
      this.sync.set('activity', activity);
      this.quest('focus_session');
      this.quest('focus_minutes', Math.max(1, Math.round(record.actualSec / 60)));
      this.bump('pomodoroSessions');
      this.bump('pomodoroFocusMin', Math.max(1, Math.round(record.actualSec / 60)));
      const achievements = focusAchievements(
        this.sync.get('ach_state'),
        record,
        sessions,
        Date.now()
      );
      this.sync.set('ach_state', achievements.state);
      this.toastUnlocked(achievements.unlocked);
    }
    const streak = recomputeStreak(
      sessions,
      this.sync.get('pomodoro_streak'),
      this.getPomodoroSettings(),
      Date.now()
    );
    this.sync.set('pomodoro_streak', streak);
    this.setStreakCounter(streak.current);
    this.refreshStatusBar();
  }

  getPracticeState(): PracticeState | undefined {
    return this.context.workspaceState.get<PracticeState>(PRACTICE_KEY);
  }

  async setPracticeState(state: PracticeState): Promise<void> {
    await this.context.workspaceState.update(PRACTICE_KEY, state);
  }

  async clearPracticeState(): Promise<void> {
    await this.context.workspaceState.update(PRACTICE_KEY, undefined);
  }

  refreshStatusBar(): void {
    const state = this.pomodoroState;
    const seconds = Math.max(0, state.remainingSec);
    const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
    const ss = String(seconds % 60).padStart(2, '0');
    const icon = state.status === 'paused' ? '⏸' : '⏱';
    const streak = getStreakState(
      this.sync.get('pomodoro_sessions'),
      this.sync.get('pomodoro_streak'),
      this.getPomodoroSettings(),
      Date.now()
    );
    const label = state.mode === 'focus' ? 'Фокус' : state.mode === 'short' ? 'Короткий перерыв' : 'Длинный перерыв';
    this.statusBar.setTimer(
      `${icon} ${mm}:${ss}`,
      `AI-тютор: ${label}\nСерия ${streak.current} · Лучшее ${streak.best} · Заморозки ${streak.freezesLeft}/${streak.freezesTotal}`
    );
    const due = getDueMistakes(this.sync.get('mistake_journal'), Date.now()).length;
    this.statusBar.setMistakes(due);
  }

  getDueMistakes(now: number = Date.now()) {
    return getDueMistakes(this.sync.get('mistake_journal'), now);
  }

  getAll(): SyncState {
    return this.sync.getAll();
  }
}