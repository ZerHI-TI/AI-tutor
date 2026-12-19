import * as path from 'path';
import * as vscode from 'vscode';
import {
  DEFAULT_CALENDAR_SETTINGS
} from '../core/calendar';
import {
  EMPTY_ACH_STATE,
  EMPTY_POMODORO_STREAK,
  EMPTY_QUEST_STATE,
  EMPTY_USAGE_BUDGET,
  mergeSyncDocuments,
  normalizeSyncDocument,
  syncDocumentFromState
} from '../core/storage';
import {
  Logger,
  SyncConflictStrategy,
  SyncDocument,
  SyncKey,
  SyncState
} from '../core/types';

const CACHE_PREFIX = 'aiTutor.syncCache';

export function defaultSyncState(): SyncState {
  return {
    topic_mastery: {},
    mistake_journal: [],
    usage_log: [],
    usage_budget: { ...EMPTY_USAGE_BUDGET },
    usage_prices: {},
    pomodoro_sessions: [],
    pomodoro_streak: { ...EMPTY_POMODORO_STREAK, freezes: { used: [] } },
    store_quests: {
      daily: { ...EMPTY_QUEST_STATE.daily, items: [] },
      weekly: { ...EMPTY_QUEST_STATE.weekly, items: [] }
    },
    ach_state: {
      ...EMPTY_ACH_STATE,
      thematic: {},
      unlocked: {},
      projectAch: [],
      counters: { ...EMPTY_ACH_STATE.counters },
      events: []
    },
    activity: {},
    disciplines: [],
    calendar_settings: { ...DEFAULT_CALENDAR_SETTINGS },
    hotkeys: {}
  };
}

function isNotFound(error: unknown): boolean {
  return error instanceof vscode.FileSystemError && error.code === 'FileNotFound';
}

export class SyncService {
  private document: SyncDocument = { version: 1, keys: {} };
  private watcher: vscode.FileSystemWatcher | null = null;
  private timer: NodeJS.Timeout | null = null;
  private writeChain: Promise<void> = Promise.resolve();
  private suppressUntil = 0;
  private disposed = false;
  private readonly emitter = new vscode.EventEmitter<void>();
  private target: vscode.Uri | null = null;
  private workspaceFolder: vscode.WorkspaceFolder | null = null;
  private initialized = false;
  private brokenBackupWritten = false;

