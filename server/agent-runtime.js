import { ChatOpenAI } from '@langchain/openai';
import { resolve } from 'node:path';

export const DEFAULT_MAX_OUTPUT_TOKENS = 16_384;

let queueTail = Promise.resolve();
let nextAvailableAt = 0;

export function getAgentRuntimeConfig() {
  const baseURL = (process.env.REQWISE_LLM_BASE_URL || 'http://127.0.0.1:11434/v1').replace(/\/+$/, '');
  const model = (process.env.REQWISE_LLM_MODEL || 'qwen3.6:27b').trim();
  const apiKey = (process.env.REQWISE_LLM_API_KEY || 'local-runtime').trim();
  const workspaceDir = resolve(process.env.REQWISE_WORKSPACE_DIR || process.cwd());
  const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0|host\.docker\.internal)(:\d+)?/i.test(baseURL);

  // Free tier defaults: ~4.2s gap (~14 RPM) + 4 retries. Set to 0 for local Ollama or paid tiers.
  const minRequestGapMs = Number(process.env.REQWISE_MIN_REQUEST_GAP_MS ?? (isLocal ? 0 : 4200));
  const maxRetries = Number(process.env.REQWISE_MAX_RETRIES ?? (isLocal ? 1 : 4));

  return {
    baseURL,
    model,
    apiKey,
    workspaceDir,
    isLocal,
    minRequestGapMs: Number.isFinite(minRequestGapMs) && minRequestGapMs >= 0 ? minRequestGapMs : 0,
    maxRetries: Number.isInteger(maxRetries) && maxRetries >= 0 ? maxRetries : 4
  };
}

export function getPublicAgentInfo() {
  const { baseURL, model, apiKey, workspaceDir, isLocal } = getAgentRuntimeConfig();
  return {
    name: 'ReqWise Agent',
    ready: Boolean(model && (isLocal || (apiKey && apiKey !== 'local-runtime'))),
    model,
    runtime: isLocal ? 'local' : 'cloud',
    endpointHost: (() => {
      try { return new URL(baseURL).host; } catch { return baseURL; }
    })(),
    workspaceDir,
    tools: ['list_files', 'read_file', 'search_code']
  };
}

export function createReqWiseModel({
  temperature = 0.2,
  maxTokens = DEFAULT_MAX_OUTPUT_TOKENS,
  timeout = 120_000,
  apiKey: apiKeyOverride
} = {}) {
  const { baseURL, model, apiKey, isLocal } = getAgentRuntimeConfig();
  const resolvedKey = (apiKeyOverride || apiKey || '').trim();

  if (!model) {
    throw new Error('REQWISE_LLM_MODEL is not configured in .env.');
  }
  if (!isLocal && (!resolvedKey || resolvedKey === 'local-runtime')) {
    throw new Error('REQWISE_LLM_API_KEY is required when using a cloud endpoint.');
  }

  return new ChatOpenAI({
    model,
    apiKey: resolvedKey,
    temperature,
    ...(Number.isInteger(maxTokens) ? { maxTokens } : {}),
    timeout,
    maxRetries: 0, // Retries and backoff are managed centrally by runWithRateLimit()
    streamUsage: false,
    configuration: { baseURL }
  });
}

function sleep(ms, signal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolvePromise, rejectPromise) => {
    if (signal?.aborted) {
      rejectPromise(signal.reason ?? new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      rejectPromise(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolvePromise();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function waitForTurn(minGapMs, signal) {
  let release;
  const previous = queueTail;
  queueTail = new Promise(resolvePromise => { release = resolvePromise; });

  try {
    await previous;
    signal?.throwIfAborted();
    const waitMs = Math.max(0, nextAvailableAt - Date.now());
    if (waitMs > 0) {
      await sleep(waitMs, signal);
    }
    signal?.throwIfAborted();
    nextAvailableAt = Date.now() + minGapMs;
  } finally {
    release();
  }
}

function getRetryAfterMs(error) {
  const raw =
    error?.headers?.get?.('retry-after') ??
    error?.headers?.['retry-after'] ??
    error?.response?.headers?.get?.('retry-after') ??
    error?.response?.headers?.['retry-after'];
  if (!raw) return 0;

  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;

  const targetDate = Date.parse(String(raw));
  return Number.isFinite(targetDate) ? Math.max(0, targetDate - Date.now()) : 0;
}

function isRetryableRateLimitError(error) {
  const status = error?.status ?? error?.statusCode ?? error?.response?.status;
  if (status === 429 || status === 503) return true;
  const msg = String(error?.message || '');
  return /\b429\b|rate[- ]?limit|resource_exhausted|quota|too many requests|overloaded/i.test(msg);
}

export async function runWithRateLimit(taskFn, signal) {
  const { minRequestGapMs, maxRetries } = getAgentRuntimeConfig();

  for (let attempt = 0; ; attempt++) {
    await waitForTurn(minRequestGapMs, signal);
    try {
      return await taskFn();
    } catch (error) {
      if (signal?.aborted) throw error;

      if (!isRetryableRateLimitError(error) || attempt >= maxRetries) {
        if (isRetryableRateLimitError(error)) {
          const wrapped = new Error(
            'Free-tier rate limit reached (HTTP 429) even after waiting. Wait 60 seconds and try again, or select fewer modules.'
          );
          wrapped.status = 429;
          throw wrapped;
        }
        throw error;
      }

      // Exponential backoff: ~5s, 10s, 20s, 35s (or provider's Retry-After if higher)
      const jitter = Math.floor(Math.random() * 1000);
      const backoffMs = Math.min(45_000, 5000 * 2 ** attempt) + jitter;
      const delayMs = Math.max(backoffMs, getRetryAfterMs(error));

      // Push the global cooldown forward so other queued teammates wait too
      nextAvailableAt = Math.max(nextAvailableAt, Date.now() + delayMs);
      console.warn(
        `[ReqWise Agent] Rate limit hit (attempt ${attempt + 1}/${maxRetries}). Pausing ${Math.round(delayMs / 1000)}s...`
      );
      await sleep(delayMs, signal);
    }
  }
}