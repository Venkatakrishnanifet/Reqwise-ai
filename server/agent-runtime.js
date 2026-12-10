import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { ChatOpenAI } from '@langchain/openai';
import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import { dirname } from 'node:path';

export const DEFAULT_MAX_OUTPUT_TOKENS = 16_384;

const requestKeyStore = new AsyncLocalStorage();
const activeModelStore = new AsyncLocalStorage();
const rateLimitBuckets = new Map();
const modelCooldowns = new Map();
const thoughtSignatureCache = new Map();
const MAX_THOUGHT_SIGNATURES = 500;

export function runWithRequestApiKey(apiKey, fn) {
  const clean = typeof apiKey === 'string' ? apiKey.trim().slice(0, 256) : '';
  return requestKeyStore.run(clean || null, fn);
}

function resolveWorkspaceDir(rawPath) {
  const resolved = resolve(rawPath || process.cwd());
  try {
    if (statSync(resolved).isFile()) return dirname(resolved);
  } catch {
    // Keep resolved path as-is if it cannot be inspected yet
  }
  return resolved;
}

export function getAgentRuntimeConfig() {
  const baseURL = (process.env.REQWISE_LLM_BASE_URL || 'http://127.0.0.1:11434/v1').replace(/\/+$/, '');
  const model = (process.env.REQWISE_LLM_MODEL || 'qwen3.6:27b').trim();
  const fallbackModels = [...new Set(
    String(process.env.REQWISE_LLM_FALLBACK_MODELS || '')
      .split(',')
      .map(m => m.trim())
      .filter(m => m && m !== model)
  )];
  const apiKey = (process.env.REQWISE_LLM_API_KEY || 'local-runtime').trim();
  const workspaceDir = resolveWorkspaceDir(process.env.REQWISE_WORKSPACE_DIR) || process.cwd();
  const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0|host\.docker\.internal)(:\d+)?/i.test(baseURL);

  const minRequestGapMs = Number(process.env.REQWISE_MIN_REQUEST_GAP_MS ?? (isLocal ? 0 : 4200));
  const maxRetries = Number(process.env.REQWISE_MAX_RETRIES ?? (isLocal ? 1 : 4));
  const fallbackAfterRetries = Number(process.env.REQWISE_FALLBACK_AFTER_RETRIES ?? 1);

  return {
    baseURL,
    model,
    fallbackModels,
    apiKey,
    workspaceDir,
    isLocal,
    minRequestGapMs: Number.isFinite(minRequestGapMs) && minRequestGapMs >= 0 ? minRequestGapMs : 0,
    maxRetries: Number.isInteger(maxRetries) && maxRetries >= 0 ? maxRetries : 4,
    fallbackAfterRetries: Number.isInteger(fallbackAfterRetries) && fallbackAfterRetries >= 0 ? fallbackAfterRetries : 1
  };
}

export function getEffectiveApiKey(apiKeyOverride) {
  const { apiKey } = getAgentRuntimeConfig();
  return (apiKeyOverride || requestKeyStore.getStore() || apiKey || '').trim();
}

export function getPublicAgentInfo() {
  const { baseURL, model, fallbackModels, apiKey, workspaceDir, isLocal } = getAgentRuntimeConfig();
  return {
    name: 'ReqWise Agent',
    ready: Boolean(model && (isLocal || (apiKey && apiKey !== 'local-runtime'))),
    model,
    fallbackModels,
    runtime: isLocal ? 'local' : 'cloud',
    endpointHost: (() => {
      try { return new URL(baseURL).host; } catch { return baseURL; }
    })(),
    workspaceDir,
    tools: ['list_files', 'read_file', 'search_code']
  };
}

function cacheThoughtSignature(toolCallId, extraContent) {
  if (!toolCallId || !extraContent) return;
  if (thoughtSignatureCache.size >= MAX_THOUGHT_SIGNATURES) {
    const oldestKey = thoughtSignatureCache.keys().next().value;
    thoughtSignatureCache.delete(oldestKey);
  }
  thoughtSignatureCache.set(toolCallId, extraContent);
}

