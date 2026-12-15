import express, { type Request, type Response } from 'express';
import type { BifrostCrossingReceipt } from '../src/types/controlPlane';
import { formatApiError, getDefaultAi } from './geminiClients';
import type { GodotBridgeEventType } from './godotWsBridge';

export type UniversalProviderId =
  | 'auto'
  | 'gemini'
  | 'hermes'
  | 'openai'
  | 'anthropic'
  | 'openrouter'
  | 'groq'
  | 'deepseek'
  | 'ollama'
  | 'custom';

export type BifrostRouteAdapter = 'omni-router' | '9router' | 'bitrouter' | 'atlas-inference';

export interface BifrostCrossingEval {
  allowed: boolean;
  statusCode: 200 | 403;
  reason: string;
  failedGates: string[];
  receipt: BifrostCrossingReceipt;
}

export interface UniversalLlmRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
  emitGodotEvent?: (
    type: GodotBridgeEventType,
    source: string,
    payload?: Record<string, unknown>
  ) => unknown;
  evaluateBifrostCrossing: (input: {
    realm?: string;
    providerId?: string;
    transport?: string;
    intentSummary: string;
    payloadPreview?: string;
    actor?: string;
  }) => BifrostCrossingEval;
  getBifrostReady: () => boolean;
}

interface ProviderRuntimeConfig {
  id: Exclude<UniversalProviderId, 'auto'>;
  label: string;
  protocol: 'gemini-interactions' | 'openai-compatible' | 'anthropic-messages' | 'ollama-local';
  routeAdapter: BifrostRouteAdapter;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  curatedModels: string[];
  envKeys: string[];
  allowLoopback: boolean;
}

const MODEL_NAME_RE = /^[\w./:@-]{1,140}$/;

