import express from 'express';
import type { Request, Response } from 'express';
import { formatApiError, getDefaultAi, getTtsBetaAi } from './geminiClients';
import type { GodotBridgeEventType } from './godotWsBridge';

const ALLOWED_THRONE_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const ALLOWED_THRONE_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
const THRONE_TTS_MODEL = 'gemini-3.8-flash-lite-tts';

interface ThroneChatRouterDeps {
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

export function createThroneChatRouter(deps: ThroneChatRouterDeps) {
  const router = express.Router();
  router.use(express.json({ limit: '4mb' }));

  router.post('/api/throne/chat', async (req: Request, res: Response) => {
    const body = req.body || {};
    const requestedModel = String(body.modelId || 'gemini-4-hydrogen');
    const modelId = ALLOWED_THRONE_MODELS.has(requestedModel) ? requestedModel : 'gemini-4-hydrogen';
    const mageName = String(body.mageName || 'Lady Mnemosyne').slice(0, 80);
    const layerFocus = String(body.layerFocus || 'L4 Reasoning Layer').slice(0, 80);
    const systemPrompt = String(
      body.systemInstruction ||
        'You are a sovereign Council Mage inside Camelot-OS World Tree. Respond clearly with structured Markdown.'
    ).slice(0, 2600);
    const notebookContext = String(body.notebookContext || '').trim().slice(0, 6500);
    const memoryContext = String(body.memoryContext || '').trim().slice(0, 2400);
    const message = String(body.message || '').trim().slice(0, 8000);
    const rawHistory = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      res.status(400).json({ error: 'Enter a prompt to summon the Council.' });
      return;
    }

    if (deps.evaluateBifrostCrossing) {
      const gateEval = deps.evaluateBifrostCrossing({
        realm: 'universal-llm',
        providerId: 'gemini',
        transport: 'omni-router',
        intentSummary: `Throne Council (${mageName}) -> ${modelId}`,
        payloadPreview: message,
        actor: 'SIR_HEIMDALL_THRONE'
      });
      if (!gateEval.allowed) {
        res.status(403).json({
          error: gateEval.reason,
          failedGates: gateEval.failedGates,
          receipt: gateEval.receipt
        });
        return;
      }
    }

    const historyLines = rawHistory
      .slice(-14)
      .filter(
        (m: unknown): m is { role: string; content: string; modelUsed?: string } =>
          Boolean(m && typeof m === 'object' && typeof (m as { content?: unknown }).content === 'string')
      )
      .map((m) => {
        const speaker = m.role === 'model' ? `Council (${m.modelUsed || 'Assistant'})` : 'Operator';
        return `${speaker}: ${String(m.content).slice(0, 3500)}`;
      });

    const systemSections: string[] = [
      `Active Council Persona: ${mageName}`,
      `Architectural Layer Focus: ${layerFocus}`,
      systemPrompt,
      'Format answers cleanly using Markdown headings, concise bullet points, and labeled code blocks where useful.'
    ];

    if (memoryContext) {
      systemSections.push(`Bounded Hermes Memory:\n${memoryContext}`);
    }
    if (notebookContext) {
      systemSections.push(`Grounded Canopy Notebook Sources (cite titles when used):\n${notebookContext}`);
    }
    if (historyLines.length > 0) {
      systemSections.push(`Prior Conversation Transcript:\n${historyLines.join('\n\n')}`);
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': throne-stream-open\n\n');

    const writeSse = (eventName: string, payload: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    const started = Date.now();
    let fullText = '';
    let clientClosed = false;
    let effectiveModel = modelId;

    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const systemInstruction = systemSections.join('\n\n');

    const runStreamForModel = async (targetModel: string, timeoutMs?: number) => {
      const ai = getDefaultAi();
      const abortCtrl = new AbortController();
      const timer = timeoutMs ? setTimeout(() => abortCtrl.abort(), timeoutMs) : null;
      try {
        const stream = await ai.interactions.create(
          {
            model: targetModel,
            input: message,
            system_instruction: systemInstruction,
            stream: true,
            store: false
          },
          { signal: abortCtrl.signal }
        );

        for await (const event of stream) {
          if (clientClosed) break;
          if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
            if (timer) clearTimeout(timer);
            fullText += event.delta.text;
            writeSse('delta', { text: event.delta.text });
          }
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    try {
      try {
        await runStreamForModel(
          modelId,
          modelId === 'gemini-4-hydrogen' ? 12_000 : 35_000
        );
      } catch (primaryErr) {
        if (!clientClosed && !fullText && modelId === 'gemini-4-hydrogen') {
          effectiveModel = 'gemini-3.5-flash-lite';
          await runStreamForModel(effectiveModel, 30_000);
        } else {
          throw primaryErr;
        }
      }

      const elapsedMs = Date.now() - started;
      if (!clientClosed) {
        if (!fullText.trim()) {
          writeSse('error', { error: 'Gemini returned an empty reply. Please retry.' });
        } else {
          deps.appendProvenance(
            mageName.toUpperCase(),
            `Throne Council SSE response via ${effectiveModel} (${elapsedMs}ms)`,
            'sovereign',
            'ATTESTED'
          );
          deps.emitGodotEvent?.('hermes:reply', mageName, {
            model: effectiveModel,
            layerFocus,
            latencyMs: elapsedMs,
            preview: fullText.slice(0, 180)
          });
          deps.broadcast();
          writeSse('done', {
            modelId: effectiveModel,
            elapsedMs,
            timestamp: new Date().toISOString()
          });
        }
      }
    } catch (err) {
      const { message: errMsg } = formatApiError(err, false);
      if (!clientClosed) {
        writeSse('error', { error: errMsg });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  /* ==================== REAL-TIME STREAMING COUNCIL TTS (L16 PCM 24kHz) ==================== */
  router.post('/api/throne/speak', async (req: Request, res: Response) => {
    const body = req.body || {};
    const text = String(body.text || '').trim().slice(0, 2200);
    const requestedVoice = String(body.voice || 'Kore').trim();
    const voice = ALLOWED_THRONE_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const style = String(body.style || 'Clear, composed council advisor').trim().slice(0, 160);
    const mageName = String(body.mageName || 'Council Mage').trim().slice(0, 80);

    if (!text) {
      res.status(400).json({ error: 'Provide response text to synthesize.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': throne-tts-open\n\n');

    const writeSse = (eventName: string, payload: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    let clientClosed = false;
    const abortCtrl = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        abortCtrl.abort();
      }
    });

    const started = Date.now();
    let chunkCount = 0;

    try {
      const audioAi = getTtsBetaAi();
      const stream = await audioAi.interactions.create(
        {
          model: THRONE_TTS_MODEL,
          input: [
            {
              type: 'text',
              text,
              annotations: [{ type: 'speech_metadata', style }]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: 'en-US', voice }]
          },
          stream: true,
          store: false
        },
        { signal: abortCtrl.signal }
      );

      for await (const event of stream) {
        if (clientClosed) break;
        if (event.event_type === 'step.delta' && event.delta?.type === 'audio' && event.delta.data) {
          chunkCount += 1;
          writeSse('audio', {
            pcmBase64: event.delta.data,
            sampleRate: 24000
          });
        }
      }

      if (!clientClosed) {
        if (chunkCount === 0) {
          writeSse('error', { error: 'Speech synthesis stream produced no audio frames.' });
        } else {
          const elapsedMs = Date.now() - started;
          deps.appendProvenance(
            mageName.toUpperCase(),
            `Streamed real-time TTS (${voice}, ${chunkCount} PCM chunks, ${elapsedMs}ms)`,
            'info',
            'ATTESTED'
          );
          deps.broadcast();
          writeSse('done', { voice, chunkCount, elapsedMs, model: THRONE_TTS_MODEL });
        }
      }
    } catch (err) {
      if (!clientClosed) {
        const { message: errMsg } = formatApiError(err, false);
        writeSse('error', { error: errMsg });
      }
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  return router;
}