function extractSignaturesFromPayload(data, indexToId = null) {
  for (const choice of data?.choices ?? []) {
    const toolCalls = choice?.message?.tool_calls ?? choice?.delta?.tool_calls ?? [];
    for (const tc of toolCalls) {
      if (indexToId && tc?.id && tc?.index !== undefined) {
        indexToId.set(tc.index, tc.id);
      }
      const id = tc?.id || (indexToId && tc?.index !== undefined ? indexToId.get(tc.index) : null);
      if (id && tc?.extra_content) {
        cacheThoughtSignature(id, tc.extra_content);
      }
    }
  }
}

function createReqWiseFetch({ enableThoughtSignatures = false } = {}) {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    const activeModel = activeModelStore.getStore();
    let nextInit = init;

    if (url.includes('/chat/completions') && typeof init?.body === 'string') {
      try {
        const body = JSON.parse(init.body);
        let mutated = false;

        // Swap to the active fallback model if runWithRateLimit() failed over
        if (activeModel && body.model !== activeModel) {
          body.model = activeModel;
          mutated = true;
        }

        // Re-attach Gemini 3+ thought_signatures onto assistant tool_calls
        if (enableThoughtSignatures && Array.isArray(body?.messages)) {
          for (const msg of body.messages) {
            if (msg?.role !== 'assistant' || !Array.isArray(msg.tool_calls) || msg.tool_calls.length === 0) {
              continue;
            }
            let hasSignature = false;
            for (const tc of msg.tool_calls) {
              if (tc?.extra_content?.google?.thought_signature) {
                hasSignature = true;
                continue;
              }
              const cached = tc?.id ? thoughtSignatureCache.get(tc.id) : null;
              if (cached) {
                tc.extra_content = cached;
                hasSignature = true;
                mutated = true;
              }
            }
            if (!hasSignature) {
              msg.tool_calls[0].extra_content = {
                google: { thought_signature: 'skip_thought_signature_validator' }
              };
              mutated = true;
            }
          }
        }

        if (mutated) {
          const headers = new Headers(init.headers);
          headers.delete('content-length');
          nextInit = { ...init, headers, body: JSON.stringify(body) };
        }
      } catch {
        // Leave non-JSON bodies untouched
      }
    }

    const response = await globalThis.fetch(input, nextInit);
    if (!response.ok || !enableThoughtSignatures) return response;

    const contentType = response.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      try {
        const data = await response.clone().json();
        extractSignaturesFromPayload(data);
      } catch {
        // Ignore parse failures
      }
      return response;
    }

    if (contentType.includes('text/event-stream') && response.body) {
      const decoder = new TextDecoder();
      const indexToId = new Map();
      let buffer = '';

      const tapStream = new TransformStream({
        transform(chunk, controller) {
          buffer += decoder.decode(chunk, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (!raw || raw === '[DONE]') continue;
            try {
              extractSignaturesFromPayload(JSON.parse(raw), indexToId);
            } catch {
              // Ignore partial/non-JSON frames
            }
          }
          controller.enqueue(chunk);
        }
      });

      return new Response(response.body.pipeThrough(tapStream), {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
      });
    }

    return response;
  };
}