  readonly onDidChange = this.emitter.event;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly logger: Logger
  ) {}

  async initialize(): Promise<void> {
    const state = defaultSyncState();
    const cached = this.context.globalState.get<SyncDocument>(this.cacheKey());
    if (cached) this.document = normalizeSyncDocument(cached);
    this.document = mergeSyncDocuments(this.document, syncDocumentFromState(state, 0), 'newest').document;
    await this.configure();
    this.initialized = true;
  }

  get workspaceUri(): vscode.Uri | null {
    return this.workspaceFolder?.uri || null;
  }

  get fileUri(): vscode.Uri | null {
    return this.target;
  }

  getPathLabel(): string {
    return this.target ? vscode.workspace.asRelativePath(this.target, false) : '(локальный кэш)';
  }

  get<K extends SyncKey>(key: K): SyncState[K] {
    const value = this.document.keys[key]?.value;
    if (value !== undefined) return value as SyncState[K];
    return defaultSyncState()[key];
  }

  getAll(): SyncState {
    const defaults = defaultSyncState();
    const result = {} as SyncState;
    for (const key of Object.keys(defaults) as SyncKey[]) {
      (result as unknown as Record<string, unknown>)[key] = this.get(key);
    }
    return result;
  }

  set<K extends SyncKey>(key: K, value: SyncState[K], ts: number = Date.now()): void {
    const normalized = normalizeSyncDocument({
      version: 1,
      keys: { [key]: { value, ts } }
    });
    const entry = normalized.keys[key];
    if (!entry) return;
    this.document = {
      version: 1,
      keys: { ...this.document.keys, [key]: entry }
    };
    this.persistCache();
    this.scheduleFlush();
    this.emitter.fire();
  }

  update<K extends SyncKey>(key: K, updater: (value: SyncState[K]) => SyncState[K], ts: number = Date.now()): SyncState[K] {
    const next = updater(this.get(key));
    this.set(key, next, ts);
    return next;
  }

  async mergeIncoming(raw: unknown, strategy?: SyncConflictStrategy): Promise<boolean> {
    const remote = normalizeSyncDocument(raw);
    const conflict = strategy || this.conflictStrategy();
    const result = mergeSyncDocuments(this.document, remote, conflict, Date.now());
    const changed = JSON.stringify(result.document) !== JSON.stringify(this.document);
    if (changed) {
      this.document = result.document;
      this.persistCache();
      this.emitter.fire();
    }
    return changed;
  }

  async syncNow(): Promise<boolean> {
    if (!this.target) {
      vscode.window.showWarningMessage('AI-тютор: sync-файл недоступен без открытой папки.');
      return false;
    }
    const remote = await this.readTarget();
    if (!remote) return false;
    const changed = await this.mergeIncoming(remote);
    if (changed) await this.flush();
    else await this.flush();
    return changed;
  }

  async flush(): Promise<void> {
    if (this.disposed || !this.target || !this.syncEnabled()) return;
    this.writeChain = this.writeChain.then(async () => {
      if (this.disposed || !this.target) return;
      try {
        const data = new TextEncoder().encode(JSON.stringify(this.document, null, 2));
        const parent = vscode.Uri.joinPath(this.target, '..');
        await vscode.workspace.fs.createDirectory(parent);
        const temp = vscode.Uri.joinPath(parent, `.${path.basename(this.target.fsPath)}.${process.pid}.tmp`);
        this.suppressUntil = Date.now() + 1500;
        await vscode.workspace.fs.writeFile(temp, data);
        try {
          await vscode.workspace.fs.rename(temp, this.target, { overwrite: true });
        } catch {
          await vscode.workspace.fs.writeFile(this.target, data);
          try { await vscode.workspace.fs.delete(temp); } catch { /* ignore */ }
        }
        this.brokenBackupWritten = false;
      } catch (error) {
        this.logger.error('sync_write_error', error);
        vscode.window.showErrorMessage('AI-тютор: не удалось записать sync-файл. Подробности в логе.');
      }
    });
    await this.writeChain;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.watcher?.dispose();
    this.watcher = null;
    await this.flush().catch(() => undefined);
    this.emitter.dispose();
  }

  async configure(): Promise<void> {
    this.watcher?.dispose();
    this.watcher = null;
    this.workspaceFolder = vscode.workspace.workspaceFolders?.[0] || null;
    this.target = this.resolveTarget();
    if (!this.target || !this.syncEnabled()) {
      this.persistCache();
      return;
    }
    const remote = await this.readTarget();
    if (remote) {
      const result = mergeSyncDocuments(this.document, remote, this.conflictStrategy(), Date.now());
      this.document = result.document;
      this.persistCache();
      this.emitter.fire();
      if (result.changed) this.scheduleFlush();
    } else {
      this.scheduleFlush();
    }
    this.startWatcher();
  }

  private cacheKey(): string {
    return `${CACHE_PREFIX}:${this.workspaceFolder?.uri.toString() || 'global'}`;
  }

  private syncEnabled(): boolean {
    return vscode.workspace.getConfiguration('aiTutor').get<boolean>('sync.enabled', true);
  }

  private conflictStrategy(): SyncConflictStrategy {
    const value = vscode.workspace.getConfiguration('aiTutor').get<string>('sync.conflict', 'newest');
    return value === 'prefer-electron' || value === 'prefer-vscode' ? value : 'newest';
  }

  private resolveTarget(): vscode.Uri | null {
    const configured = vscode.workspace.getConfiguration('aiTutor').get<string>('sync.file', '.ai-tutor/sync.json').trim();
    if (!configured) return null;
    if (path.isAbsolute(configured)) return vscode.Uri.file(configured);
    if (!this.workspaceFolder) return null;
    return vscode.Uri.joinPath(this.workspaceFolder.uri, ...configured.split(/[\\/]+/).filter(Boolean));
  }

  private async readTarget(): Promise<SyncDocument | null> {
    if (!this.target) return null;
    try {
      const bytes = await vscode.workspace.fs.readFile(this.target);
      const text = new TextDecoder().decode(bytes);
      try {
        const parsed = normalizeSyncDocument(JSON.parse(text));
        this.brokenBackupWritten = false;
        return parsed;
      } catch (error) {
        this.logger.warn('sync_broken_json', error);
        if (!this.brokenBackupWritten) {
          await this.backupBrokenFile(text);
          this.brokenBackupWritten = true;
        }
        return null;
      }
    } catch (error) {
      if (isNotFound(error)) return null;
      this.logger.warn('sync_read_error', error);
      return null;
    }
  }

  private async backupBrokenFile(text: string): Promise<void> {
    if (!this.target) return;
    const backup = this.target.with({ path: `${this.target.path}.broken-${Date.now()}` });
    try {
      await vscode.workspace.fs.writeFile(backup, new TextEncoder().encode(text));
      this.logger.warn('sync_broken_backup', vscode.workspace.asRelativePath(backup, false));
    } catch (error) {
      this.logger.warn('sync_broken_backup_error', error);
    }
  }

  private startWatcher(): void {
    if (!this.target) return;
    const parent = vscode.Uri.joinPath(this.target, '..');
    const pattern = new vscode.RelativePattern(parent, path.basename(this.target.fsPath));
    this.watcher = vscode.workspace.createFileSystemWatcher(pattern);
    const handler = () => {
      if (this.disposed || Date.now() < this.suppressUntil) return;
      void this.readRemoteAndMerge();
    };
    this.watcher.onDidChange(handler);
    this.watcher.onDidCreate(handler);
    this.watcher.onDidDelete(() => {
      if (this.disposed) return;
      this.scheduleFlush();
    });
  }

  private async readRemoteAndMerge(): Promise<void> {
    const remote = await this.readTarget();
    if (!remote) return;
    const result = mergeSyncDocuments(this.document, remote, this.conflictStrategy(), Date.now());
    if (JSON.stringify(result.document) !== JSON.stringify(this.document)) {
      this.document = result.document;
      this.persistCache();
      this.emitter.fire();
      this.scheduleFlush();
    }
  }

  private scheduleFlush(): void {
    if (!this.syncEnabled() || !this.target || this.disposed) return;
    if (this.timer) clearTimeout(this.timer);
    const delay = Math.max(0, Number(vscode.workspace.getConfiguration('aiTutor').get<number>('sync.debounceMs', 500)) || 0);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, delay);
  }

  private persistCache(): void {
    void this.context.globalState.update(this.cacheKey(), this.document);
  }

  get initializedState(): boolean {
    return this.initialized;
  }
}