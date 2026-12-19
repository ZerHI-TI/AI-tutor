import {
  AIConfig,
  AIMessage,
  AIResult,
  AIUsage,
  BudgetInfo,
  CallOptions,
  Logger,
  RoleConfig,
  UsageBudget,
  UsageEntry,
  UsagePrices
} from './types';
import { describeHttpError, describeNetworkError } from './net';
import { BudgetExceededError, checkBudget, usageWarnKey } from './usage';

const AI_TIMEOUT_MS = 300000;

export interface AIClientDeps {
  getConfig: () => AIConfig;
  getUsageLog: () => UsageEntry[];
  getUsageBudget: () => UsageBudget;
  getUsagePrices: () => UsagePrices;
  onUsage: (entry: {
    role: string;
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimated: boolean;
  }) => void;
  onBudgetWarn?: (info: BudgetInfo) => void;
  onBudgetBlock?: (info: BudgetInfo, role: string) => Promise<boolean> | boolean;
  fetchImpl?: typeof fetch;
  now?: () => number;
  logger?: Logger;
}

function charsTokens(text: unknown): number {
  return Math.ceil(String(text || '').length / 4);
}

export function normalizeAIUsage(usage: unknown, messages: AIMessage[], content: string): AIUsage {
  const source = usage && typeof usage === 'object' ? usage as Record<string, unknown> : null;
  if (source && (source.prompt_tokens != null || source.completion_tokens != null || source.total_tokens != null)) {
    const promptTokens = Math.max(0, Math.round(Number(source.prompt_tokens) || 0));
    const completionTokens = Math.max(0, Math.round(Number(source.completion_tokens) || 0));
    const totalTokens = Math.max(0, Math.round(Number(source.total_tokens) || 0)) || promptTokens + completionTokens;
    return { promptTokens, completionTokens, totalTokens, estimated: false };
  }
  let promptChars = 0;
  for (const message of Array.isArray(messages) ? messages : []) promptChars += String(message?.content ?? '').length;
  const promptTokens = Math.ceil(promptChars / 4);
  const completionTokens = charsTokens(content);
  return { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, estimated: true };
}