export function createReqWiseModel({
  temperature = 0.2,
  maxTokens = DEFAULT_MAX_OUTPUT_TOKENS,
  timeout = 120_000,
  apiKey: apiKeyOverride,
  model: modelOverride
} = {}) {
  const { baseURL, model, fallbackModels, isLocal } = getAgentRuntimeConfig();
  const resolvedModel = (modelOverride || activeModelStore.getStore() || model || '').trim();
  const resolvedKey = getEffectiveApiKey(apiKeyOverride);

  if (!resolvedModel) {
    throw new Error('REQWISE_LLM_MODEL is not configured in .env.');
  }
  if (!isLocal && (!resolvedKey || resolvedKey === 'local-runtime')) {
    throw new Error('REQWISE_LLM_API_KEY is required when using a cloud endpoint.');
  }

  const isGeminiOpenAiCompat = /generativelanguage\.googleapis\.com/i.test(baseURL);
  const needsCustomFetch = isGeminiOpenAiCompat || fallbackModels.length > 0;

  return new ChatOpenAI({
    model: resolvedModel,
    apiKey: resolvedKey,
    temperature,
    ...(Number.isInteger(maxTokens) ? { maxTokens } : {}),
    timeout,
    maxRetries: 0, // Retries, backoff, and model fallback are managed centrally by runWithRateLimit()
    streamUsage: false,
    configuration: {
      baseURL,
      ...(needsCustomFetch
        ? { fetch: createReqWiseFetch({ enableThoughtSignatures: isGeminiOpenAiCompat }) }
        : {})
    }
  });
}

function getApiKeyId(apiKey) {
  return apiKey
    ? createHash('sha256').update(apiKey).digest('hex').slice(0, 16)
    : 'default';
}

function getRateLimitBucket(keyId, modelName) {
  const bucketId = `${keyId}:${modelName}`;
  if (!rateLimitBuckets.has(bucketId)) {
    if (rateLimitBuckets.size > 200) {
      const oldestKey = rateLimitBuckets.keys().next().value;
      rateLimitBuckets.delete(oldestKey);
    }
    rateLimitBuckets.set(bucketId, { queueTail: Promise.resolve(), nextAvailableAt: 0 });
  }
  return rateLimitBuckets.get(bucketId);
}

