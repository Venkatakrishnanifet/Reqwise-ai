import express from 'express';
import 'dotenv/config';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { BlueprintGenerationWorkflow } from './server/blueprint-generation.js';
import { invokeLangChainProvider } from './server/ai-provider.js';
import { getPublicAgentInfo } from './server/agent-runtime.js';
import { ReqWiseAgent } from './server/reqwise-agent.js';

const app = express();
const PORT = Number(process.env.AI_PROXY_PORT || 3000);
const HOST = process.env.AI_PROXY_HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
const TRUST_PROXY_HOPS = Number(process.env.AI_PROXY_TRUST_PROXY_HOPS || 0);
const APP_ORIGIN = process.env.REQWISE_APP_ORIGIN || 'http://localhost:4200';
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = Number(process.env.AI_PROXY_RATE_LIMIT || 30);
const GATEWAY_TOKEN = process.env.AI_PROXY_GATEWAY_TOKEN || '';

const requestCounts = new Map();
const generationStatuses = new Map();
const allowedOrigins = (process.env.AI_PROXY_ALLOWED_ORIGINS || APP_ORIGIN)
  .split(',').map(origin => origin.trim()).filter(Boolean);

const reqwiseAgent = new ReqWiseAgent();

if (process.env.NODE_ENV === 'production' && !process.env.AI_PROXY_ALLOWED_ORIGINS) {
  throw new Error('AI_PROXY_ALLOWED_ORIGINS must be configured in production.');
}
if (process.env.NODE_ENV === 'production' && GATEWAY_TOKEN.length < 32) {
  throw new Error('AI_PROXY_GATEWAY_TOKEN must be configured with at least 32 characters in production.');
}
if (!Number.isInteger(MAX_REQUESTS_PER_WINDOW) || MAX_REQUESTS_PER_WINDOW < 1) {
  throw new Error('AI_PROXY_RATE_LIMIT must be a positive integer.');
}
if (!Number.isInteger(TRUST_PROXY_HOPS) || TRUST_PROXY_HOPS < 0) {
  throw new Error('AI_PROXY_TRUST_PROXY_HOPS must be a non-negative integer.');
}

app.disable('x-powered-by');
app.disable('etag');
if (TRUST_PROXY_HOPS > 0) app.set('trust proxy', TRUST_PROXY_HOPS);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: '1mb', strict: true }));

