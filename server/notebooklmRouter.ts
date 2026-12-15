import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import net from 'net';
import { Type } from '@google/genai';
import { formatApiError, getDefaultAi, getTtsBetaAi } from './geminiClients';
import type {
  McpToolDefinition,
  NlmCliEntry,
  NlmDialogueTurn,
  NlmFlashcard,
  NlmMindMapNode,
  NlmNotebook,
  NlmQuizQuestion,
  NlmSlide,
  NlmSource,
  NlmSourceKind,
  NlmStudioArtifact,
  NlmStudioArtifactType,
  NotebookLmTenantSnapshot
} from '../src/types/tenantHubTypes';

interface NotebookLmRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
}

const TEXT_MODEL = 'gemini-4-hydrogen';
const PODCAST_TTS_MODEL = 'gemini-3.8-flash-tts';

const ALLOWED_SOURCE_KINDS = new Set<NlmSourceKind>(['url', 'text', 'markdown', 'drive']);
const ALLOWED_ARTIFACT_TYPES = new Set<NlmStudioArtifactType>([
  'audio_overview',
  'briefing_doc',
  'flashcards',
  'quiz',
  'mind_map',
  'slide_deck'
]);

const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'notebook_list',
    description: 'List all notebooks provisioned in the active Google Tenant workspace.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'notebook_create',
    description: 'Create a new Google Tenant notebook for grounded sources and Studio artifacts.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Notebook title' },
        description: { type: 'string', description: 'Short notebook description' }
      },
      required: ['title']
    }
  },
  {
    name: 'source_add',
    description: 'Ingest a text note, Markdown document, Drive reference, or public HTTPS URL into a notebook.',
    inputSchema: {
      type: 'object',
      properties: {
        notebookId: { type: 'string', description: 'Target notebook ID (optional; defaults to active notebook)' },
        title: { type: 'string', description: 'Source label' },
        kind: { type: 'string', description: 'url | text | markdown | drive' },
        uri: { type: 'string', description: 'Optional public https:// URL or drive:// reference' },
        content: { type: 'string', description: 'Raw source text when kind is text/markdown' }
      },
      required: ['title']
    }
  },
  {
    name: 'notebook_query',
    description: 'Run a citation-backed RAG query over all sources in a notebook.',
    inputSchema: {
      type: 'object',
      properties: {
        notebookId: { type: 'string', description: 'Target notebook ID (optional)' },
        question: { type: 'string', description: 'Natural language question to answer from notebook sources' }
      },
      required: ['question']
    }
  },
  {
    name: 'studio_generate',
    description: 'Generate a NotebookLM Studio artifact (audio_overview, briefing_doc, flashcards, quiz, mind_map, slide_deck).',
    inputSchema: {
      type: 'object',
      properties: {
        notebookId: { type: 'string', description: 'Target notebook ID (optional)' },
        artifactType: {
          type: 'string',
          description: 'audio_overview | briefing_doc | flashcards | quiz | mind_map | slide_deck'
        },
        focus: { type: 'string', description: 'Optional editorial focus instruction' },
        synthesizeAudio: { type: 'boolean', description: 'Synthesize dual-speaker WAV when artifactType is audio_overview' }
      },
      required: ['artifactType']
    }
  },
  {
    name: 'artifact_list',
    description: 'List generated Studio artifacts for a notebook.',
    inputSchema: {
      type: 'object',
      properties: {
        notebookId: { type: 'string', description: 'Target notebook ID (optional)' }
      }
    }
  }
];

function wordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().trim();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipVersion = net.isIP(host.replace(/^\[|\]$/g, ''));
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    const normalized = host.replace(/^\[|\]$/g, '');
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('::ffff:127.') ||
      normalized.startsWith('::ffff:10.') ||
      normalized.startsWith('::ffff:169.254.') ||
      normalized.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }
  return false;
}

function stripHtmlToPlainText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchPublicUrlContent(rawUrl: string): Promise<{ title: string; text: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format. Provide a full https:// URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not permitted.');
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error('Private, loopback, and link-local hosts are blocked for security.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const resp = await fetch(parsed.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Camelot-NotebookLM-Tenant/1.0',
        Accept: 'text/html, text/plain, text/markdown, application/json'
      }
    });
    if (!resp.ok) {
      throw new Error(`Remote host returned HTTP ${resp.status}.`);
    }
    const finalUrl = new URL(resp.url || parsed.toString());
    if (isBlockedHost(finalUrl.hostname)) {
      throw new Error('Redirect to a restricted host was blocked.');
    }

    const rawText = (await resp.text()).slice(0, 180_000);
    const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? stripHtmlToPlainText(titleMatch[1]).slice(0, 110) : parsed.hostname;
    const cleanText = stripHtmlToPlainText(rawText).slice(0, 16_000);
    if (!cleanText) {
      throw new Error('Fetched URL did not contain extractable text content.');
    }
    return { title: title || parsed.hostname, text: cleanText };
  } finally {
    clearTimeout(timer);
  }
}

