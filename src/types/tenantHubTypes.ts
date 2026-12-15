/* ================= GOOGLE TENANT NOTEBOOKLM (notebooklm-py + notebooklm-mcp-cli) ================= */

export type NlmSourceKind = 'url' | 'text' | 'markdown' | 'drive';

export type NlmStudioArtifactType =
  | 'audio_overview'
  | 'briefing_doc'
  | 'flashcards'
  | 'quiz'
  | 'mind_map'
  | 'slide_deck';

export interface NlmSource {
  id: string;
  title: string;
  kind: NlmSourceKind;
  uri?: string;
  content: string;
  wordCount: number;
  addedAt: string;
}

export interface NlmFlashcard {
  front: string;
  back: string;
  citation: string;
}

export interface NlmQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface NlmMindMapNode {
  label: string;
  children?: NlmMindMapNode[];
}

export interface NlmSlide {
  title: string;
  bullets: string[];
  speakerNotes: string;
}

export interface NlmDialogueTurn {
  speaker: 'Alex' | 'Sam';
  text: string;
  style?: string;
}

export interface NlmStudioArtifact {
  id: string;
  type: NlmStudioArtifactType;
  title: string;
  createdAt: string;
  model: string;
  sourceCount: number;
  markdown?: string;
  flashcards?: NlmFlashcard[];
  quiz?: NlmQuizQuestion[];
  mindMap?: NlmMindMapNode;
  slides?: NlmSlide[];
  dialogue?: NlmDialogueTurn[];
  audioBase64?: string;
  audioMimeType?: string;
  audioModel?: string;
}

export interface NlmChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations: string[];
  createdAt: string;
}

export interface NlmNotebook {
  id: string;
  title: string;
  description: string;
  tenantScope: string;
  sources: NlmSource[];
  artifacts: NlmStudioArtifact[];
  chat: NlmChatTurn[];
  updatedAt: string;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}

export interface NlmCliEntry {
  id: string;
  command: string;
  output: string;
  ok: boolean;
  executedAt: string;
}

export interface NotebookLmTenantSnapshot {
  tenant: {
    provider: 'Google Tenant · Gemini + Firebase Auth';
    workspaceDomain: string;
    mcpEndpoint: string;
    cliDialects: string[];
    protocolVersion: string;
  };
  activeNotebookId: string;
  notebooks: NlmNotebook[];
  mcpTools: McpToolDefinition[];
  cliHistory: NlmCliEntry[];
  updatedAt: string;
}

/* ================= MULTIVOICE ROUTER (Multivoice-router) ================= */

export type GeminiVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export type MultivoiceRouteMode =
  | 'auto_persona'
  | 'single_tts'
  | 'dual_podcast'
  | 'stt_route';

export interface VoiceAgentProfile {
  id: string;
  name: string;
  role: string;
  voiceName: GeminiVoiceName;
  styleDirective: string;
  stratum: string;
  accentColor: string;
  specialties: string[];
}

export interface MultivoiceRouteRecord {
  id: string;
  mode: MultivoiceRouteMode;
  prompt: string;
  transcribedInput?: string;
  selectedAgentId: string;
  selectedAgentName: string;
  voiceName: string;
  ttsModel: string;
  reasoningModel: string;
  routingReason: string;
  responseText: string;
  dialogue?: NlmDialogueTurn[];
  audioBase64?: string;
  audioMimeType?: string;
  latencyMs: number;
  createdAt: string;
}

export interface MultivoiceRouterSnapshot {
  orchestrator: string;
  voices: GeminiVoiceName[];
  agents: VoiceAgentProfile[];
  metrics: {
    totalRoutes: number;
    avgLatencyMs: number;
    lastModel: string;
  };
  history: MultivoiceRouteRecord[];
  updatedAt: string;
}
