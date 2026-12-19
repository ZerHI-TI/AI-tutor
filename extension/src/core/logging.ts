import { Logger } from './types';

export interface LogEntry {
  date: string;
  kind: string;
  message: string;
}

export class RingLogger implements Logger {
  private readonly entries: LogEntry[] = [];
  private readonly sink: { appendLine(value: string): void } | null;

  constructor(sink: { appendLine(value: string): void } | null = null, private readonly limit = 300) {
    this.sink = sink;
  }

  private push(kind: string, message: string): void {
    const entry: LogEntry = { date: new Date().toISOString(), kind, message: String(message).slice(0, 2000) };
    this.entries.unshift(entry);
    if (this.entries.length > this.limit) this.entries.length = this.limit;
    this.sink?.appendLine(`[${entry.date}] ${kind}: ${entry.message}`);
  }

  debug(message: string): void {
    this.push('debug', message);
  }

  info(message: string): void {
    this.push('info', message);
  }

  warn(message: string, error?: unknown): void {
    this.push('warn', error ? `${message}: ${error instanceof Error ? error.message : String(error)}` : message);
  }

  error(message: string, error?: unknown): void {
    this.push('error', error ? `${message}: ${error instanceof Error ? error.stack || error.message : String(error)}` : message);
  }

  getEntries(): LogEntry[] {
    return [...this.entries];
  }
}