function createInitialState(): NotebookLmTenantSnapshot {
  const now = new Date().toISOString();
  const mainNotebook: NlmNotebook = {
    id: 'nb-camelot-tenant-core',
    title: 'Camelot Google Tenant Architecture',
    description:
      'Unified knowledge base uniting notebooklm-py programmatic automation, notebooklm-mcp-cli MCP tools, and Multivoice-router persona dispatch.',
    tenantScope: 'google-tenant://camelot-os',
    sources: [
      {
        id: 'src-nlm-py',
        title: 'notebooklm-py Programmatic API & Skill Spec',
        kind: 'markdown',
        uri: 'https://github.com/teng-lin/notebooklm-py',
        content:
          'notebooklm-py provides programmatic notebook lifecycle management (create, list, copy, rename, delete), bulk multi-format source ingestion (URLs, Drive docs, PDFs, notes), citation-grounded RAG chat, and structured Studio artifact exports including Audio Overviews, Flashcards, Quizzes, Mind Maps, Briefing Docs, and Slide Decks.',
        wordCount: 44,
        addedAt: now
      },
      {
        id: 'src-nlm-mcp',
        title: 'notebooklm-mcp-cli Dual CLI & MCP Protocol',
        kind: 'markdown',
        uri: 'https://github.com/Cyberdad247/notebooklm-mcp-cli',
        content:
          'notebooklm-mcp-cli bridges Google NotebookLM with both a shell-friendly nlm CLI and a Model Context Protocol (MCP) JSON-RPC server so AI coding agents like Gemini CLI, Claude Code, and Cursor can query grounded notebooks, add sources, and synthesize Studio artifacts without manual browser workflows.',
        wordCount: 44,
        addedAt: now
      },
      {
        id: 'src-multivoice',
        title: 'Multivoice-router & Arthur Orchestration Blueprint',
        kind: 'markdown',
        uri: 'https://github.com/Cyberdad247/Multivoice-router',
        content:
          'Multivoice-router routes user voice and text intents through a central orchestrator (Arthur) to specialist Knight personas with distinct acoustic timbres. It supports fast single-speaker TTS (gemini-3.8-flash-lite-tts), dual-speaker podcast screenplay synthesis (gemini-3.8-flash-tts), pre-recorded audio transcription (gemini-3.5-transcribe), and live bidirectional voice (gemini-4-live).',
        wordCount: 43,
        addedAt: now
      }
    ],
    artifacts: [
      {
        id: 'art-initial-mindmap',
        type: 'mind_map',
        title: 'Google Tenant Unified Fabric Map',
        createdAt: now,
        model: TEXT_MODEL,
        sourceCount: 3,
        mindMap: {
          label: 'Camelot Google Tenant',
          children: [
            {
              label: 'notebooklm-py Core',
              children: [
                { label: 'Multi-Notebook Lifecycle' },
                { label: 'Source Ingestion (URL · Drive · MD)' },
                { label: 'Studio Artifacts (Audio · Quiz · Cards)' }
              ]
            },
            {
              label: 'notebooklm-mcp-cli',
              children: [
                { label: 'JSON-RPC 2.0 /api/notebooklm/mcp' },
                { label: 'nlm & notebooklm CLI Workbench' },
                { label: 'Agent SKILL.md & mcp.json Export' }
              ]
            },
            {
              label: 'Multivoice-router',
              children: [
                { label: 'Arthur Intent Router' },
                { label: 'Dual-Host Podcast WAV (3.8 Flash TTS)' },
                { label: 'Audio STT -> Agent -> Speech Loop' }
              ]
            }
          ]
        }
      }
    ],
    chat: [
      {
        id: 'chat-seed-1',
        role: 'assistant',
        text: 'Google Tenant NotebookLM workspace ready. Ask any question across your 3 attached sources, run `nlm` / `notebooklm` CLI commands, or invoke MCP tools directly.',
        citations: [
          'notebooklm-py Programmatic API & Skill Spec',
          'notebooklm-mcp-cli Dual CLI & MCP Protocol'
        ],
        createdAt: now
      }
    ],
    updatedAt: now
  };

  return {
    tenant: {
      provider: 'Google Tenant · Gemini + Firebase Auth',
      workspaceDomain: 'camelot-os.google.tenant',
      mcpEndpoint: '/api/notebooklm/mcp',
      cliDialects: ['notebooklm (notebooklm-py)', 'nlm (notebooklm-mcp-cli)'],
      protocolVersion: 'MCP 2025-03-26 · JSON-RPC 2.0'
    },
    activeNotebookId: mainNotebook.id,
    notebooks: [mainNotebook],
    mcpTools: MCP_TOOLS,
    cliHistory: [
      {
        id: 'cli-boot',
        command: 'nlm status --json',
        output: JSON.stringify(
          {
            tenant: 'google-tenant://camelot-os',
            activeNotebook: mainNotebook.id,
            notebooks: 1,
            mcpTools: MCP_TOOLS.length,
            status: 'CONNECTED'
          },
          null,
          2
        ),
        ok: true,
        executedAt: now
      }
    ],
    updatedAt: now
  };
}

