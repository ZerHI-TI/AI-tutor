import { spawn } from 'child_process';
import * as path from 'path';
import * as vscode from 'vscode';

export interface TestCommand {
  command: string;
  args: string[];
  label: string;
}

export interface TestRunResult {
  command: string;
  code: number | null;
  output: string;
  timedOut: boolean;
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

async function readText(uri: vscode.Uri): Promise<string> {
  return new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
}

function npmCommand(): string {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

export async function detectTestCommand(folder: vscode.Uri, file: vscode.Uri): Promise<TestCommand | null> {
  const packageUri = vscode.Uri.joinPath(folder, 'package.json');
  if (await exists(packageUri)) {
    try {
      const pkg = JSON.parse(await readText(packageUri)) as Record<string, any>;
      if (pkg.scripts && typeof pkg.scripts.test === 'string' && pkg.scripts.test.trim()) {
        return { command: npmCommand(), args: ['test'], label: 'npm test' };
      }
    } catch {
      // ignore invalid package.json
    }
  }

  const extension = path.extname(file.fsPath).toLowerCase();
  const base = path.basename(file.fsPath, extension);
  if (/\.(test|spec)$/i.test(base)) {
    return { command: process.execPath, args: ['--test', file.fsPath], label: 'node --test' };
  }

  const candidates = [
    `${base}.test${extension}`,
    `${base}.spec${extension}`,
    `test_${base}${extension}`,
    `${base}_test${extension}`
  ];
  for (const candidate of candidates) {
    const uri = vscode.Uri.joinPath(vscode.Uri.joinPath(file, '..'), candidate);
    if (await exists(uri)) {
      return { command: process.execPath, args: ['--test', uri.fsPath], label: `node --test ${candidate}` };
    }
  }

  if (extension === '.py') {
    const pytestConfigs = ['pytest.ini', 'pyproject.toml', 'setup.cfg', 'tox.ini'];
    for (const config of pytestConfigs) {
      if (await exists(vscode.Uri.joinPath(folder, config))) {
        return { command: process.platform === 'win32' ? 'pytest.exe' : 'pytest', args: [file.fsPath], label: 'pytest' };
      }
    }
    if (/^test_|_test$/i.test(base)) {
      return { command: process.platform === 'win32' ? 'pytest.exe' : 'pytest', args: [file.fsPath], label: 'pytest' };
    }
  }
  return null;
}

export async function runTests(folder: vscode.Uri, command: TestCommand, timeoutMs = 120000): Promise<TestRunResult> {
  return new Promise(resolve => {
    const child = spawn(command.command, command.args, {
      cwd: folder.fsPath,
      shell: false,
      windowsHide: true,
      env: { ...process.env, CI: '1', NO_COLOR: '1' }
    });
    let output = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    const append = (chunk: Buffer) => {
      if (output.length < 30000) output += chunk.toString('utf8');
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    child.on('error', error => {
      clearTimeout(timer);
      resolve({ command: command.label, code: null, output: `${output}\n${error.message}`.trim(), timedOut });
    });
    child.on('close', code => {
      clearTimeout(timer);
      const clean = output
        .replace(/\u001b\[[0-9;]*m/g, '')
        .slice(0, 20000)
        .trim();
      resolve({ command: command.label, code, output: clean, timedOut });
    });
  });
}