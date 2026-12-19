import * as path from 'path';
import * as vscode from 'vscode';
import { CodeTask, PracticeState } from '../core/types';
import { promptApiKey } from '../integration/config';
import type { AppContext } from '../app-context';

export async function ensureApiKey(app: AppContext): Promise<boolean> {
  if (app.config.apiKeyValue) return true;
  const ok = await promptApiKey(app.config);
  if (!ok) {
    void vscode.window.showWarningMessage('AI-тютор: без API-ключа запросы к модели недоступны.');
    return false;
  }
  return true;
}

export function workspaceFolder(): vscode.WorkspaceFolder | undefined {
  return vscode.workspace.workspaceFolders?.[0];
}

export function languageExtension(language: string): string {
  const map: Record<string, string> = {
    python: 'py',
    py: 'py',
    javascript: 'js',
    js: 'js',
    typescript: 'ts',
    ts: 'ts',
    java: 'java',
    c: 'c',
    cpp: 'cpp',
    'c++': 'cpp',
    csharp: 'cs',
    'c#': 'cs',
    go: 'go',
    rust: 'rs',
    sql: 'sql',
    html: 'html',
    css: 'css',
    json: 'json',
    bash: 'sh',
    shell: 'sh',
    ruby: 'rb',
    php: 'php',
    kotlin: 'kt'
  };
  return map[String(language || '').toLowerCase()] || 'txt';
}

function commentPrefix(language: string): string {
  const ext = languageExtension(language);
  if (ext === 'py' || ext === 'sh' || ext === 'rb') return '#';
  if (ext === 'sql') return '--';
  if (ext === 'html') return '<!--';
  return '//';
}

function slug(value: string): string {
  return String(value || 'practice')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'practice';
}

function commentBlock(text: string, language: string): string {
  const prefix = commentPrefix(language);
  if (prefix === '<!--') {
    return `<!--\n${text}\n-->`;
  }
  return text.split('\n').map(line => `${prefix} ${line}`).join('\n');
}

export async function createPracticeFile(
  app: AppContext,
  task: CodeTask,
  options: { kind: 'practice' | 'srs'; topic: string; discId?: string | null; mistakeId?: string }
): Promise<vscode.TextEditor | null> {
  const folder = workspaceFolder();
  if (!folder) {
    void vscode.window.showErrorMessage('AI-тютор: откройте папку проекта, чтобы создать файл практики.');
    return null;
  }
  const directory = vscode.Uri.joinPath(folder.uri, '.ai-tutor', 'practice');
  await vscode.workspace.fs.createDirectory(directory);
  const extension = languageExtension(task.language);
  const fileName = `${options.kind === 'srs' ? 'srs' : 'practice'}-${new Date().toISOString().slice(0, 10)}-${slug(task.title)}-${Date.now()}.${extension}`;
  const file = vscode.Uri.joinPath(directory, fileName);
  const header = [
    task.title,
    '',
    task.question,
    '',
    task.tests ? `Проверка: ${task.tests}` : ''
  ].filter(Boolean).join('\n');
  const body = `${commentBlock(header, task.language)}\n\n${task.starterCode || `${commentPrefix(task.language)} TODO: напишите решение`}\n`;
  await vscode.workspace.fs.writeFile(file, new TextEncoder().encode(body));
  const document = await vscode.workspace.openTextDocument(file);
  const editor = await vscode.window.showTextDocument(document, { preview: false, viewColumn: vscode.ViewColumn.One });
  const state: PracticeState = {
    kind: options.kind,
    topic: options.topic,
    discId: options.discId || null,
    task,
    fileUri: file.toString(),
    startedAt: Date.now(),
    attempts: 0,
    mistakeId: options.mistakeId
  };
  await app.setPracticeState(state);
  return editor;
}

export function formatIssues(issues: Array<{ line: number | null; severity: string; message: string }>): string {
  if (!issues.length) return 'Замечаний нет.';
  return issues.map(issue => {
    const heading = issue.line ? `### Строка ${issue.line}` : '### Общее';
    return `${heading}\n${issue.severity === 'error' ? '**Ошибка.** ' : issue.severity === 'warning' ? '**Предупреждение.** ' : ''}${issue.message}`;
  }).join('\n\n');
}

export function relativeFileLabel(uri: vscode.Uri | undefined): string {
  if (!uri) return '';
  return vscode.workspace.asRelativePath(uri, false) || path.basename(uri.fsPath);
}