export function createNotebookLmRouter(deps: NotebookLmRouterDeps) {
  const router = express.Router();
  const state = createInitialState();

  function touch() {
    state.updatedAt = new Date().toISOString();
  }

  function findNotebook(notebookId?: string): NlmNotebook {
    if (notebookId) {
      const found = state.notebooks.find((n) => n.id === notebookId);
      if (found) return found;
    }
    return (
      state.notebooks.find((n) => n.id === state.activeNotebookId) || state.notebooks[0]
    );
  }

  function formatSourcesContext(nb: NlmNotebook): string {
    if (nb.sources.length === 0) {
      return '[No sources attached yet.]';
    }
    return nb.sources
      .map(
        (s, idx) =>
          `### Source [${idx + 1}]: ${s.title} (${s.kind}${s.uri ? ` · ${s.uri}` : ''})\n${s.content.slice(0, 6000)}`
      )
      .join('\n\n---\n\n');
  }

  async function queryNotebookRag(nb: NlmNotebook, question: string): Promise<{
    answer: string;
    citations: string[];
  }> {
    const ai = getDefaultAi();
    const sourcesContext = formatSourcesContext(nb);
    const response = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: `Notebook: ${nb.title}\n\nSources:\n${sourcesContext}\n\nUser Question: ${question}`,
      config: {
        systemInstruction:
          'You are Google Tenant NotebookLM RAG Engine. Answer strictly from the provided notebook sources. Cite sources inline as [1], [2], etc. Be crisp, accurate, and actionable. If information is not in the sources, explicitly state that gap.'
      }
    });
    const answer = (response.text || '').trim();
    if (!answer) {
      throw new Error('Model returned an empty answer.');
    }
    const citations = nb.sources
      .filter((_s, idx) => answer.includes(`[${idx + 1}]`))
      .map((s) => s.title);
    const resolvedCitations =
      citations.length > 0 ? citations : nb.sources.slice(0, 2).map((s) => s.title);

    const now = new Date().toISOString();
    nb.chat.push(
      { id: makeId('q'), role: 'user', text: question, citations: [], createdAt: now },
      { id: makeId('a'), role: 'assistant', text: answer, citations: resolvedCitations, createdAt: now }
    );
    if (nb.chat.length > 24) nb.chat = nb.chat.slice(-24);
    nb.updatedAt = now;
    touch();
    return { answer, citations: resolvedCitations };
  }

  async function generateStudioArtifact(
    nb: NlmNotebook,
    artifactType: NlmStudioArtifactType,
    focus = '',
    synthesizeAudio = true
  ): Promise<NlmStudioArtifact> {
    const ai = getDefaultAi();
    const sourcesContext = formatSourcesContext(nb);
    const focusClause = focus.trim() ? `\nEditorial focus: ${focus.trim()}` : '';
    const now = new Date().toISOString();

    if (artifactType === 'briefing_doc') {
      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: `Notebook: ${nb.title}\n${sourcesContext}${focusClause}\n\nProduce a crisp executive Briefing Document with: Executive Summary, Key Architectural Pillars, Risk/Tradeoff Matrix, and Recommended Next Actions.`,
        config: {
          systemInstruction:
            'You are NotebookLM Studio Briefing Generator. Use clean Markdown and inline source numbers [1], [2].'
        }
      });
      const artifact: NlmStudioArtifact = {
        id: makeId('art'),
        type: 'briefing_doc',
        title: `Briefing Doc · ${nb.title}`,
        createdAt: now,
        model: TEXT_MODEL,
        sourceCount: nb.sources.length,
        markdown: (resp.text || '').trim()
      };
      nb.artifacts.unshift(artifact);
      nb.updatedAt = now;
      touch();
      return artifact;
    }

    if (artifactType === 'flashcards') {
      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: `Notebook: ${nb.title}\n${sourcesContext}${focusClause}\n\nGenerate 6 high-signal study flashcards grounded in these sources.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING, description: 'Concise question or concept prompt' },
                back: { type: Type.STRING, description: 'Clear, accurate answer grounded in sources' },
                citation: { type: Type.STRING, description: 'Source title referenced' }
              },
              required: ['front', 'back', 'citation']
            }
          }
        }
      });
      const flashcards = JSON.parse((resp.text || '[]').trim()) as NlmFlashcard[];
      const artifact: NlmStudioArtifact = {
        id: makeId('art'),
        type: 'flashcards',
        title: `Flashcards (${flashcards.length}) · ${nb.title}`,
        createdAt: now,
        model: TEXT_MODEL,
        sourceCount: nb.sources.length,
        flashcards
      };
      nb.artifacts.unshift(artifact);
      nb.updatedAt = now;
      touch();
      return artifact;
    }

    if (artifactType === 'quiz') {
      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: `Notebook: ${nb.title}\n${sourcesContext}${focusClause}\n\nGenerate 5 multiple-choice quiz questions (4 options each) testing mastery of these sources.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER, description: '0-based index of the correct option' },
                explanation: { type: Type.STRING }
              },
              required: ['question', 'options', 'correctIndex', 'explanation']
            }
          }
        }
      });
      const quiz = JSON.parse((resp.text || '[]').trim()) as NlmQuizQuestion[];
      const artifact: NlmStudioArtifact = {
        id: makeId('art'),
        type: 'quiz',
        title: `Interactive Quiz (${quiz.length}Q) · ${nb.title}`,
        createdAt: now,
        model: TEXT_MODEL,
        sourceCount: nb.sources.length,
        quiz
      };
      nb.artifacts.unshift(artifact);
      nb.updatedAt = now;
      touch();
      return artifact;
    }

    if (artifactType === 'mind_map') {
      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: `Notebook: ${nb.title}\n${sourcesContext}${focusClause}\n\nGenerate a hierarchical mind map with 1 root label, 3-4 primary branches, and 2-3 concise leaf nodes per branch.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              children: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    children: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING }
                        },
                        required: ['label']
                      }
                    }
                  },
                  required: ['label', 'children']
                }
              }
            },
            required: ['label', 'children']
          }
        }
      });
      const mindMap = JSON.parse((resp.text || '{}').trim()) as NlmMindMapNode;
      const artifact: NlmStudioArtifact = {
        id: makeId('art'),
        type: 'mind_map',
        title: `Mind Map · ${nb.title}`,
        createdAt: now,
        model: TEXT_MODEL,
        sourceCount: nb.sources.length,
        mindMap
      };
      nb.artifacts.unshift(artifact);
      nb.updatedAt = now;
      touch();
      return artifact;
    }

    if (artifactType === 'slide_deck') {
      const resp = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: `Notebook: ${nb.title}\n${sourcesContext}${focusClause}\n\nGenerate a 5-slide executive presentation deck outline with concise bullet points and speaker notes.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                speakerNotes: { type: Type.STRING }
              },
              required: ['title', 'bullets', 'speakerNotes']
            }
          }
        }
      });
      const slides = JSON.parse((resp.text || '[]').trim()) as NlmSlide[];
      const artifact: NlmStudioArtifact = {
        id: makeId('art'),
        type: 'slide_deck',
        title: `Slide Deck (${slides.length} Slides) · ${nb.title}`,
        createdAt: now,
        model: TEXT_MODEL,
        sourceCount: nb.sources.length,
        slides
      };
      nb.artifacts.unshift(artifact);
      nb.updatedAt = now;
      touch();
      return artifact;
    }

    // Default: audio_overview (NotebookLM Dual-Host Podcast Script + Playable Gemini 3.8 Flash TTS WAV)
    const scriptResp = await ai.models.generateContent({
      model: TEXT_MODEL,
      contents: `Notebook: ${nb.title}\n${sourcesContext}${focusClause}\n\nWrite a crisp, lively 6-turn NotebookLM Audio Overview podcast dialogue between two hosts named Alex and Sam. Keep each turn 1-2 engaging spoken sentences (under 35 words each) so the total audio is punchy and clear. You may include natural cues like <breath> or |mhm| sparingly.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              speaker: { type: Type.STRING, description: 'Either Alex or Sam' },
              text: { type: Type.STRING, description: 'Spoken line without speaker prefix' },
              style: { type: Type.STRING, description: 'Brief vocal direction, e.g. Curious and warm' }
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
      .slice(0, 8)
      .map((t, idx) => ({
        speaker: t.speaker === 'Sam' || idx % 2 === 1 ? 'Sam' : 'Alex',
        text: (t.text || '').replace(/^(Alex|Sam)\s*:\s*/i, '').trim(),
        style:
          t.style ||
          (idx % 2 === 0 ? 'Enthusiastic, articulate tech podcast host' : 'Curious, warm analyst co-host')
      }));

    let audioBase64: string | undefined;
    let audioMimeType: string | undefined;

    if (synthesizeAudio && dialogue.length >= 2) {
      const ttsAi = getTtsBetaAi();
      const ttsParts = dialogue.map((turn) => ({
        text: `${turn.speaker}: ${turn.text}`,
        speechMetadata: {
          speaker: turn.speaker,
          style: turn.style || 'Clear conversational podcast host'
        }
      }));

      const ttsResponse = await ttsAi.models.generateContent({
        model: PODCAST_TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: ttsParts
          }
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: 'Alex',
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }
                },
                {
                  speaker: 'Sam',
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
                }
              ]
            }
          }
        }
      });

      const inlineData = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (inlineData?.data) {
        audioBase64 = inlineData.data;
        audioMimeType = inlineData.mimeType || 'audio/wav';
      }
    }

    const artifact: NlmStudioArtifact = {
      id: makeId('art'),
      type: 'audio_overview',
      title: `Audio Overview · ${nb.title}`,
      createdAt: now,
      model: TEXT_MODEL,
      audioModel: audioBase64 ? PODCAST_TTS_MODEL : undefined,
      sourceCount: nb.sources.length,
      dialogue,
      audioBase64,
      audioMimeType
    };
    nb.artifacts.unshift(artifact);
    nb.updatedAt = now;
    touch();
    return artifact;
  }

  /* ---------- REST ROUTES ---------- */

  router.get('/api/notebooklm/state', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(state);
  });

  router.post('/api/notebooklm/notebooks', (req: Request, res: Response) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const description = String(req.body?.description || '').trim().slice(0, 320);
    const cloneFromId = typeof req.body?.cloneFromId === 'string' ? req.body.cloneFromId : '';
    const tenantEmail = String(req.body?.tenantEmail || '').trim().slice(0, 120);

    if (!title) {
      res.status(400).json({ error: 'Notebook title is required.' });
      return;
    }

    const now = new Date().toISOString();
    const donor = cloneFromId ? state.notebooks.find((n) => n.id === cloneFromId) : undefined;
    const nb: NlmNotebook = {
      id: makeId('nb'),
      title,
      description:
        description ||
        (donor
          ? `Cloned from ${donor.title}`
          : 'Google Tenant notebook for grounded research, MCP queries, and Studio synthesis.'),
      tenantScope: tenantEmail ? `google-tenant://${tenantEmail}` : 'google-tenant://camelot-os',
      sources: donor ? donor.sources.map((s) => ({ ...s, id: makeId('src') })) : [],
      artifacts: donor ? donor.artifacts.map((a) => ({ ...a, id: makeId('art') })) : [],
      chat: [],
      updatedAt: now
    };

    state.notebooks.unshift(nb);
    state.activeNotebookId = nb.id;
    touch();

    deps.appendProvenance('NOTEBOOKLM_TENANT', `Created notebook "${nb.title}" (${nb.id})`, 'success', 'ATTESTED');
    deps.broadcast();
    res.status(201).json({ notebook: nb, state });
  });

  router.patch('/api/notebooklm/notebooks/:id', (req: Request, res: Response) => {
    const nb = state.notebooks.find((n) => n.id === req.params.id);
    if (!nb) {
      res.status(404).json({ error: 'Notebook not found.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      nb.title = req.body.title.trim().slice(0, 120);
    }
    if (typeof req.body?.description === 'string') {
      nb.description = req.body.description.trim().slice(0, 320);
    }
    if (req.body?.activate === true) {
      state.activeNotebookId = nb.id;
    }
    nb.updatedAt = new Date().toISOString();
    touch();
    res.json({ notebook: nb, state });
  });

  router.delete('/api/notebooklm/notebooks/:id', (req: Request, res: Response) => {
    if (state.notebooks.length <= 1) {
      res.status(400).json({ error: 'At least one tenant notebook must remain active.' });
      return;
    }
    const idx = state.notebooks.findIndex((n) => n.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Notebook not found.' });
      return;
    }
    const [removed] = state.notebooks.splice(idx, 1);
    if (state.activeNotebookId === removed.id) {
      state.activeNotebookId = state.notebooks[0].id;
    }
    touch();
    res.json({ deletedId: removed.id, state });
  });

  router.post('/api/notebooklm/sources', async (req: Request, res: Response) => {
    const nb = findNotebook(typeof req.body?.notebookId === 'string' ? req.body.notebookId : undefined);
    const kind = String(req.body?.kind || 'text') as NlmSourceKind;
    if (!ALLOWED_SOURCE_KINDS.has(kind)) {
      res.status(400).json({ error: 'Invalid source kind. Use url, text, markdown, or drive.' });
      return;
    }

    try {
      let title = String(req.body?.title || '').trim().slice(0, 140);
      let uri = typeof req.body?.uri === 'string' ? req.body.uri.trim().slice(0, 500) : undefined;
      let content = String(req.body?.content || '').trim().slice(0, 24_000);

      if (kind === 'url') {
        if (!uri) {
          res.status(400).json({ error: 'A valid public https:// URL is required.' });
          return;
        }
        const fetched = await fetchPublicUrlContent(uri);
        title = title || fetched.title;
        content = content || fetched.text;
      } else if (!content) {
        res.status(400).json({ error: 'Source text content is required.' });
        return;
      }

      const source: NlmSource = {
        id: makeId('src'),
        title: title || `Untitled ${kind} source`,
        kind,
        uri,
        content,
        wordCount: wordCount(content),
        addedAt: new Date().toISOString()
      };

      nb.sources.unshift(source);
      nb.updatedAt = source.addedAt;
      touch();

      deps.appendProvenance(
        'NOTEBOOKLM_SOURCE',
        `Ingested ${kind.toUpperCase()} source "${source.title}" into ${nb.title}`,
        'info',
        'ATTESTED'
      );
      deps.broadcast();
      res.status(201).json({ source, state });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to ingest source.';
      res.status(400).json({ error: msg });
    }
  });

  router.delete('/api/notebooklm/sources/:notebookId/:sourceId', (req: Request, res: Response) => {
    const nb = state.notebooks.find((n) => n.id === req.params.notebookId);
    if (!nb) {
      res.status(404).json({ error: 'Notebook not found.' });
      return;
    }
    nb.sources = nb.sources.filter((s) => s.id !== req.params.sourceId);
    nb.updatedAt = new Date().toISOString();
    touch();
    res.json({ state });
  });

  router.post('/api/notebooklm/chat', async (req: Request, res: Response) => {
    const nb = findNotebook(typeof req.body?.notebookId === 'string' ? req.body.notebookId : undefined);
    const question = String(req.body?.question || '').trim().slice(0, 2000);
    if (!question) {
      res.status(400).json({ error: 'Question cannot be empty.' });
      return;
    }
    try {
      const result = await queryNotebookRag(nb, question);
      deps.appendProvenance('NOTEBOOKLM_RAG', `Grounded query answered for "${nb.title}"`, 'success', 'ATTESTED');
      res.json({ ...result, state });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  router.post('/api/notebooklm/studio/generate', async (req: Request, res: Response) => {
    const nb = findNotebook(typeof req.body?.notebookId === 'string' ? req.body.notebookId : undefined);
    const artifactType = String(req.body?.artifactType || 'audio_overview') as NlmStudioArtifactType;
    const focus = String(req.body?.focus || '').trim().slice(0, 600);
    const synthesizeAudio = req.body?.synthesizeAudio !== false;

    if (!ALLOWED_ARTIFACT_TYPES.has(artifactType)) {
      res.status(400).json({ error: 'Unsupported Studio artifact type.' });
      return;
    }

    try {
      const artifact = await generateStudioArtifact(nb, artifactType, focus, synthesizeAudio);
      deps.appendProvenance(
        'NOTEBOOKLM_STUDIO',
        `Generated ${artifactType} artifact for "${nb.title}"${artifact.audioBase64 ? ' (+ WAV audio)' : ''}`,
        'sovereign',
        'PROVED'
      );
      deps.broadcast();
      res.status(201).json({ artifact, state });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  /* ---------- REAL JSON-RPC 2.0 MCP SERVER ENDPOINT (notebooklm-mcp-cli) ---------- */
  router.post('/api/notebooklm/mcp', async (req: Request, res: Response) => {
    const id = req.body?.id ?? null;
    const method = String(req.body?.method || '');
    const params = (req.body?.params && typeof req.body.params === 'object' ? req.body.params : {}) as Record<
      string,
      unknown
    >;

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: {
            name: 'camelot-notebooklm-mcp',
            version: '1.0.0'
          },
          capabilities: { tools: {} }
        }
      });
      return;
    }

    if (method === 'tools/list') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOLS }
      });
      return;
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '');
      const args = (params.arguments && typeof params.arguments === 'object'
        ? params.arguments
        : {}) as Record<string, unknown>;

      try {
        let payload: unknown;
        if (toolName === 'notebook_list') {
          payload = state.notebooks.map((n) => ({
            id: n.id,
            title: n.title,
            active: n.id === state.activeNotebookId,
            sources: n.sources.length,
            artifacts: n.artifacts.length,
            updatedAt: n.updatedAt
          }));
        } else if (toolName === 'notebook_create') {
          const title = String(args.title || '').trim().slice(0, 120);
          if (!title) throw new Error('Argument "title" is required.');
          const now = new Date().toISOString();
          const nb: NlmNotebook = {
            id: makeId('nb'),
            title,
            description: String(args.description || 'Created via MCP tool call').slice(0, 260),
            tenantScope: 'google-tenant://camelot-os',
            sources: [],
            artifacts: [],
            chat: [],
            updatedAt: now
          };
          state.notebooks.unshift(nb);
          state.activeNotebookId = nb.id;
          touch();
          payload = { created: nb.id, title: nb.title };
        } else if (toolName === 'source_add') {
          const nb = findNotebook(typeof args.notebookId === 'string' ? args.notebookId : undefined);
          const kind = (String(args.kind || 'text') as NlmSourceKind);
          if (!ALLOWED_SOURCE_KINDS.has(kind)) throw new Error('Invalid kind.');
          let title = String(args.title || '').trim().slice(0, 140);
          const uri = typeof args.uri === 'string' ? args.uri.trim() : undefined;
          let content = String(args.content || '').trim().slice(0, 20_000);
          if (kind === 'url' && uri) {
            const fetched = await fetchPublicUrlContent(uri);
            title = title || fetched.title;
            content = content || fetched.text;
          }
          if (!content) throw new Error('Source content or public URL is required.');
          const src: NlmSource = {
            id: makeId('src'),
            title: title || 'MCP Source',
            kind,
            uri,
            content,
            wordCount: wordCount(content),
            addedAt: new Date().toISOString()
          };
          nb.sources.unshift(src);
          nb.updatedAt = src.addedAt;
          touch();
          payload = { notebookId: nb.id, sourceId: src.id, title: src.title, wordCount: src.wordCount };
        } else if (toolName === 'notebook_query') {
          const nb = findNotebook(typeof args.notebookId === 'string' ? args.notebookId : undefined);
          const question = String(args.question || '').trim().slice(0, 1500);
          if (!question) throw new Error('Argument "question" is required.');
          payload = await queryNotebookRag(nb, question);
        } else if (toolName === 'studio_generate') {
          const nb = findNotebook(typeof args.notebookId === 'string' ? args.notebookId : undefined);
          const artifactType = String(args.artifactType || 'briefing_doc') as NlmStudioArtifactType;
          if (!ALLOWED_ARTIFACT_TYPES.has(artifactType)) throw new Error('Unsupported artifactType.');
          const focus = String(args.focus || '');
          const synthesizeAudio = args.synthesizeAudio === true;
          const art = await generateStudioArtifact(nb, artifactType, focus, synthesizeAudio);
          payload = {
            id: art.id,
            type: art.type,
            title: art.title,
            hasAudio: Boolean(art.audioBase64),
            createdAt: art.createdAt
          };
        } else if (toolName === 'artifact_list') {
          const nb = findNotebook(typeof args.notebookId === 'string' ? args.notebookId : undefined);
          payload = nb.artifacts.map((a) => ({
            id: a.id,
            type: a.type,
            title: a.title,
            hasAudio: Boolean(a.audioBase64),
            createdAt: a.createdAt
          }));
        } else {
          res.status(400).json({
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Unknown MCP tool "${toolName}"` }
          });
          return;
        }

        deps.appendProvenance('NOTEBOOKLM_MCP', `MCP tools/call ${toolName} succeeded`, 'command', 'PROVED');
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
            structuredContent: payload,
            state
          }
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        res.status(400).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: msg }
        });
      }
      return;
    }

    res.status(400).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported JSON-RPC method "${method}"` }
    });
  });

  /* ---------- SAFE PURE-TS CLI PARSER (notebooklm-py & nlm CLI DIALECTS) ---------- */
  router.post('/api/notebooklm/cli', async (req: Request, res: Response) => {
    const rawCommand = String(req.body?.command || '').trim().slice(0, 600);
    if (!rawCommand) {
      res.status(400).json({ error: 'Command string is required.' });
      return;
    }

    // Tokenize quoted strings safely without shell execution
    const tokens =
      rawCommand.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((t) => t.replace(/^"|"$/g, '')) || [];
    const prefix = tokens[0]?.toLowerCase() || '';
    const args = prefix === 'nlm' || prefix === 'notebooklm' ? tokens.slice(1) : tokens;
    const sub = (args[0] || 'help').toLowerCase();

    const record = (output: string, ok: boolean): NlmCliEntry => {
      const entry: NlmCliEntry = {
        id: makeId('cli'),
        command: rawCommand,
        output,
        ok,
        executedAt: new Date().toISOString()
      };
      state.cliHistory.unshift(entry);
      if (state.cliHistory.length > 20) state.cliHistory = state.cliHistory.slice(0, 20);
      touch();
      return entry;
    };

    try {
      if (sub === 'help') {
        const entry = record(
          [
            'Supported CLI commands (notebooklm-py & nlm dialects):',
            '  nlm status                          -> Show Google Tenant & active notebook',
            '  nlm list | notebooklm list          -> List all tenant notebooks',
            '  nlm create "Title"                  -> Create and select a notebook',
            '  nlm use <notebook_id>               -> Switch active notebook',
            '  nlm source add https://...          -> Fetch & ingest public URL source',
            '  nlm ask "Your question"             -> Grounded RAG query over sources',
            '  nlm studio <briefing_doc|flashcards|quiz|mind_map|slide_deck|audio_overview>',
            '  nlm mcp tools                       -> List JSON-RPC 2.0 MCP tool definitions'
          ].join('\n'),
          true
        );
        res.json({ entry, state });
        return;
      }

      if (sub === 'status') {
        const active = findNotebook();
        const entry = record(
          JSON.stringify(
            {
              tenant: state.tenant.workspaceDomain,
              activeNotebook: { id: active.id, title: active.title, sources: active.sources.length },
              totalNotebooks: state.notebooks.length,
              mcpEndpoint: state.tenant.mcpEndpoint
            },
            null,
            2
          ),
          true
        );
        res.json({ entry, state });
        return;
      }

      if (sub === 'list' || (sub === 'notebook' && args[1]?.toLowerCase() === 'list')) {
        const entry = record(
          JSON.stringify(
            state.notebooks.map((n) => ({
              id: n.id,
              title: n.title,
              active: n.id === state.activeNotebookId,
              sources: n.sources.length,
              artifacts: n.artifacts.length
            })),
            null,
            2
          ),
          true
        );
        res.json({ entry, state });
        return;
      }

      if (sub === 'create' || (sub === 'notebook' && args[1]?.toLowerCase() === 'create')) {
        const title = (sub === 'notebook' ? args.slice(2) : args.slice(1)).join(' ').trim();
        if (!title) throw new Error('Usage: nlm create "My Research Notebook"');
        const now = new Date().toISOString();
        const nb: NlmNotebook = {
          id: makeId('nb'),
          title: title.slice(0, 120),
          description: 'Provisioned via CLI workbench',
          tenantScope: 'google-tenant://camelot-os',
          sources: [],
          artifacts: [],
          chat: [],
          updatedAt: now
        };
        state.notebooks.unshift(nb);
        state.activeNotebookId = nb.id;
        touch();
        const entry = record(`Created and selected notebook ${nb.id}: "${nb.title}"`, true);
        res.json({ entry, state });
        return;
      }

      if (sub === 'use') {
        const targetId = args[1];
        const found = state.notebooks.find((n) => n.id === targetId);
        if (!found) throw new Error(`Notebook "${targetId || ''}" not found. Run "nlm list".`);
        state.activeNotebookId = found.id;
        touch();
        const entry = record(`Active notebook switched to ${found.id} (${found.title})`, true);
        res.json({ entry, state });
        return;
      }

      if (sub === 'source' && args[1]?.toLowerCase() === 'add') {
        const rest = args.slice(2).filter((t) => t !== '--url');
        const candidate = rest.join(' ').trim();
        if (!candidate) throw new Error('Usage: nlm source add https://example.com or "Note text"');
        const nb = findNotebook();
        if (/^https?:\/\//i.test(candidate)) {
          const fetched = await fetchPublicUrlContent(candidate);
          const src: NlmSource = {
            id: makeId('src'),
            title: fetched.title,
            kind: 'url',
            uri: candidate,
            content: fetched.text,
            wordCount: wordCount(fetched.text),
            addedAt: new Date().toISOString()
          };
          nb.sources.unshift(src);
          nb.updatedAt = src.addedAt;
          touch();
          const entry = record(`Ingested URL source ${src.id}: "${src.title}" (${src.wordCount} words)`, true);
          res.json({ entry, state });
          return;
        }
        const src: NlmSource = {
          id: makeId('src'),
          title: candidate.slice(0, 48),
          kind: 'text',
          content: candidate,
          wordCount: wordCount(candidate),
          addedAt: new Date().toISOString()
        };
        nb.sources.unshift(src);
        nb.updatedAt = src.addedAt;
        touch();
        const entry = record(`Added text source ${src.id} (${src.wordCount} words) to ${nb.title}`, true);
        res.json({ entry, state });
        return;
      }

      if (sub === 'ask' || sub === 'chat') {
        const question = args.slice(1).join(' ').trim();
        if (!question) throw new Error('Usage: nlm ask "Summarize key takeaways"');
        const nb = findNotebook();
        const result = await queryNotebookRag(nb, question);
        const entry = record(
          `${result.answer}\n\n[Citations: ${result.citations.join(', ')}]`,
          true
        );
        res.json({ entry, state });
        return;
      }

      if (sub === 'studio' || sub === 'generate') {
        const requested = (args[1] || 'briefing_doc').toLowerCase() as NlmStudioArtifactType;
        if (!ALLOWED_ARTIFACT_TYPES.has(requested)) {
          throw new Error(
            'Valid Studio artifacts: audio_overview, briefing_doc, flashcards, quiz, mind_map, slide_deck'
          );
        }
        const nb = findNotebook();
        const focus = args.slice(2).join(' ').trim();
        const art = await generateStudioArtifact(nb, requested, focus, requested === 'audio_overview');
        const entry = record(
          `Generated ${art.type} artifact ${art.id}: "${art.title}"${art.audioBase64 ? ' [WAV synthesized]' : ''}`,
          true
        );
        res.json({ entry, state });
        return;
      }

      if (sub === 'mcp') {
        const entry = record(
          JSON.stringify(
            {
              endpoint: state.tenant.mcpEndpoint,
              protocol: state.tenant.protocolVersion,
              tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description }))
            },
            null,
            2
          ),
          true
        );
        res.json({ entry, state });
        return;
      }

      const entry = record(`Unknown subcommand "${sub}". Run "nlm help" for available commands.`, false);
      res.json({ entry, state });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const entry = record(`Error: ${msg}`, false);
      res.status(400).json({ entry, error: msg, state });
    }
  });

  return router;
}