export function extractBalancedJSON(text: string): string | null {
  if (text[0] !== '{' && text[0] !== '[') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{' || char === '[') depth++;
    else if (char === '}' || char === ']') {
      depth--;
      if (depth === 0) return text.slice(0, index + 1);
    }
  }
  return null;
}

export function repairTruncatedJSON(text: string): unknown | null {
  if (text[0] !== '{' && text[0] !== '[') return null;
  const suffixes = [']}', '}]', '"}]}', '"}]'];
  let tried = 0;
  for (let index = text.length - 1; index >= 0 && tried < 60; index--) {
    if (text[index] !== '}') continue;
    tried++;
    for (const suffix of suffixes) {
      try {
        return JSON.parse(text.slice(0, index + 1) + suffix);
      } catch {
        // try next suffix
      }
    }
  }
  return null;
}

export function parseJSON(text: string): unknown {
  let value = text.trim();
  const fence = value.match(/```[\w-]*[ \t]*\n?([\s\S]*?)```/);
  if (fence) value = fence[1].trim();
  value = value.replace(/^```[\w-]*[ \t]*\n?/, '').trim();
  const start = value.search(/[\[{]/);
  if (start > 0) value = value.slice(start);
  try {
    return JSON.parse(value);
  } catch {
    // try balanced extraction
  }
  const candidate = extractBalancedJSON(value);
  if (candidate) {
    try {
      return JSON.parse(candidate);
    } catch {
      // try repair
    }
  }
  const repaired = repairTruncatedJSON(value);
  if (repaired) return repaired;
  throw new Error('Модель вернула ответ не в формате JSON. Повторите генерацию.');
}

export class AIClient {
  private readonly deps: AIClientDeps;
  private readonly warned = new Set<string>();
  private readonly now: () => number;

  constructor(deps: AIClientDeps) {
    this.deps = deps;
    this.now = deps.now || (() => Date.now());
  }

  private roleConfig(role: string | undefined, explicitMax: number | undefined): { model: string; maxTokens: number } {
    const config = this.deps.getConfig();
    const roleConfig: Partial<RoleConfig> = (role ? config.roles[role] : undefined) || {};
    const model = String(roleConfig.model || '').trim() || config.model || 'gpt-4o-mini';
    const fallbackMax = role === 'codeExplain' ? 1500 : role === 'codeReview' || role === 'codeTest' ? 2048 : 4096;
    const roleMax = Number(roleConfig.maxTokens) > 0 ? Number(roleConfig.maxTokens) : fallbackMax;
    return {
      model,
      maxTokens: explicitMax && explicitMax > 0 ? Math.min(explicitMax, roleMax) : roleMax
    };
  }

  private async checkBudget(role: string, enabled: boolean): Promise<void> {
    if (!enabled) return;
    const info = checkBudget(this.deps.getUsageLog(), this.deps.getUsageBudget(), role, this.now());
    if (info.level === 'ok') return;
    if (info.level === 'warn') {
      const key = usageWarnKey(info, this.now());
      if (!this.warned.has(key)) {
        this.warned.add(key);
        this.deps.onBudgetWarn?.(info);
      }
      return;
    }
    const bypass = await this.deps.onBudgetBlock?.(info, role);
    if (bypass === true) return;
    throw new BudgetExceededError(info);
  }

  async callAI(messages: AIMessage[], options: CallOptions = {}): Promise<string | AIResult> {
    const role = options.role || 'chat';
    await this.checkBudget(role, options.budgetCheck !== false);
    const config = this.deps.getConfig();
    const baseUrl = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const roleConfig = this.roleConfig(options.role, options.maxTokens);
    const body: Record<string, unknown> = {
      model: roleConfig.model,
      messages,
      temperature: options.temperature ?? 0.7,
      max_tokens: roleConfig.maxTokens
    };
    if (options.json) body.response_format = { type: 'json_object' };
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, AI_TIMEOUT_MS);
    let externalAbort: (() => void) | null = null;
    if (options.signal) {
      externalAbort = () => controller.abort();
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', externalAbort, { once: true });
    }
    const abortError = () => new Error(timedOut
      ? 'Модель не ответила за 5 минут. Попробуйте ещё раз или смените модель.'
      : 'Генерация отменена.');
    const fetchImpl = this.deps.fetchImpl || fetch;

    try {
      let response: Response | null = null;
      if (options.onChunk) {
        try {
          response = await fetchImpl(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify({ ...body, stream: true, stream_options: { include_usage: true } })
          });
          if (!response.ok || !response.body || typeof response.body.getReader !== 'function') response = null;
        } catch (error) {
          if (controller.signal.aborted) throw abortError();
          const diagnosis = describeNetworkError(error, `${baseUrl}/chat/completions`);
          this.deps.logger?.warn('api_stream_fallback', `${diagnosis.code || 'unknown'} ${diagnosis.host || ''}: ${diagnosis.message}`);
          response = null;
        }
      }

      if (!response) {
        try {
          response = await fetchImpl(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify(body)
          });
        } catch (error) {
          if (controller.signal.aborted) throw abortError();
          const diagnosis = describeNetworkError(error, `${baseUrl}/chat/completions`);
          this.deps.logger?.warn('api_network_error', `${diagnosis.code || 'unknown'} ${diagnosis.host || ''}: ${diagnosis.message}`);
          const hint = diagnosis.hint ? `\n${diagnosis.hint}` : '';
          throw new Error(`${diagnosis.message}${hint}\nBase URL: ${baseUrl}`);
        }
        if (!response.ok) {
          const text = await response.text();
          this.deps.logger?.warn('api_http_error', `HTTP ${response.status}: ${text.slice(0, 500)}`);
          throw new Error(describeHttpError(response.status, text, baseUrl, roleConfig.model));
        }
        const data = await response.json() as Record<string, any>;
        const message = data.choices?.[0]?.message || {};
        const content = message.content || message.reasoning_content || message.reasoning;
        if (!content) throw new Error('Пустой ответ от модели.');
        const usage = normalizeAIUsage(data.usage, messages, content);
        this.recordUsage(role, roleConfig.model, usage);
        return options.meta ? { content, finishReason: data.choices?.[0]?.finish_reason || null, usage } : content;
      }

      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let content = '';
      let reasoning = '';
      let streamUsage: unknown = null;
      let finishReason: string | null = null;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as Record<string, any>;
            if (parsed.usage) streamUsage = parsed.usage;
            const choice = parsed.choices?.[0] || {};
            if (choice.finish_reason) finishReason = choice.finish_reason;
            const delta = choice.delta || choice.message || {};
            const chunk = delta.content || '';
            if (chunk) {
              content += chunk;
              options.onChunk?.(content);
            }
            reasoning += delta.reasoning_content || delta.reasoning || '';
          } catch {
            // incomplete SSE chunk
          }
        }
      }
      if (!content && reasoning) content = reasoning;
      if (!content) throw new Error('Пустой ответ от модели.');
      const usage = normalizeAIUsage(streamUsage, messages, content);
      this.recordUsage(role, roleConfig.model, usage);
      return options.meta ? { content, finishReason, usage } : content;
    } catch (error) {
      if (controller.signal.aborted && !/отменена|не ответила/.test(error instanceof Error ? error.message : String(error))) throw abortError();
      throw error;
    } finally {
      clearTimeout(timer);
      if (options.signal && externalAbort) {
        try {
          options.signal.removeEventListener('abort', externalAbort);
        } catch {
          // already removed
        }
      }
    }
  }

  private recordUsage(role: string, model: string, usage: AIUsage): void {
    try {
      this.deps.onUsage({
        role,
        model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        estimated: usage.estimated
      });
    } catch (error) {
      this.deps.logger?.warn('usage_record_error', error);
    }
  }

  async genJSON(systemPrompt: string, userPrompt: string, role = 'tasks'): Promise<any> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const system = attempt === 0
        ? systemPrompt
        : `${systemPrompt} ВАЖНО: будь максимально краток — короткие формулировки, решения в 2-3 предложения, без лишнего текста. Ответ обязан целиком поместиться в лимит токенов.`;
      const raw = await this.callAI([
        { role: 'system', content: system },
        { role: 'user', content: userPrompt }
      ], { json: true, role });
      try {
        return parseJSON(String(raw));
      } catch (error) {
        lastError = error;
        this.deps.logger?.warn('json_parse_fail', `попытка ${attempt + 1}/2; длина ответа: ${String(raw).length}`);
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Не удалось разобрать JSON.');
  }
}