app.use((req, res, next) => {
  const origin = req.get('origin');
  if (!origin) return next();
  if (!allowedOrigins.includes(origin)) {
    if (req.method === 'OPTIONS') return res.status(403).json({ error: 'Request origin is not allowed.' });
    return next();
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use('/api', (req, res, next) => {
  if (process.env.NODE_ENV !== 'production') return next();
  const supplied = Buffer.from(req.get('x-reqwise-gateway-token') || '');
  const expected = Buffer.from(GATEWAY_TOKEN);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return res.status(401).json({ error: 'ReqWise gateway authentication is required.' });
  }
  next();
});

function originAllowed(req, res) {
  const origin = req.get('origin');
  if ((origin && !allowedOrigins.includes(origin)) || (!origin && process.env.NODE_ENV === 'production')) {
    res.status(403).json({ error: 'Request origin is not allowed.' });
    return false;
  }
  return true;
}

function checkRateLimit(req, res, cost = 1) {
  const now = Date.now();
  const clientKey = req.ip || 'unknown';
  if (requestCounts.size > 10_000) {
    for (const [key, value] of requestCounts) {
      if (now - value.startedAt >= WINDOW_MS) requestCounts.delete(key);
    }
  }
  const current = requestCounts.get(clientKey);
  const bucket = !current || now - current.startedAt >= WINDOW_MS
    ? { startedAt: now, count: 0 }
    : current;
  bucket.count += cost;
  requestCounts.set(clientKey, bucket);
  if (bucket.count <= MAX_REQUESTS_PER_WINDOW) return true;
  res.status(429).json({ error: 'Too many agent requests. Please try again shortly.' });
  return false;
}

function validateMessages(messages) {
  return Array.isArray(messages) && messages.length >= 1 && messages.length <= 40 &&
    messages.every(message => message && ['system', 'user', 'assistant'].includes(message.role) &&
      typeof message.content === 'string' && message.content.length <= 100_000);
}

function sendAgentError(res, error, fallbackMessage = 'ReqWise Agent request failed.') {
  const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError' || error?.code === 'ETIMEDOUT';
  const httpStatus = timedOut
    ? 504
    : Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
      ? error.status
      : 502;
  return res.status(httpStatus).json({
    error: timedOut
      ? 'ReqWise Agent timed out.'
      : error instanceof Error && error.message
        ? error.message
        : fallbackMessage
  });
}

app.get('/health', (_req, res) => res.json({
  status: 'ok',
  nodeSystemCa: process.execArgv.includes('--use-system-ca'),
  agent: getPublicAgentInfo()
}));

app.get('/api/agent/status', (req, res) => {
  if (!originAllowed(req, res)) return;
  return res.json(getPublicAgentInfo());
});

app.post('/api/agent/copilot', async (req, res) => {
  if (!originAllowed(req, res) || !checkRateLimit(req, res)) return;
  const { prompt, blueprint, projectContext, inspectRepo = false } = req.body ?? {};
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 20_000) {
    return res.status(400).json({ error: 'A valid copilot prompt is required.' });
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort(new Error('Client cancelled copilot request.'));
  });

  try {
    const result = await reqwiseAgent.runCopilot(
      { prompt: prompt.trim(), blueprint, projectContext, inspectRepo: Boolean(inspectRepo) },
      controller.signal
    );
    return res.json(result);
  } catch (error) {
    if (controller.signal.aborted || res.destroyed) return;
    return sendAgentError(res, error, 'ReqWise Agent copilot failed.');
  }
});

app.post('/api/agent/analyze', async (req, res) => {
  if (!originAllowed(req, res) || !checkRateLimit(req, res)) return;
  const { requirement } = req.body ?? {};
  if (typeof requirement !== 'string' || !requirement.trim() || requirement.length > 80_000) {
    return res.status(400).json({ error: 'A valid requirement is required.' });
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort(new Error('Client cancelled analysis request.'));
  });

  try {
    const result = await reqwiseAgent.analyzeRequirement(requirement, controller.signal);
    return res.json(result);
  } catch (error) {
    if (controller.signal.aborted || res.destroyed) return;
    return sendAgentError(res, error, 'Requirement analysis failed.');
  }
});

app.post('/api/chat', async (req, res) => {
  if (req.body?.operation === 'blueprint') return handleBlueprintRequest(req, res);
  if (!originAllowed(req, res) || !checkRateLimit(req, res)) return;
  const { messages } = req.body ?? {};
  if (!validateMessages(messages)) return res.status(400).json({ error: 'Invalid chat messages.' });

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort(new Error('Client cancelled chat request.'));
  });

  try {
    const result = await invokeLangChainProvider({
      messages: messages.map(({ role, content }) => ({ role, content })),
      signal: controller.signal
    });
    return res.json(result);
  } catch (error) {
    if (controller.signal.aborted || res.destroyed) return;
    return sendAgentError(res, error);
  }
});

