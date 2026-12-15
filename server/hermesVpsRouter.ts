import express, { type Request, type Response } from 'express';
import type { GodotBridgeEventType } from './godotWsBridge';

const DEFAULT_HERMES_BASE_URL = 'http://162.35.107.134/api';
const DEFAULT_HERMES_DASHBOARD_URL = 'http://162.35.107.134/';
const PROBE_TIMEOUT_MS = 6000;
const CHAT_TIMEOUT_MS = 32000;
const MODEL_NAME_RE = /^[\w./:@-]{1,120}$/;

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('127.') ||
    host.startsWith('169.254.') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  return false;
}

function resolveHermesConfig(): {
  baseUrl: string;
  dashboardUrl: string;
  bearerKey: string;
  defaultModel: string;
  tlsActive: boolean;
  valid: boolean;
  validationError?: string;
} {
  const rawBase = (process.env.HERMES_API_BASE_URL || DEFAULT_HERMES_BASE_URL).trim().replace(/\/+$/, '');
  const rawDash = (process.env.HERMES_DASHBOARD_URL || DEFAULT_HERMES_DASHBOARD_URL).trim();
  const bearerKey = (process.env.HERMES_API_BEARER_KEY || '').trim();
  const defaultModel = (process.env.HERMES_DEFAULT_MODEL || 'hermes-agent').trim();

  try {
    const parsed = new URL(rawBase);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        baseUrl: rawBase,
        dashboardUrl: rawDash,
        bearerKey,
        defaultModel,
        tlsActive: false,
        valid: false,
        validationError: 'HERMES_API_BASE_URL must use http:// or https://'
      };
    }
    if (isBlockedHost(parsed.hostname)) {
      return {
        baseUrl: rawBase,
        dashboardUrl: rawDash,
        bearerKey,
        defaultModel,
        tlsActive: parsed.protocol === 'https:',
        valid: false,
        validationError: 'HERMES_API_BASE_URL cannot target loopback or link-local metadata hosts.'
      };
    }
    return {
      baseUrl: rawBase,
      dashboardUrl: rawDash,
      bearerKey,
      defaultModel,
      tlsActive: parsed.protocol === 'https:',
      valid: true
    };
  } catch {
    return {
      baseUrl: rawBase,
      dashboardUrl: rawDash,
      bearerKey,
      defaultModel,
      tlsActive: false,
      valid: false,
      validationError: 'HERMES_API_BASE_URL is not a valid URL.'
    };
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildAuthHeaders(bearerKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  };
  if (bearerKey) {
    headers.Authorization = `Bearer ${bearerKey}`;
  }
  return headers;
}

function extractModelIds(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as { data?: Array<{ id?: string }>; models?: Array<{ id?: string } | string> };
  const out: string[] = [];
  if (Array.isArray(obj.data)) {
    for (const item of obj.data) {
      if (item && typeof item.id === 'string' && item.id.trim()) out.push(item.id.trim());
    }
  }
  if (Array.isArray(obj.models)) {
    for (const item of obj.models) {
      if (typeof item === 'string' && item.trim()) out.push(item.trim());
      else if (item && typeof item === 'object' && typeof item.id === 'string') out.push(item.id.trim());
    }
  }
  return Array.from(new Set(out));
}

interface HermesVpsRouterDeps {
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
  evaluateBifrostCrossing?: (input: {
    realm?: string;
    providerId?: string;
    transport?: string;
    intentSummary: string;
    payloadPreview?: string;
    actor?: string;
  }) => {
    allowed: boolean;
    statusCode: 200 | 403;
    reason: string;
    failedGates: string[];
    receipt: { id: string; digest: string };
  };
}

