import * as vscode from 'vscode';

class TestFileCodeLensProvider implements vscode.CodeLensProvider {
  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    if (!/(\.test\.|\.spec\.|(^|[\\/])test_|_test\.)/i.test(document.fileName)) return [];
    const range = new vscode.Range(0, 0, 0, 0);
    return [new vscode.CodeLens(range, {
      title: 'AI-тютор: проверить решение',
      command: 'aiTutor.checkSolution'
    })];
  }
}

export function registerSelection(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.languages.registerCodeLensProvider({ scheme: 'file' }, new TestFileCodeLensProvider()));
}