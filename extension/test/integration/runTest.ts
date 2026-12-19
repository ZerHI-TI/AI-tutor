import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { downloadAndUnzipVSCode } from '@vscode/test-electron';

async function main(): Promise<void> {
  const extensionDevelopmentPath = path.resolve(__dirname, '../../..');
  const extensionTestsPath = path.resolve(__dirname, './suite.js');
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-tutor-vscode-'));
  const workspace = path.join(tempRoot, 'workspace');
  fs.mkdirSync(workspace, { recursive: true });

  const executable = await downloadAndUnzipVSCode({
    cachePath: path.join(extensionDevelopmentPath, '.vscode-test')
  });

  const args = [
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--disable-updates',
    '--skip-welcome',
    '--skip-release-notes',
    '--disable-workspace-trust',
    `--extensionTestsPath=${extensionTestsPath}`,
    `--extensionDevelopmentPath=${extensionDevelopmentPath}`,
    `--user-data-dir=${path.join(tempRoot, 'user-data')}`,
    `--extensions-dir=${path.join(tempRoot, 'extensions')}`,
    workspace
  ];

  try {
    const code = await new Promise<number>((resolve, reject) => {
      const child = spawn(executable, args, {
        env: { ...process.env, AI_TUTOR_TEST_WORKSPACE: workspace },
        stdio: 'inherit',
        windowsHide: true
      });
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error('Интеграционный тест VS Code превысил 180 секунд'));
      }, 180000);
      child.on('error', error => {
        clearTimeout(timer);
        reject(error);
      });
      child.on('close', exitCode => {
        clearTimeout(timer);
        resolve(exitCode ?? 1);
      });
    });
    if (code !== 0) throw new Error(`VS Code завершился с кодом ${code}`);
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {
      // временный профиль может быть ещё занят процессом VS Code
    }
  }
}

main().catch(error => {
  console.error('Integration tests failed:', error);
  process.exit(1);
});