export function createHermesVpsRouter(deps: HermesVpsRouterDeps) {
  const router = express.Router();

  async function probeHermesGateway() {
    const cfg = resolveHermesConfig();
    const checkedAt = new Date().toISOString();

    if (!cfg.valid) {
      return {
        reachable: false,
        baseUrl: cfg.baseUrl,
        dashboardUrl: cfg.dashboardUrl,
        tlsActive: cfg.tlsActive,
        authConfigured: Boolean(cfg.bearerKey),
        latencyMs: 0,
        httpStatus: 0,
        models: [] as string[],
        defaultModel: cfg.defaultModel,
        checkedAt,
        guidance: 'Set a valid public HERMES_API_BASE_URL in server secrets.',
        errorDetail: cfg.validationError || 'Invalid gateway URL'
      };
    }

    const candidatePaths = ['/v1/models', '/models', '/health'];
    const started = Date.now();
    let lastStatus = 0;
    let lastErr = '';

    for (const suffix of candidatePaths) {
      try {
        const resp = await fetchWithTimeout(
          `${cfg.baseUrl}${suffix}`,
          {
            method: 'GET',
            headers: buildAuthHeaders(cfg.bearerKey)
          },
          PROBE_TIMEOUT_MS
        );
        const latencyMs = Date.now() - started;
        lastStatus = resp.status;

        if (resp.ok) {
          let models: string[] = [];
          try {
            const json = await resp.json();
            models = extractModelIds(json);
          } catch {
            // Health endpoint may return plain text
          }
          return {
            reachable: true,
            baseUrl: cfg.baseUrl,
            dashboardUrl: cfg.dashboardUrl,
            tlsActive: cfg.tlsActive,
            authConfigured: Boolean(cfg.bearerKey),
            latencyMs,
            httpStatus: resp.status,
            models,
            defaultModel: models[0] || cfg.defaultModel,
            checkedAt,
            guidance: cfg.tlsActive
              ? 'Hermes VPS gateway online over TLS.'
              : 'Gateway reachable over HTTP. Point your domain DNS to enable Let’s Encrypt HTTPS.',
            errorDetail: null as string | null
          };
        }

        if (resp.status === 401 || resp.status === 403) {
          return {
            reachable: true,
            baseUrl: cfg.baseUrl,
            dashboardUrl: cfg.dashboardUrl,
            tlsActive: cfg.tlsActive,
            authConfigured: Boolean(cfg.bearerKey),
            latencyMs,
            httpStatus: resp.status,
            models: [] as string[],
            defaultModel: cfg.defaultModel,
            checkedAt,
            guidance:
              'Gateway is online and enforcing authentication. Add HERMES_API_BEARER_KEY from /root/hermesagent-credentials.txt into server Secrets.',
            errorDetail: `Gateway returned HTTP ${resp.status} (Bearer token required)`
          };
        }
      } catch (err) {
        lastErr = err instanceof Error ? err.message : 'Network timeout contacting VPS';
      }
    }

    return {
      reachable: false,
      baseUrl: cfg.baseUrl,
      dashboardUrl: cfg.dashboardUrl,
      tlsActive: cfg.tlsActive,
      authConfigured: Boolean(cfg.bearerKey),
      latencyMs: Date.now() - started,
      httpStatus: lastStatus,
      models: [] as string[],
      defaultModel: cfg.defaultModel,
      checkedAt,
      guidance:
        'Verify the Hermes container is running on your Ubuntu 26.04 VPS and port 80/443 is open, then click Test Gateway again.',
      errorDetail: lastErr || (lastStatus ? `Gateway returned HTTP ${lastStatus}` : 'VPS unreachable')
    };
  }

  router.get('/api/hermes/status', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const status = await probeHermesGateway();
    res.json(status);
  });

  router.get('/api/hermes/models', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const status = await probeHermesGateway();
    res.json({
      reachable: status.reachable,
      authConfigured: status.authConfigured,
      models: status.models,
      defaultModel: status.defaultModel,
      errorDetail: status.errorDetail
    });
  });

  router.post('/api/hermes/chat', async (req: Request, res: Response) => {
    const cfg = resolveHermesConfig();
    if (!cfg.valid) {
      res.status(400).json({ ok: false, error: cfg.validationError });
      return;
    }

    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const requestedModel =
      typeof req.body?.model === 'string' && MODEL_NAME_RE.test(req.body.model.trim())
        ? req.body.model.trim()
        : cfg.defaultModel;
    const temperature = Math.max(0, Math.min(2, Number(req.body?.temperature ?? 0.4) || 0.4));
    const memoryContext =
      typeof req.body?.memoryContext === 'string' ? req.body.memoryContext.slice(0, 4000) : '';
    const notebookContext =
      typeof req.body?.notebookContext === 'string' ? req.body.notebookContext.slice(0, 6000) : '';

    const normalizedMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];

    const sysSegments: string[] = [
      'You are HermesAgent operating inside the Camelot-VPS World Tree control plane (connecting Open-Notebook, Gemini NotebookLM, and Ubuntu 26.04 VPS infrastructure). Provide concise, actionable technical responses.'
    ];
    if (memoryContext) {
      sysSegments.push(`Bounded Hermes Memory Context:\n${memoryContext}`);
    }
    if (notebookContext) {
      sysSegments.push(`Grounded Canopy Notebook Sources:\n${notebookContext}`);
    }
    normalizedMessages.push({ role: 'system', content: sysSegments.join('\n\n') });

    for (const m of rawMessages.slice(-20)) {
      if (!m || typeof m !== 'object') continue;
      const role = m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user';
      const content = String(m.content || '').trim().slice(0, 8000);
      if (content) normalizedMessages.push({ role, content });
    }

    if (prompt) {
      normalizedMessages.push({ role: 'user', content: prompt.slice(0, 8000) });
    }

    if (normalizedMessages.length <= 1) {
      res.status(400).json({ ok: false, error: 'Enter a prompt or message to send to HermesAgent.' });
      return;
    }

    if (deps.evaluateBifrostCrossing) {
      const latestText = normalizedMessages[normalizedMessages.length - 1]?.content || prompt;
      const gateEval = deps.evaluateBifrostCrossing({
        realm: 'universal-llm',
        providerId: 'hermes',
        transport: 'bitrouter',
        intentSummary: `HermesAgent VPS -> ${requestedModel}`,
        payloadPreview: latestText,
        actor: 'SIR_HEIMDALL_HERMES'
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
    }

    const started = Date.now();
    const candidateEndpoints = [`${cfg.baseUrl}/v1/chat/completions`, `${cfg.baseUrl}/chat/completions`];
    let lastError = 'Hermes VPS gateway did not respond.';
    let lastHttpStatus = 502;

    for (const endpoint of candidateEndpoints) {
      try {
        const resp = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: buildAuthHeaders(cfg.bearerKey),
            body: JSON.stringify({
              model: requestedModel,
              messages: normalizedMessages,
              temperature,
              stream: false
            })
          },
          CHAT_TIMEOUT_MS
        );

        lastHttpStatus = resp.status;
        const text = await resp.text();

        if (resp.ok) {
          let parsed: {
            model?: string;
            choices?: Array<{ message?: { content?: string }; text?: string }>;
            usage?: Record<string, unknown>;
          } = {};
          try {
            parsed = JSON.parse(text);
          } catch {
            // Plain text fallback
          }
          const reply =
            parsed.choices?.[0]?.message?.content?.trim() ||
            parsed.choices?.[0]?.text?.trim() ||
            text.trim();

          const latencyMs = Date.now() - started;
          const usedModel = parsed.model || requestedModel;

          deps.appendProvenance(
            'HERMES_VPS',
            `Live completion via ${usedModel} (${latencyMs}ms)`,
            'sovereign',
            'ATTESTED'
          );
          deps.emitGodotEvent?.('hermes:reply', 'HermesAgent VPS', {
            model: usedModel,
            latencyMs,
            preview: reply.slice(0, 200)
          });
          deps.broadcast();

          res.json({
            ok: true,
            model: usedModel,
            reply,
            usage: parsed.usage || null,
            latencyMs,
            endpoint: cfg.baseUrl
          });
          return;
        }

        if (resp.status === 401 || resp.status === 403) {
          res.status(resp.status).json({
            ok: false,
            authRequired: true,
            error:
              'Hermes VPS rejected credentials (HTTP ' +
              resp.status +
              '). Add HERMES_API_BEARER_KEY from /root/hermesagent-credentials.txt in server Secrets and configure a provider key via `docker exec -it hermes hermes model`.'
          });
          return;
        }

        if (resp.status !== 404) {
          let detail = text.slice(0, 260);
          try {
            const errJson = JSON.parse(text) as { error?: { message?: string } | string };
            if (typeof errJson.error === 'string') detail = errJson.error;
            else if (errJson.error?.message) detail = errJson.error.message;
          } catch {
            // Keep raw excerpt
          }
          lastError = `Hermes gateway HTTP ${resp.status}: ${detail}`;
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Network error reaching Hermes VPS';
      }
    }

    res.status(lastHttpStatus >= 400 ? lastHttpStatus : 502).json({
      ok: false,
      error: lastError,
      hint: 'Ensure HermesAgent has an active LLM provider (`docker exec -it hermes hermes model`) and `HERMES_API_BEARER_KEY` is set in Secrets.'
    });
  });

  return router;
}