function setModelCooldown(keyId, modelName, durationMs) {
  const bucketId = `${keyId}:${modelName}`;
  if (modelCooldowns.size > 200) {
    const oldestKey = modelCooldowns.keys().next().value;
    modelCooldowns.delete(oldestKey);
  }
  modelCooldowns.set(bucketId, Date.now() + durationMs);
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

async function waitForTurn(bucket, minGapMs, signal) {
  let release;
  const previous = bucket.queueTail;
  bucket.queueTail = new Promise(resolvePromise => { release = resolvePromise; });

  try {
    await previous;
    signal?.throwIfAborted();
    const waitMs = Math.max(0, bucket.nextAvailableAt - Date.now());
    if (waitMs > 0) {
      await sleep(waitMs, signal);
    }
    signal?.throwIfAborted();
    bucket.nextAvailableAt = Date.now() + minGapMs;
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

function getErrorStatus(error) {
  return error?.status ?? error?.statusCode ?? error?.response?.status ?? 'unknown';
}

function isDailyQuotaExhausted(error) {
  const msg = String(error?.message || '');
  return /perday|daily|limit:\s*0\b/i.test(msg);
}

function isModelUnavailableError(error) {
  const status = getErrorStatus(error);
  const msg = String(error?.message || '');
  return status === 404 || /model.*not found|not supported for generatecontent/i.test(msg);
}

function isRetryableRateLimitError(error) {
  const status = getErrorStatus(error);
  if (status === 429 || status === 503) return true;
  const msg = String(error?.message || '');
  return /\b429\b|rate[- ]?limit|resource_exhausted|quota|too many requests|overloaded/i.test(msg);
}

export async function runWithRateLimit(taskFn, signal, apiKeyOverride) {
  const {
    model: primaryModel,
    fallbackModels,
    minRequestGapMs,
    maxRetries,
    fallbackAfterRetries
  } = getAgentRuntimeConfig();

  const keyId = getApiKeyId(getEffectiveApiKey(apiKeyOverride));
  const candidates = [primaryModel, ...fallbackModels].filter(Boolean);
  const now = Date.now();

  const available = candidates.filter(m => (modelCooldowns.get(`${keyId}:${m}`) ?? 0) <= now);
  const orderedCandidates = available.length
    ? available
    : [...candidates].sort(
        (a, b) => (modelCooldowns.get(`${keyId}:${a}`) ?? 0) - (modelCooldowns.get(`${keyId}:${b}`) ?? 0)
      );

  const attemptedModels = [];

  for (let i = 0; i < orderedCandidates.length; i++) {
    const candidateModel = orderedCandidates[i];
    const hasMoreCandidates = i < orderedCandidates.length - 1;
    const allowedRetries = hasMoreCandidates ? Math.min(maxRetries, fallbackAfterRetries) : maxRetries;
    const bucket = getRateLimitBucket(keyId, candidateModel);

    attemptedModels.push(candidateModel);

    if (i === 0 && candidateModel !== primaryModel) {
      console.info(
        `[ReqWise Agent] Primary model "${primaryModel}" is in cooldown; using fallback "${candidateModel}".`
      );
    }

    for (let attempt = 0; ; attempt++) {
      await waitForTurn(bucket, minRequestGapMs, signal);
      try {
        const result = await activeModelStore.run(candidateModel, () => taskFn(candidateModel));
        if (candidateModel !== primaryModel) {
          console.info(`[ReqWise Agent] Request succeeded using fallback model "${candidateModel}".`);
        }
        return result;
      } catch (error) {
        if (signal?.aborted) throw error;

        const status = getErrorStatus(error);
        const detail = String(error?.message || '').slice(0, 240);

        // Daily quota or unavailable model -> cooldown 15 min & fail over immediately
        if (isDailyQuotaExhausted(error) || isModelUnavailableError(error)) {
          setModelCooldown(keyId, candidateModel, 15 * 60_000);
          if (hasMoreCandidates) {
            console.warn(
              `[ReqWise Agent] "${candidateModel}" quota/availability error (HTTP ${status}). Falling back to "${orderedCandidates[i + 1]}"...`
            );
            break;
          }
          console.error(`[ReqWise Agent] All models exhausted (${attemptedModels.join(' -> ')}): ${detail}`);
          const wrapped = new Error(
            `Gemini quota/availability exhausted across [${attemptedModels.join(', ')}] (HTTP ${status}): ${detail}`
          );
          wrapped.status = isDailyQuotaExhausted(error) ? 429 : (typeof status === 'number' ? status : 503);
          throw wrapped;
        }

        // Transient RPM 429 / 503 -> retry up to allowedRetries, then fail over
        if (!isRetryableRateLimitError(error)) {
          throw error;
        }

        if (attempt >= allowedRetries) {
          setModelCooldown(keyId, candidateModel, 60_000);
          if (hasMoreCandidates) {
            console.warn(
              `[ReqWise Agent] "${candidateModel}" throttled (HTTP ${status}). Switching to fallback "${orderedCandidates[i + 1]}"...`
            );
            break;
          }
          console.error(`[ReqWise Agent] Rate limit exhausted across [${attemptedModels.join(' -> ')}]: ${detail}`);
          const wrapped = new Error(
            `Rate limit reached across [${attemptedModels.join(', ')}] (HTTP ${status}). Wait 60s or add a personal Gemini key.`
          );
          wrapped.status = 429;
          throw wrapped;
        }

        const jitter = Math.floor(Math.random() * 1000);
        const backoffMs = Math.min(45_000, 5000 * 2 ** attempt) + jitter;
        const delayMs = Math.max(backoffMs, getRetryAfterMs(error));

        bucket.nextAvailableAt = Math.max(bucket.nextAvailableAt, Date.now() + delayMs);
        console.warn(
          `[ReqWise Agent] "${candidateModel}" HTTP ${status} (attempt ${attempt + 1}/${allowedRetries}). Pausing ${Math.round(delayMs / 1000)}s — ${detail}`
        );
        await sleep(delayMs, signal);
      }
    }
  }
}