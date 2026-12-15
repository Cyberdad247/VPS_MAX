import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { Type } from '@google/genai';
import { formatApiError, getDefaultAi, getTtsBetaAi } from './geminiClients';
import type {
  GeminiVoiceName,
  MultivoiceRouteMode,
  MultivoiceRouteRecord,
  MultivoiceRouterSnapshot,
  NlmDialogueTurn,
  VoiceAgentProfile
} from '../src/types/tenantHubTypes';

interface MultivoiceRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
}

const REASONING_MODEL = 'gemini-4-hydrogen';
const FAST_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const DIALOGUE_TTS_MODEL = 'gemini-3.8-flash-tts';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';

const ALLOWED_VOICES: GeminiVoiceName[] = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/flac',
  'audio/x-wav'
]);

const VOICE_AGENTS: VoiceAgentProfile[] = [
  {
    id: 'arthur',
    name: 'Arthur · Orchestrator',
    role: 'Central Multi-Agent Intent Router',
    voiceName: 'Fenrir',
    styleDirective: 'Composed, authoritative sovereign commander',
    stratum: 'Summit · Control Plane',
    accentColor: '#f2bd62',
    specialties: ['coordination', 'strategy', 'mission briefing', 'general routing']
  },
  {
    id: 'merlin',
    name: 'Merlin Ω · Architect',
    role: 'Twin Brains & Distributed Reasoning',
    voiceName: 'Charon',
    styleDirective: 'Thoughtful, measured systems architect',
    stratum: 'Canopy · Twin Brains',
    accentColor: '#50e6ff',
    specialties: ['architecture', 'research', 'notebooklm', 'rag', 'embeddings']
  },
  {
    id: 'mnemosyne',
    name: 'Lady Mnemosyne',
    role: 'Mempalace & Knowledge Synthesis',
    voiceName: 'Kore',
    styleDirective: 'Warm, articulate knowledge archivist',
    stratum: 'Ouroboros · Mempalace',
    accentColor: '#42f0c1',
    specialties: ['memory', 'summarization', 'history', 'documentation', 'context']
  },
  {
    id: 'codex',
    name: 'Sir Codex · Artificer',
    role: 'Bare-Metal Code & MCP Tooling',
    voiceName: 'Puck',
    styleDirective: 'Crisp, energetic lead systems engineer',
    stratum: 'Roots · Open Viking VFS',
    accentColor: '#ba83ff',
    specialties: ['code', 'debugging', 'docker', 'cli', 'mcp', 'performance']
  },
  {
    id: 'anya',
    name: 'Anya Ω · Sentinel',
    role: 'Heimdall Zero-Trust & Bifrost Gate',
    voiceName: 'Zephyr',
    styleDirective: 'Clear, vigilant security officer',
    stratum: 'Apex · Bifrost Gate',
    accentColor: '#fb7185',
    specialties: ['security', 'auth', 'zero-trust', 'firewall', 'compliance', 'audit']
  }
];

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function createMultivoiceRouter(deps: MultivoiceRouterDeps) {
  const router = express.Router();
  const history: MultivoiceRouteRecord[] = [];
  let totalRoutes = 0;
  let totalLatencyMs = 0;
  let lastModel = FAST_TTS_MODEL;
  let updatedAt = new Date().toISOString();

  function getSnapshot(): MultivoiceRouterSnapshot {
    return {
      orchestrator: 'Arthur MultiVoice Router · Gemini 3.8 TTS + 3.5 Transcribe + 4 Live',
      voices: ALLOWED_VOICES,
      agents: VOICE_AGENTS,
      metrics: {
        totalRoutes,
        avgLatencyMs: totalRoutes > 0 ? Math.round(totalLatencyMs / totalRoutes) : 0,
        lastModel
      },
      history: history.map((item, idx) =>
        idx < 3 ? item : { ...item, audioBase64: undefined }
      ),
      updatedAt
    };
  }

  function recordRoute(entry: MultivoiceRouteRecord) {
    totalRoutes += 1;
    totalLatencyMs += entry.latencyMs;
    lastModel = entry.ttsModel;
    updatedAt = entry.createdAt;
    history.unshift(entry);
    if (history.length > 12) history.pop();
  }

  async function synthesizeSingleSpeaker(
    text: string,
    voiceName: GeminiVoiceName,
    style: string
  ): Promise<{ audioBase64: string; mimeType: string }> {
    const ttsAi = getTtsBetaAi();
    const resp = await ttsAi.models.generateContent({
      model: FAST_TTS_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: { style }
            }
          ]
        }
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    });

    const inline = resp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inline?.data) {
      throw new Error('TTS model did not return audio data.');
    }
    return {
      audioBase64: inline.data,
      mimeType: inline.mimeType || 'audio/wav'
    };
  }

  async function runAutoPersonaRoute(
    prompt: string,
    preferredAgentId?: string,
    transcribedInput?: string
  ): Promise<MultivoiceRouteRecord> {
    const started = Date.now();
    const ai = getDefaultAi();

    const rosterSummary = VOICE_AGENTS.map(
      (a) => `- ${a.id}: ${a.name} (${a.role}; specialties: ${a.specialties.join(', ')})`
    ).join('\n');

    const agentInstruction = preferredAgentId
      ? `The operator explicitly selected agent "${preferredAgentId}". Use "${preferredAgentId}" as agentId.`
      : 'Select the best specialist agentId from the roster based on the operator prompt.';

    const routeResp = await ai.models.generateContent({
      model: REASONING_MODEL,
      contents: `Available Voice Agents:\n${rosterSummary}\n\n${agentInstruction}\n\nOperator Prompt:\n${prompt}`,
      config: {
        systemInstruction:
          'You are Arthur, the MultiVoice Router orchestrator for Camelot-OS. Route the prompt to the ideal specialist agent and write a crisp, natural spoken response (45-85 words, plain prose suitable for text-to-speech with no markdown bullets or raw URLs).',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            agentId: { type: Type.STRING, description: 'One of: arthur, merlin, mnemosyne, codex, anya' },
            routingReason: { type: Type.STRING, description: 'One short sentence explaining why this agent was chosen' },
            spokenResponse: { type: Type.STRING, description: 'Natural spoken reply in that agent persona' }
          },
          required: ['agentId', 'routingReason', 'spokenResponse']
        }
      }
    });

    const parsed = JSON.parse((routeResp.text || '{}').trim()) as {
      agentId?: string;
      routingReason?: string;
      spokenResponse?: string;
    };

    const chosenAgent =
      VOICE_AGENTS.find((a) => a.id === (preferredAgentId || parsed.agentId)) || VOICE_AGENTS[0];
    const spokenText = (parsed.spokenResponse || '').trim();
    if (!spokenText) {
      throw new Error('Router did not produce a spoken response.');
    }

    const audio = await synthesizeSingleSpeaker(
      spokenText,
      chosenAgent.voiceName,
      chosenAgent.styleDirective
    );

    const record: MultivoiceRouteRecord = {
      id: makeId('mvr'),
      mode: transcribedInput ? 'stt_route' : 'auto_persona',
      prompt,
      transcribedInput,
      selectedAgentId: chosenAgent.id,
      selectedAgentName: chosenAgent.name,
      voiceName: chosenAgent.voiceName,
      ttsModel: FAST_TTS_MODEL,
      reasoningModel: REASONING_MODEL,
      routingReason:
        parsed.routingReason || `Routed to ${chosenAgent.name} (${chosenAgent.role}).`,
      responseText: spokenText,
      audioBase64: audio.audioBase64,
      audioMimeType: audio.mimeType,
      latencyMs: Date.now() - started,
      createdAt: new Date().toISOString()
    };

    recordRoute(record);
    deps.appendProvenance(
      'MULTIVOICE_ROUTER',
      `Arthur routed intent -> ${chosenAgent.name} (${chosenAgent.voiceName}, ${record.latencyMs}ms)`,
      'sovereign',
      'PROVED'
    );
    deps.broadcast();
    return record;
  }

  /* ---------- REST ROUTES ---------- */

  router.get('/api/multivoice/state', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getSnapshot());
  });

  router.post('/api/multivoice/route', async (req: Request, res: Response) => {
    const mode = String(req.body?.mode || 'auto_persona') as MultivoiceRouteMode;
    const prompt = String(req.body?.prompt || '').trim().slice(0, 3200);
    const agentId = typeof req.body?.agentId === 'string' ? req.body.agentId.trim() : undefined;
    const voiceOverride = typeof req.body?.voiceName === 'string' ? req.body.voiceName.trim() : '';
    const hostAVoice = (ALLOWED_VOICES.includes(req.body?.hostAVoice)
      ? req.body.hostAVoice
      : 'Puck') as GeminiVoiceName;
    const hostBVoice = (ALLOWED_VOICES.includes(req.body?.hostBVoice)
      ? req.body.hostBVoice
      : 'Kore') as GeminiVoiceName;

    if (!prompt) {
      res.status(400).json({ error: 'Prompt or speech script is required.' });
      return;
    }

    try {
      if (mode === 'single_tts') {
        const started = Date.now();
        const chosenAgent = VOICE_AGENTS.find((a) => a.id === agentId) || VOICE_AGENTS[0];
        const voiceName = (ALLOWED_VOICES.includes(voiceOverride as GeminiVoiceName)
          ? voiceOverride
          : chosenAgent.voiceName) as GeminiVoiceName;

        const audio = await synthesizeSingleSpeaker(
          prompt,
          voiceName,
          chosenAgent.styleDirective
        );
        const record: MultivoiceRouteRecord = {
          id: makeId('mvr'),
          mode: 'single_tts',
          prompt,
          selectedAgentId: chosenAgent.id,
          selectedAgentName: chosenAgent.name,
          voiceName,
          ttsModel: FAST_TTS_MODEL,
          reasoningModel: 'direct-tts',
          routingReason: `Direct low-latency speech synthesis via ${voiceName} (${chosenAgent.name}).`,
          responseText: prompt,
          audioBase64: audio.audioBase64,
          audioMimeType: audio.mimeType,
          latencyMs: Date.now() - started,
          createdAt: new Date().toISOString()
        };
        recordRoute(record);
        deps.appendProvenance(
          'MULTIVOICE_TTS',
          `Synthesized ${voiceName} speech via ${FAST_TTS_MODEL} (${record.latencyMs}ms)`,
          'info',
          'ATTESTED'
        );
        res.json({ record, state: getSnapshot() });
        return;
      }

      if (mode === 'dual_podcast') {
        const started = Date.now();
        const ai = getDefaultAi();
        const scriptResp = await ai.models.generateContent({
          model: REASONING_MODEL,
          contents: `Topic or briefing to discuss:\n${prompt}\n\nWrite a crisp 4-turn dual-speaker exchange between Alex and Sam (1-2 natural spoken sentences each, under 32 words per turn).`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  speaker: { type: Type.STRING, description: 'Alex or Sam' },
                  text: { type: Type.STRING },
                  style: { type: Type.STRING }
                },
                required: ['speaker', 'text']
              }
            }
          }
        });

        const rawTurns = JSON.parse((scriptResp.text || '[]').trim()) as Array<{
          speaker?: string;
          text?: string;
          style?: string;
        }>;
        const dialogue: NlmDialogueTurn[] = rawTurns
          .filter((t) => t.text && t.text.trim())
          .slice(0, 6)
          .map((t, idx) => ({
            speaker: t.speaker === 'Sam' || idx % 2 === 1 ? 'Sam' : 'Alex',
            text: (t.text || '').replace(/^(Alex|Sam)\s*:\s*/i, '').trim(),
            style:
              t.style ||
              (idx % 2 === 0 ? 'Engaging lead host' : 'Insightful analytical co-host')
          }));

        if (dialogue.length < 2) {
          throw new Error('Could not generate a 2-speaker script for this topic.');
        }

        const ttsAi = getTtsBetaAi();
        const ttsResp = await ttsAi.models.generateContent({
          model: DIALOGUE_TTS_MODEL,
          contents: [
            {
              role: 'user',
              parts: dialogue.map((turn) => ({
                text: `${turn.speaker}: ${turn.text}`,
                speechMetadata: {
                  speaker: turn.speaker,
                  style: turn.style || 'Conversational host'
                }
              }))
            }
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: 'Alex',
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: hostAVoice } }
                  },
                  {
                    speaker: 'Sam',
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: hostBVoice } }
                  }
                ]
              }
            }
          }
        });

        const inline = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inline?.data) {
          throw new Error('Multi-speaker TTS returned no audio.');
        }

        const record: MultivoiceRouteRecord = {
          id: makeId('mvr'),
          mode: 'dual_podcast',
          prompt,
          selectedAgentId: 'dual-hosts',
          selectedAgentName: `Alex (${hostAVoice}) & Sam (${hostBVoice})`,
          voiceName: `${hostAVoice} + ${hostBVoice}`,
          ttsModel: DIALOGUE_TTS_MODEL,
          reasoningModel: REASONING_MODEL,
          routingReason: `Synthesized dual-speaker dialogue via ${DIALOGUE_TTS_MODEL}.`,
          responseText: dialogue.map((d) => `${d.speaker}: ${d.text}`).join('\n'),
          dialogue,
          audioBase64: inline.data,
          audioMimeType: inline.mimeType || 'audio/wav',
          latencyMs: Date.now() - started,
          createdAt: new Date().toISOString()
        };
        recordRoute(record);
        deps.appendProvenance(
          'MULTIVOICE_PODCAST',
          `Dual-speaker audio synthesized (${hostAVoice} + ${hostBVoice}, ${record.latencyMs}ms)`,
          'sovereign',
          'PROVED'
        );
        res.json({ record, state: getSnapshot() });
        return;
      }

      // Default: auto_persona
      const record = await runAutoPersonaRoute(prompt, agentId);
      res.json({ record, state: getSnapshot() });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/api/multivoice/transcribe-and-route', async (req: Request, res: Response) => {
    const audioBase64 = String(req.body?.audioBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const preferredAgentId =
      typeof req.body?.agentId === 'string' && req.body.agentId.trim()
        ? req.body.agentId.trim()
        : undefined;

    if (!audioBase64) {
      res.status(400).json({ error: 'Recorded or uploaded audio payload is required.' });
      return;
    }
    if (audioBase64.length > 10_000_000) {
      res.status(413).json({ error: 'Audio clip exceeds the 7.5 MB upload limit.' });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({ error: `Unsupported audio MIME type "${mimeType}".` });
      return;
    }

    try {
      const ai = getDefaultAi();
      const transcribeResp = await ai.models.generateContent({
        model: TRANSCRIBE_MODEL,
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: 'Transcribe this spoken audio accurately into plain text.' }
          ]
        }
      });

      const transcript = (transcribeResp.text || '').trim();
      if (!transcript) {
        res.status(422).json({ error: 'No clear speech was detected in the audio clip.' });
        return;
      }

      const record = await runAutoPersonaRoute(transcript, preferredAgentId, transcript);
      res.json({ record, transcript, state: getSnapshot() });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return router;
}