function isSafeProviderUrl(rawUrl: string, allowLoopback = false): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (host.startsWith('169.254.') || host === 'metadata.google.internal' || host === 'metadata') {
      return false;
    }
    if (!allowLoopback) {
      if (host === 'localhost' || host === '0.0.0.0' || host === '::1' || host.startsWith('127.')) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

function maskBaseUrlHost(rawUrl: string): string {
  if (!rawUrl) return 'unconfigured';
  if (rawUrl === 'google-genai-sdk') return 'generativelanguage.googleapis.com';
  try {
    const u = new URL(rawUrl);
    return u.host;
  } catch {
    return 'invalid-url';
  }
}

function buildProviderConfigs(): ProviderRuntimeConfig[] {
  return [
    {
      id: 'gemini',
      label: 'Google Gemini',
      protocol: 'gemini-interactions',
      routeAdapter: 'omni-router',
      baseUrl: 'google-genai-sdk',
      apiKey: (process.env.GEMINI_API_KEY || '').trim(),
      defaultModel: 'gemini-4-hydrogen',
      curatedModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
      envKeys: ['GEMINI_API_KEY'],
      allowLoopback: false
    },
    {
      id: 'hermes',
      label: 'HermesAgent VPS',
      protocol: 'openai-compatible',
      routeAdapter: 'bitrouter',
      baseUrl: (process.env.HERMES_API_BASE_URL || 'http://162.35.107.134/api').trim().replace(/\/+$/, ''),
      apiKey: (process.env.HERMES_API_BEARER_KEY || '').trim(),
      defaultModel: (process.env.HERMES_DEFAULT_MODEL || 'hermes-agent').trim(),
      curatedModels: [
        (process.env.HERMES_DEFAULT_MODEL || 'hermes-agent').trim(),
        'nousresearch/hermes-3-llama-3.1-70b'
      ],
      envKeys: ['HERMES_API_BASE_URL', 'HERMES_API_BEARER_KEY'],
      allowLoopback: false
    },
    {
      id: 'openai',
      label: 'OpenAI',
      protocol: 'openai-compatible',
      routeAdapter: '9router',
      baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      apiKey: (process.env.OPENAI_API_KEY || '').trim(),
      defaultModel: 'gpt-4.1-mini',
      curatedModels: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'o4-mini'],
      envKeys: ['OPENAI_API_KEY', 'OPENAI_BASE_URL'],
      allowLoopback: false
    },
    {
      id: 'anthropic',
      label: 'Anthropic Claude',
      protocol: 'anthropic-messages',
      routeAdapter: 'atlas-inference',
      baseUrl: (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1').trim().replace(/\/+$/, ''),
      apiKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
      defaultModel: 'claude-sonnet-4-20250514',
      curatedModels: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
      envKeys: ['ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL'],
      allowLoopback: false
    },
    {
      id: 'openrouter',
      label: 'OpenRouter',
      protocol: 'openai-compatible',
      routeAdapter: '9router',
      baseUrl: (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').trim().replace(/\/+$/, ''),
      apiKey: (process.env.OPENROUTER_API_KEY || '').trim(),
      defaultModel: 'anthropic/claude-sonnet-4',
      curatedModels: [
        'anthropic/claude-sonnet-4',
        'openai/gpt-4.1-mini',
        'google/gemini-2.5-flash',
        'meta-llama/llama-3.3-70b-instruct',
        'deepseek/deepseek-r1'
      ],
      envKeys: ['OPENROUTER_API_KEY'],
      allowLoopback: false
    },
    {
      id: 'groq',
      label: 'Groq LPU',
      protocol: 'openai-compatible',
      routeAdapter: 'bitrouter',
      baseUrl: (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').trim().replace(/\/+$/, ''),
      apiKey: (process.env.GROQ_API_KEY || '').trim(),
      defaultModel: 'llama-3.3-70b-versatile',
      curatedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen-qwq-32b'],
      envKeys: ['GROQ_API_KEY'],
      allowLoopback: false
    },
    {
      id: 'deepseek',
      label: 'DeepSeek',
      protocol: 'openai-compatible',
      routeAdapter: 'bitrouter',
      baseUrl: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').trim().replace(/\/+$/, ''),
      apiKey: (process.env.DEEPSEEK_API_KEY || '').trim(),
      defaultModel: 'deepseek-chat',
      curatedModels: ['deepseek-chat', 'deepseek-reasoner'],
      envKeys: ['DEEPSEEK_API_KEY'],
      allowLoopback: false
    },
    {
      id: 'ollama',
      label: 'Ollama Local',
      protocol: 'ollama-local',
      routeAdapter: 'bitrouter',
      baseUrl: (process.env.OLLAMA_BASE_URL || '').trim().replace(/\/+$/, ''),
      apiKey: '',
      defaultModel: (process.env.OLLAMA_DEFAULT_MODEL || 'llama3.2').trim(),
      curatedModels: [(process.env.OLLAMA_DEFAULT_MODEL || 'llama3.2').trim(), 'qwen2.5:14b', 'mistral'],
      envKeys: ['OLLAMA_BASE_URL', 'OLLAMA_DEFAULT_MODEL'],
      allowLoopback: true
    },
    {
      id: 'custom',
      label: 'Custom OpenAI Endpoint',
      protocol: 'openai-compatible',
      routeAdapter: 'omni-router',
      baseUrl: (process.env.CUSTOM_LLM_BASE_URL || '').trim().replace(/\/+$/, ''),
      apiKey: (process.env.CUSTOM_LLM_API_KEY || '').trim(),
      defaultModel: (process.env.CUSTOM_LLM_MODEL || 'default-model').trim(),
      curatedModels: [(process.env.CUSTOM_LLM_MODEL || 'default-model').trim()],
      envKeys: ['CUSTOM_LLM_BASE_URL', 'CUSTOM_LLM_API_KEY', 'CUSTOM_LLM_MODEL'],
      allowLoopback: false
    }
  ];
}

function isProviderConfigured(cfg: ProviderRuntimeConfig): boolean {
  if (cfg.id === 'gemini') return Boolean(cfg.apiKey);
  if (cfg.id === 'hermes') return isSafeProviderUrl(cfg.baseUrl, false) && Boolean(cfg.apiKey);
  if (cfg.id === 'ollama') return Boolean(cfg.baseUrl) && isSafeProviderUrl(cfg.baseUrl, true);
  if (cfg.id === 'custom') return Boolean(cfg.baseUrl) && isSafeProviderUrl(cfg.baseUrl, false);
  return Boolean(cfg.apiKey) && isSafeProviderUrl(cfg.baseUrl, false);
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function extractModelsFromResponse(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string } | string>;
  };
  const out: string[] = [];
  if (Array.isArray(obj.data)) {
    for (const item of obj.data) {
      if (item && typeof item.id === 'string' && item.id.trim()) out.push(item.id.trim());
    }
  }
  if (Array.isArray(obj.models)) {
    for (const item of obj.models) {
      if (typeof item === 'string' && item.trim()) out.push(item.trim());
      else if (item && typeof item === 'object') {
        const name = item.id || item.name;
        if (typeof name === 'string' && name.trim()) out.push(name.trim());
      }
    }
  }
  return Array.from(new Set(out)).slice(0, 32);
}

async function probeSingleProvider(cfg: ProviderRuntimeConfig) {
  const configured = isProviderConfigured(cfg);
  const baseInfo = {
    id: cfg.id,
    label: cfg.label,
    protocol: cfg.protocol,
    routeAdapter: cfg.routeAdapter,
    configured,
    defaultModel: cfg.defaultModel,
    models: cfg.curatedModels,
    baseUrlHost: maskBaseUrlHost(cfg.baseUrl),
    envKeys: cfg.envKeys
  };

  if (cfg.id === 'gemini') {
    return {
      ...baseInfo,
      reachable: configured,
      latencyMs: configured ? 4 : 0,
      guidance: configured
        ? 'Gemini Interactions API live with server-side free-tier key.'
        : 'Set GEMINI_API_KEY in server Secrets.'
    };
  }

  if (!configured) {
    return {
      ...baseInfo,
      reachable: false,
      latencyMs: 0,
      guidance:
        cfg.id === 'hermes'
          ? 'Set HERMES_API_BEARER_KEY in server Secrets to authenticate your Ubuntu 26.04 VPS gateway.'
          : `Set ${cfg.envKeys.join(' / ')} in server Secrets to activate ${cfg.label}.`
    };
  }

  const probeUrl =
    cfg.id === 'ollama'
      ? `${cfg.baseUrl}/api/tags`
      : cfg.id === 'anthropic'
        ? `${cfg.baseUrl}/models`
        : `${cfg.baseUrl}/models`;

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (cfg.id === 'anthropic') {
    headers['x-api-key'] = cfg.apiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }

  const started = Date.now();
  try {
    const resp = await fetchWithTimeout(probeUrl, { method: 'GET', headers }, 3500);
    const latencyMs = Date.now() - started;
    if (resp.ok) {
      const json = await resp.json().catch(() => null);
      const discovered = extractModelsFromResponse(json);
      const merged = Array.from(new Set([...discovered, ...cfg.curatedModels])).filter(Boolean);
      return {
        ...baseInfo,
        reachable: true,
        latencyMs,
        defaultModel: discovered[0] || cfg.defaultModel,
        models: merged,
        guidance: `${cfg.label} connected (${latencyMs}ms).`
      };
    }
    return {
      ...baseInfo,
      reachable: resp.status === 401 || resp.status === 403 ? false : resp.status < 500,
      latencyMs,
      guidance:
        resp.status === 401 || resp.status === 403
          ? `${cfg.label} rejected credentials (HTTP ${resp.status}). Update server Secrets.`
          : `${cfg.label} responded HTTP ${resp.status}.`
    };
  } catch (err) {
    return {
      ...baseInfo,
      reachable: false,
      latencyMs: Date.now() - started,
      guidance: err instanceof Error ? err.message : `${cfg.label} probe timed out`
    };
  }
}

export function createUniversalLlmRouter(deps: UniversalLlmRouterDeps) {
  const router = express.Router();
  router.use(express.json({ limit: '4mb' }));

  router.get('/api/llm/providers', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const shouldProbe = req.query.probe === '1' || req.query.probe === 'true';
    const configs = buildProviderConfigs();

    const items = await Promise.all(
      configs.map(async (cfg) => {
        const configured = isProviderConfigured(cfg);
        if (shouldProbe && (configured || cfg.id === 'hermes')) {
          return probeSingleProvider(cfg);
        }
        return {
          id: cfg.id,
          label: cfg.label,
          protocol: cfg.protocol,
          routeAdapter: cfg.routeAdapter,
          configured,
          reachable: cfg.id === 'gemini' ? configured : null,
          defaultModel: cfg.defaultModel,
          models: cfg.curatedModels,
          baseUrlHost: maskBaseUrlHost(cfg.baseUrl),
          envKeys: cfg.envKeys,
          latencyMs: 0,
          guidance: configured
            ? `${cfg.label} configured via server Secrets.`
            : `Set ${cfg.envKeys.join(' / ')} in server Secrets to enable.`
        };
      })
    );

    const activeConfiguredCount = items.filter((p) => p.configured).length;
    res.json({
      ok: true,
      bifrostReady: deps.getBifrostReady(),
      defaultProvider: 'gemini',
      activeConfiguredCount,
      autoStrategy: {
        id: 'auto',
        label: 'Bifrost Omni-Router (Auto Failover)',
        routeAdapter: 'omni-router',
        configured: activeConfiguredCount > 0,
        priorityOrder: items.filter((p) => p.configured).map((p) => p.id)
      },
      providers: items,
      checkedAt: new Date().toISOString()
    });
  });

  router.post('/api/llm/probe', async (req: Request, res: Response) => {
    const providerId = String(req.body?.providerId || 'all').trim().toLowerCase();
    const configs = buildProviderConfigs();
    const targets = providerId === 'all' ? configs : configs.filter((c) => c.id === providerId);
    if (targets.length === 0) {
      res.status(400).json({ ok: false, error: `Unknown provider '${providerId}'.` });
      return;
    }
    const results = await Promise.all(targets.map((c) => probeSingleProvider(c)));
    res.json({ ok: true, results, checkedAt: new Date().toISOString() });
  });

  router.post('/api/llm/chat', async (req: Request, res: Response) => {
    const body = req.body || {};
    const requestedProvider = String(body.providerId || 'gemini').trim().toLowerCase() as UniversalProviderId;
    const requestedModel = String(body.modelId || '').trim();
    const routeAdapterRaw = String(body.routeAdapter || 'omni-router').trim();
    const routeAdapter: BifrostRouteAdapter = ['omni-router', '9router', 'bitrouter', 'atlas-inference'].includes(
      routeAdapterRaw
    )
      ? (routeAdapterRaw as BifrostRouteAdapter)
      : 'omni-router';

    const mageName = String(body.mageName || 'Lady Mnemosyne').slice(0, 80);
    const layerFocus = String(body.layerFocus || 'L4 Reasoning Layer').slice(0, 80);
    const systemPrompt = String(
      body.systemInstruction ||
        'You are a sovereign Council Mage inside Camelot-OS World Tree. Respond clearly with structured Markdown.'
    ).slice(0, 2600);
    const notebookContext = String(body.notebookContext || '').trim().slice(0, 6500);
    const memoryContext = String(body.memoryContext || '').trim().slice(0, 2400);
    const message = String(body.message || '').trim().slice(0, 8000);
    const temperature = Math.max(0, Math.min(2, Number(body.temperature ?? 0.4) || 0.4));
    const rawHistory = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      res.status(400).json({ ok: false, error: 'Enter a prompt to route through Universal LLM.' });
      return;
    }

    // Enforce Heimdall 5-Gate Bifrost Boundary before invoking any upstream LLM
    const gateEval = deps.evaluateBifrostCrossing({
      realm: 'universal-llm',
      providerId: requestedProvider,
      transport: routeAdapter,
      intentSummary: `Council (${mageName}) -> ${requestedProvider}${requestedModel ? `/${requestedModel}` : ''}`,
      payloadPreview: message,
      actor: 'BIFROST_OMNI_ROUTER'
    });

    if (!gateEval.allowed) {
      res.status(403).json({
        ok: false,
        error: gateEval.reason,
        failedGates: gateEval.failedGates,
        receipt: gateEval.receipt
      });
      return;
    }

    const configs = buildProviderConfigs();
    let candidateProviders: ProviderRuntimeConfig[] = [];
    if (requestedProvider === 'auto') {
      candidateProviders = configs.filter((c) => isProviderConfigured(c));
    } else {
      const target = configs.find((c) => c.id === requestedProvider);
      if (!target) {
        res.status(400).json({ ok: false, error: `Unsupported Universal LLM provider '${requestedProvider}'.` });
        return;
      }
      if (!isProviderConfigured(target)) {
        res.status(400).json({
          ok: false,
          error: `${target.label} is not configured yet. Add ${target.envKeys.join(' / ')} in server Secrets.`
        });
        return;
      }
      candidateProviders = [target];
    }

    if (candidateProviders.length === 0) {
      res.status(503).json({
        ok: false,
        error: 'No Universal LLM providers are currently configured on the server. Set GEMINI_API_KEY or another provider key in Secrets.'
      });
      return;
    }

    const normalizedHistory = rawHistory
      .slice(-14)
      .filter(
        (m: unknown): m is { role: string; content: string; modelUsed?: string } =>
          Boolean(m && typeof m === 'object' && typeof (m as { content?: unknown }).content === 'string')
      )
      .map((m) => ({
        role: m.role === 'model' || m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: String(m.content).slice(0, 3500)
      }));

    const sysSections: string[] = [
      `Active Council Persona: ${mageName}`,
      `Architectural Layer Focus: ${layerFocus}`,
      systemPrompt,
      'Format answers cleanly using Markdown headings, concise bullet points, and labeled code blocks where useful.'
    ];
    if (memoryContext) sysSections.push(`Bounded Hermes Memory:\n${memoryContext}`);
    if (notebookContext) sysSections.push(`Grounded Canopy Notebook Sources (cite titles when used):\n${notebookContext}`);
    const systemInstruction = sysSections.join('\n\n');

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': universal-llm-open\n\n');

    const writeSse = (eventName: string, payload: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const started = Date.now();
    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    const streamGemini = async (cfg: ProviderRuntimeConfig, modelToUse: string, onDelta: (t: string) => void) => {
      const transcript =
        normalizedHistory.length > 0
          ? `${systemInstruction}\n\nPrior Conversation Transcript:\n${normalizedHistory
              .map((h) => `${h.role === 'assistant' ? 'Council' : 'Operator'}: ${h.content}`)
              .join('\n\n')}`
          : systemInstruction;

      const ai = getDefaultAi();
      const ctrl = new AbortController();
      const timer = modelToUse === 'gemini-4-hydrogen' ? setTimeout(() => ctrl.abort(), 14_000) : null;
      let emitted = false;
      try {
        const stream = await ai.interactions.create(
          {
            model: modelToUse,
            input: message,
            system_instruction: transcript,
            stream: true,
            store: false
          },
          { signal: ctrl.signal }
        );
        for await (const ev of stream) {
          if (clientClosed) break;
          if (ev.event_type === 'step.delta' && ev.delta?.type === 'text' && ev.delta.text) {
            if (timer) clearTimeout(timer);
            emitted = true;
            onDelta(ev.delta.text);
          }
        }
      } catch (err) {
        if (!emitted && !clientClosed && modelToUse === 'gemini-4-hydrogen') {
          const fallbackModel = 'gemini-3.5-flash-lite';
          const fallbackStream = await ai.interactions.create({
            model: fallbackModel,
            input: message,
            system_instruction: transcript,
            stream: true,
            store: false
          });
          for await (const ev of fallbackStream) {
            if (clientClosed) break;
            if (ev.event_type === 'step.delta' && ev.delta?.type === 'text' && ev.delta.text) {
              onDelta(ev.delta.text);
            }
          }
          return fallbackModel;
        }
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
      return modelToUse;
    };

    const streamOpenAiCompatible = async (
      cfg: ProviderRuntimeConfig,
      modelToUse: string,
      onDelta: (t: string) => void
    ) => {
      const headers: Record<string, string> = {
        Accept: 'text/event-stream, application/json',
        'Content-Type': 'application/json'
      };
      if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;
      if (cfg.id === 'openrouter') {
        headers['HTTP-Referer'] = 'https://camelot-world-tree.local';
        headers['X-Title'] = 'Camelot-OS World Tree';
      }

      const endpoint =
        cfg.id === 'hermes'
          ? `${cfg.baseUrl}/v1/chat/completions`
          : `${cfg.baseUrl}/chat/completions`;

      const messagesPayload = [
        { role: 'system', content: systemInstruction },
        ...normalizedHistory,
        { role: 'user', content: message }
      ];

      const resp = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: modelToUse,
            messages: messagesPayload,
            temperature,
            stream: true
          })
        },
        36_000
      );

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        let detail = errText.slice(0, 260);
        try {
          const j = JSON.parse(errText) as { error?: { message?: string } | string };
          if (typeof j.error === 'string') detail = j.error;
          else if (j.error?.message) detail = j.error.message;
        } catch {
          // keep slice
        }
        throw new Error(`${cfg.label} HTTP ${resp.status}: ${detail || resp.statusText}`);
      }

      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('text/event-stream') || !resp.body) {
        const json = (await resp.json().catch(() => null)) as {
          model?: string;
          choices?: Array<{ message?: { content?: string }; text?: string }>;
        } | null;
        const full =
          json?.choices?.[0]?.message?.content?.trim() || json?.choices?.[0]?.text?.trim() || '';
        if (!full) throw new Error(`${cfg.label} returned an empty response.`);
        onDelta(full);
        return json?.model || modelToUse;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let actualModel = modelToUse;

      while (true) {
        if (clientClosed) break;
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              model?: string;
              choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
            };
            if (parsed.model) actualModel = parsed.model;
            const piece =
              parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content ?? '';
            if (piece) onDelta(piece);
          } catch {
            // Skip malformed SSE chunk
          }
        }
      }
      return actualModel;
    };

    const streamAnthropic = async (
      cfg: ProviderRuntimeConfig,
      modelToUse: string,
      onDelta: (t: string) => void
    ) => {
      const resp = await fetchWithTimeout(
        `${cfg.baseUrl}/messages`,
        {
          method: 'POST',
          headers: {
            'x-api-key': cfg.apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
            accept: 'text/event-stream'
          },
          body: JSON.stringify({
            model: modelToUse,
            max_tokens: 4096,
            temperature,
            system: systemInstruction,
            messages: [...normalizedHistory, { role: 'user', content: message }],
            stream: true
          })
        },
        36_000
      );

      if (!resp.ok || !resp.body) {
        const errText = await resp.text().catch(() => '');
        throw new Error(`Anthropic HTTP ${resp.status}: ${errText.slice(0, 240) || resp.statusText}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      let actualModel = modelToUse;

      while (true) {
        if (clientClosed) break;
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            const parsed = JSON.parse(payload) as {
              type?: string;
              message?: { model?: string };
              delta?: { type?: string; text?: string };
            };
            if (parsed.message?.model) actualModel = parsed.message.model;
            if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
              onDelta(parsed.delta.text);
            }
          } catch {
            // Skip non-JSON ping lines
          }
        }
      }
      return actualModel;
    };

    let fullText = '';
    let selectedProvider: ProviderRuntimeConfig = candidateProviders[0];
    let effectiveModel = '';
    let lastAttemptError = '';

    for (const candidate of candidateProviders) {
      if (clientClosed) break;
      const modelToUse =
        requestedProvider !== 'auto' && requestedModel && MODEL_NAME_RE.test(requestedModel)
          ? requestedModel
          : candidate.defaultModel;

      selectedProvider = candidate;
      effectiveModel = modelToUse;

      writeSse('meta', {
        providerId: candidate.id,
        providerLabel: candidate.label,
        modelId: modelToUse,
        routeAdapter,
        receiptId: gateEval.receipt.id,
        receiptDigest: gateEval.receipt.digest
      });

      let emittedForCandidate = false;
      try {
        const onDelta = (chunk: string) => {
          emittedForCandidate = true;
          fullText += chunk;
          writeSse('delta', {
            text: chunk,
            providerId: candidate.id,
            modelId: effectiveModel
          });
        };

        if (candidate.protocol === 'gemini-interactions') {
          effectiveModel = await streamGemini(candidate, modelToUse, onDelta);
        } else if (candidate.protocol === 'anthropic-messages') {
          effectiveModel = await streamAnthropic(candidate, modelToUse, onDelta);
        } else {
          effectiveModel = await streamOpenAiCompatible(candidate, modelToUse, onDelta);
        }

        if (fullText.trim()) {
          break;
        }
        lastAttemptError = `${candidate.label} produced no completion tokens.`;
      } catch (err) {
        if (emittedForCandidate) {
          lastAttemptError = err instanceof Error ? err.message : formatApiError(err, false).message;
          break;
        }
        lastAttemptError =
          candidate.id === 'gemini'
            ? formatApiError(err, false).message
            : err instanceof Error
              ? err.message
              : String(err);
      }
    }

    const elapsedMs = Date.now() - started;
    if (!clientClosed) {
      if (!fullText.trim()) {
        writeSse('error', {
          error: lastAttemptError || 'Universal LLM Omni-Router received no completion tokens.',
          providerId: selectedProvider.id
        });
      } else {
        deps.appendProvenance(
          mageName.toUpperCase(),
          `Universal LLM (${selectedProvider.id}:${effectiveModel}) via ${routeAdapter} (${elapsedMs}ms)`,
          'sovereign',
          'PROVED'
        );
        deps.emitGodotEvent?.('hermes:reply', `${selectedProvider.label} · ${mageName}`, {
          providerId: selectedProvider.id,
          model: effectiveModel,
          routeAdapter,
          receiptId: gateEval.receipt.id,
          latencyMs: elapsedMs,
          preview: fullText.slice(0, 180)
        });
        deps.broadcast();

        writeSse('done', {
          providerId: selectedProvider.id,
          providerLabel: selectedProvider.label,
          modelId: effectiveModel,
          routeAdapter,
          elapsedMs,
          receiptId: gateEval.receipt.id,
          receiptDigest: gateEval.receipt.digest,
          timestamp: new Date().toISOString()
        });
      }
    }

    if (!res.writableEnded) {
      res.end();
    }
  });

  return router;
}
