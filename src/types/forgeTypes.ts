export type WorldTreeChapterId = 'hero' | 'apex' | 'brains' | 'ouroboros' | 'rivers' | 'nexus';

/* ================= 01. APEX: openai/skills ================= */

export interface SkillScriptRef {
  name: string;
  language: string;
  summary: string;
  snippet: string;
}

export interface SkillDocRef {
  path: string;
  summary: string;
}

export interface SkillRecord {
  id: string;
  name: string;
  description: string;
  license: string;
  category: 'orchestration' | 'knowledge' | 'memory' | 'motion' | 'security';
  instructionsMarkdown: string;
  constraints: string[];
  scripts: SkillScriptRef[];
  references: SkillDocRef[];
  createdBy: 'system' | 'user' | 'hermes';
  runCount: number;
  updatedAt: string;
}

export interface SkillRunResult {
  skillId: string;
  skillName: string;
  prompt: string;
  outputMarkdown: string;
  model: string;
  elapsedMs: number;
  executedAt: string;
}

/* ================= 02. CANOPY: open-notebook & boilerplate ================= */

export type NotebookSourceType = 'markdown' | 'note' | 'vfs';
export type NotebookSynthesisMode = 'brief' | 'faq' | 'podcast';

export interface NotebookSource {
  id: string;
  title: string;
  type: NotebookSourceType;
  content: string;
  wordCount: number;
  addedAt: string;
}

export interface NotebookArtifact {
  id: string;
  mode: NotebookSynthesisMode;
  title: string;
  outputMarkdown: string;
  sourceCount: number;
  model: string;
  createdAt: string;
}

export interface NotebookRecord {
  id: string;
  title: string;
  description: string;
  sources: NotebookSource[];
  artifacts: NotebookArtifact[];
  updatedAt: string;
}

/* ================= 03. OUROBOROS: NousResearch/hermes-agent ================= */

export interface HermesSessionRecord {
  id: string;
  timestamp: string;
  prompt: string;
  contextLayers: string[];
  toolsUsed: string[];
  outcome: string;
  reviewVerdict: 'pending' | 'crystallized' | 'filtered_transient';
  distilledSkillId?: string;
  distilledSkillName?: string;
}

export interface HermesState {
  memoryMd: string;
  userMd: string;
  memoryCharLimit: number;
  userCharLimit: number;
  neverCaptureRules: string[];
  sessions: HermesSessionRecord[];
  lastReviewAt: string;
}

export interface HermesReviewResponse {
  captured: boolean;
  reason: string;
  memoryDelta: string;
  skill: SkillRecord | null;
  session: HermesSessionRecord;
  state: ForgeStateSnapshot;
}

/* ================= 04. ROOTS: heygen-com/hyperframes ================= */

export type HyperFrameEase =
  | 'power3.out'
  | 'expo.out'
  | 'back.out(1.4)'
  | 'sine.inOut'
  | 'none';

export interface HyperFrameLayer {
  id: string;
  label: string;
  startFrame: number;
  endFrame: number;
  color: string;
  trackType: 'camera' | 'typography' | 'svg' | 'shader';
}

export interface HyperFrameScene {
  id: string;
  title: string;
  stratumId: 'apex' | 'brains' | 'ouroboros' | 'rivers';
  fps: number;
  durationFrames: number;
  ease: HyperFrameEase;
  headline: string;
  subtitle: string;
  accentColor: string;
  layers: HyperFrameLayer[];
}

/* ================= UNIFIED SNAPSHOT ================= */

export interface ForgeStateSnapshot {
  skills: SkillRecord[];
  notebooks: NotebookRecord[];
  hermes: HermesState;
  hyperframes: HyperFrameScene[];
  geminiConfigured: boolean;
  updatedAt: string;
}
