import * as vscode from 'vscode';

export class StatusBar {
  private readonly timer: vscode.StatusBarItem;
  private readonly mistakes: vscode.StatusBarItem;

  constructor() {
    this.timer = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.timer.command = 'aiTutor.focus.toggle';
    this.timer.show();
    this.mistakes = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
    this.mistakes.command = 'aiTutor.openMistakes';
    this.mistakes.hide();
  }

  setTimer(text: string, tooltip: string): void {
    this.timer.text = text;
    this.timer.tooltip = tooltip;
  }

  setMistakes(count: number): void {
    if (count > 0) {
      this.mistakes.text = `$(bell) ${count}`;
      this.mistakes.tooltip = `AI-тютор: доступно повторений — ${count}. Открыть панель «Ошибки».`;
      this.mistakes.show();
    } else {
      this.mistakes.hide();
    }
  }

  dispose(): void {
    this.timer.dispose();
    this.mistakes.dispose();
  }
}