async function handleBlueprintRequest(req, res) {
  if (!originAllowed(req, res)) return;
  const {
    mode, projectName, requirement, context, selectedModules, requestId, inspectRepo = false
  } = req.body ?? {};

  if (requestId !== undefined && (typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/i.test(requestId))) {
    return res.status(400).json({ error: 'Invalid generation request ID.' });
  }
  if (!['business', 'developer', 'tester'].includes(mode)) {
    return res.status(400).json({ error: 'Invalid blueprint mode.' });
  }
  if (typeof projectName !== 'string' || projectName.length > 300 ||
      typeof requirement !== 'string' || !requirement.trim() || requirement.length > 80_000 ||
      !context || typeof context !== 'object' || Array.isArray(context) ||
      (context.workType !== undefined && !['new', 'existing'].includes(context.workType)) ||
      (context.existingSystemOverview !== undefined && (typeof context.existingSystemOverview !== 'string' || context.existingSystemOverview.length > 20_000)) ||
      (context.existingComponents !== undefined && (typeof context.existingComponents !== 'string' || context.existingComponents.length > 12_000)) ||
      (context.changeConstraints !== undefined && (typeof context.changeConstraints !== 'string' || context.changeConstraints.length > 8_000)) ||
      !Array.isArray(selectedModules) || selectedModules.length < 1 || selectedModules.length > 30 ||
      !selectedModules.every(item => typeof item === 'string' && item.length <= 80)) {
    return res.status(400).json({ error: 'Invalid blueprint request.' });
  }
  if (!checkRateLimit(req, res, Math.min(14, Math.ceil(selectedModules.length / 2) + 2))) return;

  let modelCalls = 0;
  const generationId = requestId || randomUUID();
  const controller = new AbortController();
  const status = {
    total: selectedModules.length,
    completed: [],
    current: [],
    failed: [],
    phase: 'Preparing requests',
    updatedAt: Date.now()
  };

  generationStatuses.set(generationId, status);
  for (const [id, saved] of generationStatuses) {
    if (Date.now() - saved.updatedAt > 30 * 60_000) generationStatuses.delete(id);
  }
  res.on('close', () => {
    if (!res.writableEnded) controller.abort(new Error('Client cancelled generation.'));
  });

  try {
    const enrichedContext = { ...context };
    const shouldInspectWorkspace =
      enrichedContext.workType === 'existing' &&
      (Boolean(inspectRepo) || !enrichedContext.existingSystemOverview?.trim());

    if (shouldInspectWorkspace) {
      status.phase = 'Inspecting workspace repository';
      status.updatedAt = Date.now();
      const discovered = await reqwiseAgent.inspectWorkspaceForContext(requirement, controller.signal);
      if (!enrichedContext.existingSystemOverview?.trim()) {
        enrichedContext.existingSystemOverview = discovered.existingSystemOverview || 'Workspace inspected by ReqWise Agent.';
      }
      if (!enrichedContext.existingComponents?.trim() && discovered.existingComponents) {
        enrichedContext.existingComponents = discovered.existingComponents;
      }
    }

    const workflow = new BlueprintGenerationWorkflow(async (prompt, signal) => {
      modelCalls++;
      if (modelCalls > 24) throw new Error('Blueprint generation exceeded the per-request completion limit.');
      const result = await invokeLangChainProvider({
        messages: [
          {
            role: 'system',
            content: 'You are ReqWise Agent, a specialist for Business Analysis, Software Architecture & Development, and QA Testing. Follow the role and output schema specified in the user request. Return only valid JSON.'
          },
          { role: 'user', content: prompt }
        ],
        mode,
        signal
      });
      return JSON.parse(result.choices[0].message.content);
    });

    const result = await workflow.generateBlueprint(mode, projectName, requirement, enrichedContext, selectedModules, {
      signal: controller.signal,
      onProgress: progress => {
        Object.assign(status, progress, { updatedAt: Date.now() });
      }
    });

    generationStatuses.delete(generationId);
    return res.json(result);
  } catch (error) {
    if (controller.signal.aborted || res.destroyed) {
      status.phase = 'Cancelled';
      status.current = [];
      status.updatedAt = Date.now();
      return;
    }
    generationStatuses.delete(generationId);
    return sendAgentError(res, error);
  }
}

app.get('/api/generation/:id', (req, res) => {
  if (!originAllowed(req, res)) return;
  const status = generationStatuses.get(req.params.id);
  if (!status) return res.status(404).json({ error: 'Generation status not found.' });
  return res.json({
    total: status.total,
    completed: status.completed,
    current: status.current,
    failed: status.failed,
    phase: status.phase,
    updatedAt: status.updatedAt
  });
});

app.post('/api/blueprint', handleBlueprintRequest);

app.listen(PORT, HOST, () => {
  const info = getPublicAgentInfo();
  console.log(`ReqWise Agent server listening at ${HOST}:${PORT} (model: ${info.model}, runtime: ${info.runtime}, workspace: ${info.workspaceDir})`);
});