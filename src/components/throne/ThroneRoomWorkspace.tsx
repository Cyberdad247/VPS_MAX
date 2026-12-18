import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Command,
  Copy,
  GitBranch,
  Layers,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  UserCircle2,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import {
  appendCloudChatMessage,
  createCloudChatThread,
  deleteCloudChatThread,
  listUserChatThreads,
  loadCloudChatMessages,
  type CloudChatThread
} from '../../lib/firebase';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import type { NotebookSource } from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import { throneSpeechPlayer, type SpeechState } from '../../utils/throneSpeechPlayer';
import type { RealmLaunchRequest } from '../cinematic/WorldTreeCinematicHub';
import { ThroneLeftRail, type ThroneSessionItem } from './ThroneLeftRail';
import { ThroneMarkdownMessage } from './ThroneMarkdownMessage';
import { ThroneRightHud } from './ThroneRightHud';
import {
  COUNCIL_MAGES,
  SYSTEM_ARCHITECTURE_LAYERS,
  THRONE_BACKDROP_IMG,
  THRONE_STARTER_PROMPTS,
  type SystemArchitectureLayer
} from './throneRoomData';

gsap.registerPlugin(ScrollTrigger);

interface ThroneChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  modelUsed: string;
  mageName?: string;
  elapsedMs?: number;
}

interface GuestSession {
  id: string;
  title: string;
  mageId: string;
  messages: ThroneChatMessage[];
}

interface ThroneRoomWorkspaceProps {
  notebookSources: NotebookSource[];
  memorySummary: string;
  ramPercent: number;
  bifrostSealed: boolean;
  vpsStatusSummary: {
    reachable: boolean | null;
    authRequired: boolean;
    latencyMs: number;
  };
  isTourPlaying?: boolean;
  externalPrompt?: string | null;
  onConsumeExternalPrompt?: () => void;
  onToggleTour?: () => void;
  onNavigateRealm: (req: RealmLaunchRequest) => void;
  onOpenSecurityDrawer: () => void;
  onOpenDiagnosticsModal: () => void;
  onOpenCommandPalette: () => void;
  onOpenLiveVoice: () => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

type UniversalProviderId =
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

interface LlmProviderInfo {
  id: Exclude<UniversalProviderId, 'auto'>;
  label: string;
  protocol: string;
  routeAdapter: 'omni-router' | '9router' | 'bitrouter' | 'atlas-inference';
  configured: boolean;
  reachable: boolean | null;
  defaultModel: string;
  models: string[];
  baseUrlHost: string;
  guidance: string;
  latencyMs: number;
}

const FALLBACK_PROVIDERS: LlmProviderInfo[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    protocol: 'gemini-interactions',
    routeAdapter: 'omni-router',
    configured: true,
    reachable: true,
    defaultModel: 'gemini-4-hydrogen',
    models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
    baseUrlHost: 'generativelanguage.googleapis.com',
    guidance: 'Gemini Interactions API live.',
    latencyMs: 4
  },
  {
    id: 'hermes',
    label: 'HermesAgent VPS',
    protocol: 'openai-compatible',
    routeAdapter: 'bitrouter',
    configured: false,
    reachable: null,
    defaultModel: 'hermes-agent',
    models: ['hermes-agent'],
    baseUrlHost: '162.35.107.134',
    guidance: 'Configure HERMES_API_BEARER_KEY in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'openai',
    label: 'OpenAI',
    protocol: 'openai-compatible',
    routeAdapter: '9router',
    configured: false,
    reachable: null,
    defaultModel: 'gpt-4.1-mini',
    models: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini', 'o4-mini'],
    baseUrlHost: 'api.openai.com',
    guidance: 'Configure OPENAI_API_KEY in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    protocol: 'anthropic-messages',
    routeAdapter: 'atlas-inference',
    configured: false,
    reachable: null,
    defaultModel: 'claude-sonnet-4-20250514',
    models: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
    baseUrlHost: 'api.anthropic.com',
    guidance: 'Configure ANTHROPIC_API_KEY in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    protocol: 'openai-compatible',
    routeAdapter: '9router',
    configured: false,
    reachable: null,
    defaultModel: 'anthropic/claude-sonnet-4',
    models: ['anthropic/claude-sonnet-4', 'openai/gpt-4.1-mini', 'google/gemini-2.5-flash'],
    baseUrlHost: 'openrouter.ai',
    guidance: 'Configure OPENROUTER_API_KEY in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'groq',
    label: 'Groq LPU',
    protocol: 'openai-compatible',
    routeAdapter: 'bitrouter',
    configured: false,
    reachable: null,
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    baseUrlHost: 'api.groq.com',
    guidance: 'Configure GROQ_API_KEY in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    protocol: 'openai-compatible',
    routeAdapter: 'bitrouter',
    configured: false,
    reachable: null,
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    baseUrlHost: 'api.deepseek.com',
    guidance: 'Configure DEEPSEEK_API_KEY in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'ollama',
    label: 'Ollama Local',
    protocol: 'ollama-local',
    routeAdapter: 'bitrouter',
    configured: false,
    reachable: null,
    defaultModel: 'llama3.2',
    models: ['llama3.2', 'qwen2.5:14b', 'mistral'],
    baseUrlHost: 'unconfigured',
    guidance: 'Set OLLAMA_BASE_URL in server Secrets.',
    latencyMs: 0
  },
  {
    id: 'custom',
    label: 'Custom OpenAI Endpoint',
    protocol: 'openai-compatible',
    routeAdapter: 'omni-router',
    configured: false,
    reachable: null,
    defaultModel: 'default-model',
    models: ['default-model'],
    baseUrlHost: 'unconfigured',
    guidance: 'Set CUSTOM_LLM_BASE_URL in server Secrets.',
    latencyMs: 0
  }
];

export const ThroneRoomWorkspace: React.FC<ThroneRoomWorkspaceProps> = ({
  notebookSources,
  memorySummary,
  ramPercent,
  bifrostSealed,
  vpsStatusSummary,
  isTourPlaying = false,
  externalPrompt = null,
  onConsumeExternalPrompt,
  onToggleTour,
  onNavigateRealm,
  onOpenSecurityDrawer,
  onOpenDiagnosticsModal,
  onOpenCommandPalette,
  onOpenLiveVoice,
  onTriggerReward
}) => {
  const { user, signIn, authBusy } = useFirebaseAuth();

  const sectionRef = useRef<HTMLElement | null>(null);
  const backdropScrollRef = useRef<HTMLDivElement | null>(null);
  const backdropTiltRef = useRef<HTMLDivElement | null>(null);
  const midPlaneRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Council, Architecture & Universal LLM Omni-Router state
  const [activeMageId, setActiveMageId] = useState<string>(COUNCIL_MAGES[0].id);
  const [activeLayerCode, setActiveLayerCode] = useState<SystemArchitectureLayer['code']>('L4');
  const [providers, setProviders] = useState<LlmProviderInfo[]>(FALLBACK_PROVIDERS);
  const [providerId, setProviderId] = useState<UniversalProviderId>('gemini');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-4-hydrogen');
  const [customModelMode, setCustomModelMode] = useState<boolean>(false);
  const [probingProviders, setProbingProviders] = useState<boolean>(false);
  const [lastRouteMeta, setLastRouteMeta] = useState<string | null>(null);

  // Notebook grounding state
  const [useNotebooks, setUseNotebooks] = useState<boolean>(true);
  const [notebookPopoverOpen, setNotebookPopoverOpen] = useState<boolean>(false);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>(() =>
    notebookSources.slice(0, 3).map((s) => s.id)
  );

  // Sessions & messages state
  const [cloudThreads, setCloudThreads] = useState<CloudChatThread[]>([]);
  const [guestSessions, setGuestSessions] = useState<GuestSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThroneChatMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState<boolean>(false);

  // Composer & stream feedback
  const [draft, setDraft] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Receive Gitea issue/PR context dispatched from Git Forge
  useEffect(() => {
    if (!externalPrompt) return;
    setActiveMageId('sir_codex');
    setDraft(externalPrompt);
    onConsumeExternalPrompt?.();
  }, [externalPrompt, onConsumeExternalPrompt]);

  // Real-time Council Speech Synthesis toggle & state
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('camelot.throne.autoSpeak') === '1';
    } catch {
      return false;
    }
  });
  const autoSpeakRef = useRef<boolean>(autoSpeak);
  const [speechState, setSpeechState] = useState<SpeechState>(() => throneSpeechPlayer.getState());

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
    try {
      window.localStorage.setItem('camelot.throne.autoSpeak', autoSpeak ? '1' : '0');
    } catch {
      // Ignore storage quota issues
    }
  }, [autoSpeak]);

  useEffect(() => {
    const unsubscribe = throneSpeechPlayer.subscribe((next) => {
      setSpeechState(next);
      if (next.lastError) {
        setChatError(next.lastError);
      }
    });
    return () => {
      unsubscribe();
      throneSpeechPlayer.stop();
    };
  }, []);

  const toggleAutoSpeak = () => {
    audioEngine.playClick();
    const next = !autoSpeak;
    setAutoSpeak(next);
    autoSpeakRef.current = next;
    if (next) {
      throneSpeechPlayer.unlock();
    } else {
      throneSpeechPlayer.stop();
    }
  };

  // Mobile drawers for left/right wings
  const [mobileWing, setMobileWing] = useState<'left' | 'right' | null>(null);

  const activeMage = useMemo(
    () => COUNCIL_MAGES.find((m) => m.id === activeMageId) || COUNCIL_MAGES[0],
    [activeMageId]
  );
  const activeLayer = useMemo(
    () =>
      SYSTEM_ARCHITECTURE_LAYERS.find((l) => l.code === activeLayerCode) ||
      SYSTEM_ARCHITECTURE_LAYERS[3],
    [activeLayerCode]
  );
  const activeProviderInfo = useMemo(
    () => (providerId === 'auto' ? null : providers.find((p) => p.id === providerId) || null),
    [providerId, providers]
  );
  const availableModels = useMemo(() => {
    if (!activeProviderInfo) return [];
    return Array.from(new Set([activeProviderInfo.defaultModel, ...activeProviderInfo.models].filter(Boolean)));
  }, [activeProviderInfo]);

  const refreshProviders = useCallback(async (probe = false) => {
    setProbingProviders(probe);
    try {
      const resp = await fetch(`/api/llm/providers${probe ? '?probe=1' : ''}`, { cache: 'no-store' });
      const data = await resp.json();
      if (resp.ok && Array.isArray(data.providers)) {
        setProviders(data.providers as LlmProviderInfo[]);
      }
    } catch {
      // Keep fallback provider catalog
    } finally {
      setProbingProviders(false);
    }
  }, []);

  useEffect(() => {
    void refreshProviders(false);
  }, [refreshProviders]);

  const handleSelectProvider = (nextId: UniversalProviderId) => {
    audioEngine.playClick();
    setProviderId(nextId);
    setCustomModelMode(false);
    setChatError(null);
    if (nextId === 'auto') {
      setSelectedModel('omni-router');
      return;
    }
    const info = providers.find((p) => p.id === nextId);
    if (info) {
      setSelectedModel(info.defaultModel);
    }
  };

  // Keep selectedSourceIds populated once async forgeState finishes loading
  useEffect(() => {
    if (notebookSources.length > 0 && selectedSourceIds.length === 0) {
      setSelectedSourceIds(notebookSources.slice(0, 3).map((s) => s.id));
    }
  }, [notebookSources, selectedSourceIds.length]);

  // Multi-plane GSAP ScrollTrigger + gentle pointer 3D parallax
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let ctx: gsap.Context | null = null;
    if (sectionRef.current && backdropScrollRef.current) {
      ctx = gsap.context(() => {
        gsap.fromTo(
          backdropScrollRef.current,
          { yPercent: -5, scale: 1.07 },
          {
            yPercent: 9,
            scale: 1.0,
            ease: 'none',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true
            }
          }
        );
      }, sectionRef);
    }

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const handleMove = (e: MouseEvent) => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
      targetY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.06;
      curY += (targetY - curY) * 0.06;
      if (backdropTiltRef.current) {
        backdropTiltRef.current.style.transform = `perspective(1400px) translate3d(${(-curX * 16).toFixed(1)}px, ${(-curY * 10).toFixed(1)}px, -34px) rotateX(${(-curY * 2.5).toFixed(2)}deg) rotateY(${(curX * 3.2).toFixed(2)}deg) scale(1.06)`;
      }
      if (midPlaneRef.current) {
        midPlaneRef.current.style.transform = `perspective(1400px) translate3d(${(curX * 12).toFixed(1)}px, ${(curY * 8).toFixed(1)}px, 14px) rotateX(${(-curY * 4.0).toFixed(2)}deg) rotateY(${(curX * 4.8).toFixed(2)}deg)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const el = sectionRef.current;
    el?.addEventListener('mousemove', handleMove, { passive: true });
    el?.addEventListener('mouseleave', handleLeave);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      el?.removeEventListener('mousemove', handleMove);
      el?.removeEventListener('mouseleave', handleLeave);
      window.cancelAnimationFrame(rafId);
      ctx?.revert();
    };
  }, []);

  // Hydrate persisted threads from Firestore on sign-in
  useEffect(() => {
    let active = true;
    if (!user) {
      setCloudThreads([]);
      return;
    }
    setLoadingThreads(true);
    void listUserChatThreads()
      .then((rows) => {
        if (!active) return;
        setCloudThreads(rows);
      })
      .catch((err) => {
        if (!active) return;
        setChatError(err instanceof Error ? err.message : 'Could not load Firestore threads.');
      })
      .finally(() => {
        if (active) setLoadingThreads(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  // Auto-scroll conversation viewport when new messages stream in
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sessionItems: ThroneSessionItem[] = useMemo(() => {
    if (user) {
      return cloudThreads.map((t) => ({
        id: t.id,
        title: t.title,
        rolePersona: t.rolePersona,
        turnCount: t.turnCount,
        cloudSynced: true
      }));
    }
    return guestSessions.map((g) => ({
      id: g.id,
      title: g.title,
      rolePersona:
        COUNCIL_MAGES.find((m) => m.id === g.mageId)?.name || 'Council Session',
      turnCount: g.messages.length,
      cloudSynced: false
    }));
  }, [cloudThreads, guestSessions, user]);

  const handleNewSession = () => {
    audioEngine.playClick();
    abortRef.current?.abort();
    throneSpeechPlayer.stop();
    setIsStreaming(false);
    setActiveSessionId(null);
    setMessages([]);
    setChatError(null);
    setMobileWing(null);
  };

  const handleSelectSession = async (id: string) => {
    audioEngine.playClick();
    abortRef.current?.abort();
    throneSpeechPlayer.stop();
    setIsStreaming(false);
    setActiveSessionId(id);
    setChatError(null);
    setMobileWing(null);

    if (user) {
      const thread = cloudThreads.find((t) => t.id === id);
      if (thread) {
        const matchedMage = COUNCIL_MAGES.find((m) =>
          thread.rolePersona.toLowerCase().includes(m.name.toLowerCase())
        );
        if (matchedMage) setActiveMageId(matchedMage.id);
        if (thread.modelId === 'gemini-3.5-flash-lite' || thread.modelId === 'gemini-4-hydrogen') {
          setProviderId('gemini');
          setSelectedModel(thread.modelId);
        }
      }
      try {
        const rows = await loadCloudChatMessages(id);
        setMessages(
          rows.map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            modelUsed: m.modelUsed
          }))
        );
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'Failed to load session turns.');
      }
      return;
    }

    const guest = guestSessions.find((g) => g.id === id);
    if (guest) {
      setActiveMageId(guest.mageId);
      setMessages(guest.messages);
    }
  };

  const handleDeleteSession = async (id: string) => {
    audioEngine.playClick();
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setMessages([]);
    }
    if (user) {
      try {
        await deleteCloudChatThread(id);
        setCloudThreads((prev) => prev.filter((t) => t.id !== id));
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'Failed to delete session.');
      }
    } else {
      setGuestSessions((prev) => prev.filter((g) => g.id !== id));
    }
  };

  const handleSelectLayer = (layer: SystemArchitectureLayer) => {
    audioEngine.playClick();
    setActiveLayerCode(layer.code);
  };

  const handleLaunchLayerTarget = (layer: SystemArchitectureLayer) => {
    audioEngine.playClick();
    setActiveLayerCode(layer.code);
    setMobileWing(null);
    if (layer.targetKind === 'realm' && layer.realmTarget) {
      onNavigateRealm(layer.realmTarget);
    } else if (layer.targetKind === 'drawer') {
      onOpenSecurityDrawer();
    } else if (layer.targetKind === 'modal') {
      onOpenDiagnosticsModal();
    }
  };

  const toggleSource = (id: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const groundedSources = useMemo(() => {
    if (!useNotebooks) return [];
    const matched = notebookSources.filter((s) => selectedSourceIds.includes(s.id));
    return matched.length > 0 ? matched : notebookSources.slice(0, 2);
  }, [notebookSources, selectedSourceIds, useNotebooks]);

  const sendPrompt = useCallback(
    async (
      rawText: string,
      opts?: { overrideMageId?: string; overrideNotebooks?: boolean }
    ) => {
      const clean = rawText.trim();
      if (!clean || isStreaming) return;

      const mage =
        (opts?.overrideMageId && COUNCIL_MAGES.find((m) => m.id === opts.overrideMageId)) ||
        activeMage;
      const shouldUseNotebooks =
        typeof opts?.overrideNotebooks === 'boolean' ? opts.overrideNotebooks : useNotebooks;

      if (opts?.overrideMageId) setActiveMageId(mage.id);
      if (typeof opts?.overrideNotebooks === 'boolean') setUseNotebooks(opts.overrideNotebooks);

      audioEngine.playClick();
      setIsStreaming(true);
      setChatError(null);
      setDraft('');

      const activeSources = shouldUseNotebooks
        ? notebookSources.filter((s) => selectedSourceIds.includes(s.id))
        : [];
      const effectiveSources =
        activeSources.length > 0
          ? activeSources
          : shouldUseNotebooks
            ? notebookSources.slice(0, 2)
            : [];

      const notebookContext = effectiveSources
        .map((s) => `[${s.title} (${s.type})]\n${s.content.slice(0, 1400)}`)
        .join('\n\n');

      const userMsgId = `u-${Date.now()}`;
      const modelMsgId = `m-${Date.now() + 1}`;
      const routeAdapter = activeProviderInfo?.routeAdapter || 'omni-router';
      const usedEngineLabel =
        providerId === 'auto' ? 'bifrost:auto' : `${providerId}:${selectedModel || 'default'}`;

      const priorHistory = messages.map((m) => ({
        role: m.role,
        content: m.content,
        modelUsed: m.modelUsed
      }));

      const userTurn: ThroneChatMessage = {
        id: userMsgId,
        role: 'user',
        content: clean,
        modelUsed: usedEngineLabel
      };

      const placeholderReply: ThroneChatMessage = {
        id: modelMsgId,
        role: 'model',
        content: '',
        modelUsed: usedEngineLabel,
        mageName: mage.name
      };

      setMessages((prev) => [...prev, userTurn, placeholderReply]);

      const controller = new AbortController();
      abortRef.current = controller;
      let finalReplyText = '';
      let finalModelName = usedEngineLabel;
      let finalElapsedMs = 0;
      let speechSentenceBuffer = '';

      throneSpeechPlayer.stop();
      if (autoSpeakRef.current) {
        throneSpeechPlayer.unlock();
      }

      const flushCompletedSentences = () => {
        if (!autoSpeakRef.current) return;
        const sentenceRegex = /^([\s\S]*?(?:[.!?](?:\s+|$)|\n{2,}))([\s\S]*)$/;
        let match = sentenceRegex.exec(speechSentenceBuffer);
        while (match) {
          const segment = match[1].trim();
          const rest = match[2];
          if (segment.length < 20 && rest.trim().length > 0) {
            break;
          }
          if (segment.length > 0) {
            throneSpeechPlayer.enqueueSentence({
              text: segment,
              voice: mage.voiceName,
              style: mage.voiceStyle,
              mageName: mage.name,
              messageId: modelMsgId
            });
          }
          speechSentenceBuffer = rest;
          match = sentenceRegex.exec(speechSentenceBuffer);
        }
      };

      try {
        const started = Date.now();
        const resp = await fetch('/api/llm/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            providerId,
            modelId: providerId === 'auto' ? '' : selectedModel,
            routeAdapter,
            mageName: `${mage.name} · ${mage.roleTitle}`,
            layerFocus: `${activeLayer.code} ${activeLayer.name}`,
            systemInstruction: mage.systemPrompt,
            notebookContext,
            memoryContext: memorySummary,
            message: clean,
            history: priorHistory
          })
        });

        if (!resp.ok || !resp.body) {
          const errJson = await resp.json().catch(() => ({}));
          throw new Error(errJson.error || `Universal LLM route failed (HTTP ${resp.status})`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (!line) {
              currentEvent = 'message';
              continue;
            }
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              try {
                const payload = JSON.parse(jsonStr) as {
                  text?: string;
                  error?: string;
                  elapsedMs?: number;
                  providerId?: string;
                  modelId?: string;
                  routeAdapter?: string;
                  receiptId?: string;
                };
                if (currentEvent === 'meta' && payload.providerId) {
                  finalModelName = `${payload.providerId}:${payload.modelId || 'default'}`;
                  if (payload.receiptId) {
                    setLastRouteMeta(`${payload.providerId} · ${payload.receiptId}`);
                  }
                } else if (currentEvent === 'delta' && payload.text) {
                  finalReplyText += payload.text;
                  speechSentenceBuffer += payload.text;
                  flushCompletedSentences();
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === modelMsgId
                        ? { ...m, content: finalReplyText, modelUsed: finalModelName }
                        : m
                    )
                  );
                } else if (currentEvent === 'done') {
                  finalElapsedMs = payload.elapsedMs || Date.now() - started;
                  if (payload.providerId || payload.modelId) {
                    finalModelName = `${payload.providerId || providerId}:${payload.modelId || selectedModel}`;
                  }
                  if (payload.receiptId) {
                    setLastRouteMeta(
                      `${payload.providerId || providerId} · ${payload.routeAdapter || routeAdapter} · ${payload.receiptId}`
                    );
                  }
                  if (autoSpeakRef.current && speechSentenceBuffer.trim()) {
                    throneSpeechPlayer.enqueueSentence({
                      text: speechSentenceBuffer,
                      voice: mage.voiceName,
                      style: mage.voiceStyle,
                      mageName: mage.name,
                      messageId: modelMsgId
                    });
                    speechSentenceBuffer = '';
                  }
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === modelMsgId
                        ? { ...m, modelUsed: finalModelName, elapsedMs: finalElapsedMs }
                        : m
                    )
                  );
                } else if (currentEvent === 'error') {
                  throw new Error(payload.error || 'Universal LLM stream error');
                }
              } catch (parseErr) {
                if (parseErr instanceof Error && currentEvent === 'error') {
                  throw parseErr;
                }
              }
            }
          }
        }

        if (autoSpeakRef.current && speechSentenceBuffer.trim()) {
          throneSpeechPlayer.enqueueSentence({
            text: speechSentenceBuffer,
            voice: mage.voiceName,
            style: mage.voiceStyle,
            mageName: mage.name,
            messageId: modelMsgId
          });
          speechSentenceBuffer = '';
        }

        if (!finalReplyText.trim()) {
          throw new Error('No response tokens returned.');
        }

        onTriggerReward(`${mage.name} replied via ${finalModelName}`, 35);

        const completedModelTurn: ThroneChatMessage = {
          id: modelMsgId,
          role: 'model',
          content: finalReplyText,
          modelUsed: finalModelName,
          mageName: mage.name,
          elapsedMs: finalElapsedMs
        };

        // Persist to Firestore if signed in (clamping thread schema modelId to allowed Firestore rule enum)
        if (user) {
          let tid = activeSessionId;
          const firestoreThreadModel =
            selectedModel === 'gemini-3.5-flash-lite'
              ? 'gemini-3.5-flash-lite'
              : 'gemini-4-hydrogen';
          if (!tid) {
            const created = await createCloudChatThread({
              title: clean.slice(0, 68),
              rolePersona: `${mage.name} · ${mage.roleTitle}`.slice(0, 78),
              systemPrompt: mage.systemPrompt,
              modelId: firestoreThreadModel
            });
            tid = created.id;
            setActiveSessionId(tid);
            setCloudThreads((prev) => [created, ...prev]);
          }
          const nextTurnCount = priorHistory.length + 2;
          await appendCloudChatMessage({
            threadId: tid,
            role: 'user',
            content: clean,
            modelUsed: usedEngineLabel.slice(0, 64),
            nextTurnCount: nextTurnCount - 1
          });
          await appendCloudChatMessage({
            threadId: tid,
            role: 'model',
            content: finalReplyText,
            modelUsed: finalModelName.slice(0, 64),
            nextTurnCount
          });
          setCloudThreads((prev) =>
            prev.map((t) =>
              t.id === tid
                ? {
                    ...t,
                    turnCount: nextTurnCount,
                    lastMessagePreview: finalReplyText.slice(0, 280)
                  }
                : t
            )
          );
        } else {
          const sessionId = activeSessionId || `guest-${Date.now()}`;
          if (!activeSessionId) setActiveSessionId(sessionId);
          const nextMsgs = [...messages, userTurn, completedModelTurn];
          setGuestSessions((prev) => {
            const exists = prev.some((g) => g.id === sessionId);
            if (!exists) {
              return [
                {
                  id: sessionId,
                  title: clean.slice(0, 64),
                  mageId: mage.id,
                  messages: nextMsgs
                },
                ...prev
              ];
            }
            return prev.map((g) =>
              g.id === sessionId ? { ...g, mageId: mage.id, messages: nextMsgs } : g
            );
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === modelMsgId && !m.content
                ? { ...m, content: '_Generation stopped by operator._' }
                : m
            )
          );
        } else {
          const msg = err instanceof Error ? err.message : 'Request failed.';
          setChatError(msg);
          setMessages((prev) => prev.filter((m) => m.id !== modelMsgId || m.content.trim().length > 0));
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [
      activeLayer.code,
      activeLayer.name,
      activeMage,
      activeProviderInfo?.routeAdapter,
      activeSessionId,
      isStreaming,
      memorySummary,
      messages,
      notebookSources,
      onTriggerReward,
      providerId,
      selectedModel,
      selectedSourceIds,
      useNotebooks,
      user
    ]
  );

  const handleCopyMessage = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedMsgId(id);
        window.setTimeout(() => setCopiedMsgId(null), 1800);
      });
    }
  };

  return (
    <section
      id="stratum-throne"
      data-stratum="throne"
      ref={sectionRef}
      aria-label="Camelot-OS Throne Room Command Console"
      className="relative w-full min-h-[calc(100vh-4rem)] flex flex-col overflow-hidden bg-[#010508] border-b border-cyan-500/20 parallax-perspective"
    >
      {/* LAYER 0: Animated Scroll-Scrubbed & Tilted Memcastle Throne Room Artwork */}
      <div
        ref={backdropScrollRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        <div ref={backdropTiltRef} className="w-full h-full will-change-transform">
          <img
            src={THRONE_BACKDROP_IMG}
            alt="Camelot-OS Memcastle Control Console Throne Room"
            referrerPolicy="no-referrer"
            className="cinema-ken-burns w-full h-full object-cover object-center opacity-72 select-none"
          />
        </div>
      </div>

      {/* LAYER 1: Mid-Depth 3D Bifrost Energy Stream, Council Orbital Halo & Volumetric Light */}
      <div
        ref={midPlaneRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
      >
        <div className="throne-bifrost-stream absolute inset-x-[12%] bottom-[6%] h-[36%] blur-3xl opacity-60" />
        <div className="cinema-godray absolute -inset-y-20 left-[14%] w-[38%] blur-3xl opacity-55" />
        <div className="parallax-orbit-ring w-[460px] h-[460px] sm:w-[620px] sm:h-[620px] left-1/2 top-[28%] -translate-x-1/2 -translate-y-1/2 opacity-45" />
        <div className="parallax-orbit-ring parallax-orbit-ring-gold w-[320px] h-[320px] sm:w-[440px] sm:h-[440px] left-1/2 top-[28%] -translate-x-1/2 -translate-y-1/2 opacity-50" />
        <div className="cinema-scan-edge z-10" />
      </div>

      {/* Measured Contrast Scrim keeping text >= 4.5:1 across entire 3-pane console */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(2,10,16,0.44)_0%,rgba(1,5,9,0.78)_68%,rgba(1,5,8,0.96)_100%),linear-gradient(180deg,rgba(1,5,8,0.62)_0%,rgba(1,5,8,0.34)_40%,rgba(1,5,8,0.88)_100%)]"
      />

      {/* FOREGROUND WORKSPACE CONTAINER */}
      <div className="relative z-20 flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-5 lg:px-6 py-4 flex flex-col gap-3">
        {/* TOP THRONE HORIZON BAR */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-cyan-500/20">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-slate-200 tabular-nums">
            <span className="font-heraldic text-sm sm:text-base font-semibold text-[#f3dfb5] tracking-wide">
              The Council of Mages
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span className="text-[#f2bd62]">+3600m Throne</span>
            <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline text-cyan-300">Multi Intelligentia, Una Mens</span>
            <span aria-hidden="true" className="hidden md:inline text-slate-500">·</span>
            <span className="hidden md:inline text-slate-300">
              {vpsStatusSummary.reachable ? `Hermes VPS ${vpsStatusSummary.latencyMs}ms` : 'Hermes VPS Ready'}
            </span>
            <span aria-hidden="true" className="hidden lg:inline text-slate-500">·</span>
            <span className="hidden lg:inline text-slate-300">RAM {ramPercent}%</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mobile Wing Triggers */}
            <button
              type="button"
              onClick={() => setMobileWing((v) => (v === 'left' ? null : 'left'))}
              className="lg:hidden px-3 py-1.5 min-h-[36px] border border-cyan-500/30 bg-[#020d14]/90 text-xs font-mono text-cyan-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Threads &amp; L0–L7</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileWing((v) => (v === 'right' ? null : 'right'))}
              className="lg:hidden px-3 py-1.5 min-h-[36px] border border-amber-400/40 bg-[#020d14]/90 text-xs font-mono text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <UserCircle2 className="w-3.5 h-3.5" />
              <span>Mage HUD</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onOpenSecurityDrawer();
              }}
              className={`px-3 py-1.5 min-h-[36px] border text-xs font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                bifrostSealed
                  ? 'border-rose-500/60 bg-rose-950/70 text-rose-200 hover:bg-rose-900/70'
                  : 'border-emerald-500/40 bg-[#020d14]/90 text-emerald-200 hover:border-emerald-400'
              }`}
              title="Inspect Heimdall 5-Gate Bifrost policy & Universal LLM receipts"
            >
              {bifrostSealed ? (
                <ShieldAlert className="w-3.5 h-3.5 text-rose-300" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              )}
              <span>{bifrostSealed ? 'Bifrost Sealed' : 'Bifrost 5-Gate'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onNavigateRealm({ realm: 'hub' });
              }}
              className="hidden sm:inline-flex px-3 py-1.5 min-h-[36px] border border-amber-400/35 bg-[#020d14]/90 hover:border-[#f2bd62] text-xs font-mono text-[#f3dfb5] items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ArrowUp className="w-3 h-3 text-[#f2bd62]" />
              <span>World Tree</span>
            </button>

            {onToggleTour && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  onToggleTour();
                }}
                className={`px-3 py-1.5 min-h-[36px] border text-xs font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  isTourPlaying
                    ? 'border-[#f2bd62] bg-amber-400/20 text-amber-100'
                    : 'border-cyan-500/30 bg-[#020d14]/90 hover:border-cyan-300 text-cyan-200'
                }`}
              >
                {isTourPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isTourPlaying ? 'Pause Tour' : 'Descend Tour'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onNavigateRealm({ realm: 'notebooks', subTab: 'notebooklm' });
              }}
              className="hidden sm:inline-flex px-3 py-1.5 min-h-[36px] border border-cyan-500/30 bg-[#020d14]/90 hover:border-cyan-300 text-xs font-mono text-slate-200 items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>Notebooks</span>
              <ArrowDown className="w-3 h-3 text-cyan-300" />
            </button>
          </div>
        </div>

        {/* 3-PANE THRONE ROOM GRID */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* LEFT PANE (Desktop 3 cols): Threads + L0–L7 Stack */}
          <div className="hidden lg:block lg:col-span-3 min-h-[580px] max-h-[calc(100vh-11rem)]">
            <ThroneLeftRail
              sessions={sessionItems}
              activeSessionId={activeSessionId}
              loadingThreads={loadingThreads}
              isSignedIn={Boolean(user)}
              authBusy={authBusy}
              onSignIn={() => void signIn()}
              onNewSession={handleNewSession}
              onSelectSession={(id) => void handleSelectSession(id)}
              onDeleteSession={(id) => void handleDeleteSession(id)}
              activeLayerCode={activeLayerCode}
              onSelectLayer={handleSelectLayer}
              onLaunchLayerTarget={handleLaunchLayerTarget}
              cloudThreads={cloudThreads}
            />
          </div>

          {/* CENTER PANE (6 cols desktop / 12 cols mobile): 10-Mage Council + Streaming Chat + Composer */}
          <div className="lg:col-span-6 flex flex-col min-h-[580px] max-h-[calc(100vh-11rem)] bg-[#020b11]/88 backdrop-blur-md border border-cyan-500/30 shadow-[0_24px_60px_rgba(0,0,0,0.7)] overflow-hidden">
            {/* 10-MAGE ANIMATED COUNCIL ORBIT BAR */}
            <div className="px-3 py-2.5 border-b border-cyan-500/20 bg-[#031018]/90">
              <div className="flex items-center justify-between gap-2 mb-2 text-[11px] font-mono text-slate-400">
                <span className="truncate">
                  Council Seat: <span style={{ color: activeMage.accentHex }}>{activeMage.name}</span> ({activeMage.roleTitle})
                </span>
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  className="text-cyan-300 hover:text-amber-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Command className="w-3 h-3" />
                  <span>⌘K</span>
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Council of Mages Seats"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
              >
                {COUNCIL_MAGES.map((mage) => {
                  const selected = mage.id === activeMage.id;
                  return (
                    <button
                      key={mage.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        audioEngine.playClick();
                        setActiveMageId(mage.id);
                      }}
                      className={`px-2.5 py-1.5 min-h-[34px] border text-[11px] font-mono whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#082230] text-white font-semibold'
                          : 'bg-[#01070a]/75 border-cyan-500/20 text-slate-300 hover:text-white hover:border-cyan-400/50'
                      }`}
                      style={
                        selected
                          ? {
                              borderColor: mage.accentHex,
                              boxShadow: `0 0 18px ${mage.accentHex}38`
                            }
                          : undefined
                      }
                    >
                      <span className="text-slate-400 mr-1.5 tabular-nums">{mage.seatNumber}.</span>
                      <span>{mage.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CHATGPT-STYLE STREAMING MESSAGE VIEWPORT */}
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5"
            >
              {messages.length === 0 ? (
                <div className="h-full flex flex-col justify-center max-w-xl mx-auto py-4 space-y-5">
                  <div className="space-y-1.5 text-center">
                    <h1 className="font-heraldic text-2xl sm:text-3xl font-semibold text-[#f3dfb5] text-balance">
                      Convene {activeMage.name}
                    </h1>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      Ask architecture questions, synthesize Open-Notebook sources, or dispatch tasks across your Ubuntu 26.04 HermesAgent VPS.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {THRONE_STARTER_PROMPTS.map((starter) => (
                      <button
                        key={starter.id}
                        type="button"
                        onClick={() =>
                          void sendPrompt(starter.prompt, {
                            overrideMageId: starter.mageId,
                            overrideNotebooks: starter.useNotebooks
                          })
                        }
                        className="p-3.5 text-left border border-cyan-500/25 bg-[#03121b]/85 hover:border-[#f2bd62]/70 hover:bg-[#051a26] transition-all cursor-pointer group"
                      >
                        <div className="text-xs font-semibold text-[#f3dfb5] group-hover:text-white">
                          {starter.label}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                          {starter.subtitle}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 mb-1 text-[11px] font-mono text-slate-400 tabular-nums">
                        <span className={isUser ? 'text-amber-300' : 'text-cyan-300'}>
                          {isUser ? 'Operator' : msg.mageName || activeMage.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.modelUsed}</span>
                        {msg.elapsedMs ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{msg.elapsedMs}ms</span>
                          </>
                        ) : null}
                      </div>

                      <div
                        className={`max-w-[92%] sm:max-w-[88%] px-4 py-3 border ${
                          isUser
                            ? 'bg-[#121923]/95 border-[#f2bd62]/45 text-[#f9f1df]'
                            : 'bg-[#03121b]/95 border-cyan-500/25 text-slate-100'
                        }`}
                      >
                        {isUser ? (
                          <p className="text-[14.5px] leading-relaxed whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        ) : msg.content ? (
                          <ThroneMarkdownMessage content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs font-mono text-cyan-300 py-1">
                            <Sparkles className="w-3.5 h-3.5 animate-spin" />
                            <span>Channeling Bifrost response...</span>
                          </div>
                        )}
                      </div>

                      {!isUser && msg.content && (() => {
                        const isMsgSpeaking =
                          speechState.isSpeaking && speechState.activeMessageId === msg.id;
                        const speakerMage =
                          COUNCIL_MAGES.find((m) => msg.mageName?.includes(m.name)) || activeMage;
                        return (
                          <div className="mt-1 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-cyan-200 cursor-pointer"
                            >
                              {copiedMsgId === msg.id ? (
                                <Check className="w-3 h-3 text-emerald-300" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>

                            <button
                              type="button"
                              aria-label={
                                isMsgSpeaking
                                  ? `Stop speaking ${speakerMage.name} response`
                                  : `Speak ${speakerMage.name} response`
                              }
                              onClick={() => {
                                audioEngine.playClick();
                                if (isMsgSpeaking) {
                                  throneSpeechPlayer.stop();
                                } else {
                                  throneSpeechPlayer.speakFullMessage({
                                    text: msg.content,
                                    voice: speakerMage.voiceName,
                                    style: speakerMage.voiceStyle,
                                    mageName: speakerMage.name,
                                    messageId: msg.id
                                  });
                                }
                              }}
                              className={`inline-flex items-center gap-1 text-[10px] font-mono cursor-pointer ${
                                isMsgSpeaking
                                  ? 'text-rose-300 hover:text-rose-200'
                                  : 'text-slate-400 hover:text-[#f3dfb5]'
                              }`}
                            >
                              {isMsgSpeaking ? (
                                <Square className="w-3 h-3" />
                              ) : (
                                <Volume2 className="w-3 h-3" />
                              )}
                              <span>{isMsgSpeaking ? 'Stop Audio' : 'Speak'}</span>
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>

            {/* ERROR BANNER (IF ANY) */}
            {chatError && (
              <div className="mx-4 mb-2 px-3 py-2 border border-rose-500/45 bg-rose-950/60 flex items-center justify-between gap-2 text-xs text-rose-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
                  <span className="truncate">{chatError}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {chatError.toLowerCase().includes('bifrost') || chatError.toLowerCase().includes('heimdall') || chatError.toLowerCase().includes('gate') ? (
                    <button
                      type="button"
                      onClick={onOpenSecurityDrawer}
                      className="px-2 py-0.5 border border-rose-400/60 bg-rose-900/60 text-[11px] font-mono text-white hover:bg-rose-800 cursor-pointer"
                    >
                      Open Bifrost Gates
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setChatError(null)}
                    className="text-rose-200 hover:text-white cursor-pointer"
                    aria-label="Dismiss error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* BOTTOM CHATGPT-STYLE COMPOSER + ENGINE/NOTEBOOK CONTROLS */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPrompt(draft);
              }}
              className="relative p-3 sm:p-4 border-t border-cyan-500/20 bg-[#01080d]/95 space-y-2.5"
            >
              {/* Notebook Source Selector Popover */}
              {notebookPopoverOpen && (
                <div className="p-3 border border-cyan-500/35 bg-[#03121c] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-cyan-200">Grounded Notebook Sources</span>
                    <button
                      type="button"
                      onClick={() => setNotebookPopoverOpen(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                  {notebookSources.length === 0 ? (
                    <div className="text-xs text-slate-400">
                      Loading Canopy Open-Notebook sources...
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto">
                      {notebookSources.map((src) => {
                        const checked = selectedSourceIds.includes(src.id);
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => toggleSource(src.id)}
                            className={`px-2.5 py-1.5 border text-left text-[11px] font-mono flex items-center justify-between gap-2 cursor-pointer ${
                              checked
                                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                                : 'border-cyan-500/20 bg-[#01070a] text-slate-400'
                            }`}
                          >
                            <span className="truncate">{src.title}</span>
                            {checked && <Check className="w-3 h-3 text-cyan-300 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Universal LLM Omni-Router + Model + Notebook Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center border border-cyan-500/30 bg-[#020d14]">
                    <select
                      aria-label="Select Universal LLM Provider"
                      value={providerId}
                      onChange={(e) => handleSelectProvider(e.target.value as UniversalProviderId)}
                      className="px-2.5 py-1.5 min-h-[30px] bg-transparent text-[11px] font-mono text-cyan-100 focus:outline-none cursor-pointer"
                    >
                      <option value="auto" className="bg-[#020d14] text-amber-200">
                        Bifrost Omni-Router (Auto)
                      </option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#020d14] text-cyan-100">
                          {p.label} {p.configured ? '●' : '(Set Secret)'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={probingProviders}
                      onClick={() => void refreshProviders(true)}
                      title="Probe configured Universal LLM providers"
                      className="px-2 py-1.5 min-h-[30px] border-l border-cyan-500/20 text-slate-400 hover:text-cyan-200 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${probingProviders ? 'animate-spin' : ''}`} />
                    </button>
                  </div>

                  {providerId !== 'auto' && (
                    customModelMode ? (
                      <div className="inline-flex items-center border border-cyan-500/30 bg-[#020d14]">
                        <input
                          type="text"
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value)}
                          placeholder="Custom model ID"
                          aria-label="Custom model identifier"
                          className="w-36 px-2 py-1 min-h-[30px] bg-transparent text-[11px] font-mono text-cyan-50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setCustomModelMode(false)}
                          className="px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-white cursor-pointer"
                        >
                          List
                        </button>
                      </div>
                    ) : (
                      <select
                        aria-label="Select model"
                        value={availableModels.includes(selectedModel) ? selectedModel : '__custom__'}
                        onChange={(e) => {
                          if (e.target.value === '__custom__') {
                            setCustomModelMode(true);
                          } else {
                            setSelectedModel(e.target.value);
                          }
                        }}
                        className="max-w-[180px] px-2.5 py-1.5 min-h-[30px] border border-cyan-500/25 bg-[#020d14] text-[11px] font-mono text-cyan-100 cursor-pointer"
                      >
                        {availableModels.map((m) => (
                          <option key={m} value={m} className="bg-[#020d14]">
                            {m}
                          </option>
                        ))}
                        <option value="__custom__" className="bg-[#020d14] text-amber-200">
                          Custom Model ID...
                        </option>
                      </select>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => setUseNotebooks((v) => !v)}
                    className={`px-2.5 py-1 min-h-[30px] border text-[11px] font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      useNotebooks
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                        : 'border-cyan-500/20 bg-[#020d14] text-slate-400'
                    }`}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>
                      Notebooks {useNotebooks ? `(${groundedSources.length})` : 'Off'}
                    </span>
                  </button>

                  {useNotebooks && (
                    <button
                      type="button"
                      onClick={() => setNotebookPopoverOpen((v) => !v)}
                      className="px-2 py-1 min-h-[30px] text-[11px] font-mono text-cyan-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                    >
                      Sources
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      onNavigateRealm({ realm: 'nexus', subTab: 'git-forge' });
                    }}
                    title="Open Self-Hosted Gitea Git Forge & MCP Bridge"
                    className="px-2.5 py-1 min-h-[30px] border border-cyan-500/25 bg-[#020d14] hover:border-amber-400/60 text-[11px] font-mono text-slate-300 hover:text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>Git Forge</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {lastRouteMeta && (
                    <span className="hidden xl:inline text-[10px] font-mono text-emerald-300/80 tabular-nums mr-1">
                      {lastRouteMeta}
                    </span>
                  )}

                  <button
                    type="button"
                    aria-pressed={autoSpeak}
                    onClick={toggleAutoSpeak}
                    title="Automatically synthesize Council of Mages replies in real time"
                    className={`px-2.5 py-1 min-h-[30px] border text-[11px] font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      autoSpeak
                        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                        : 'border-cyan-500/25 bg-[#020d14] hover:border-cyan-300 text-slate-300 hover:text-white'
                    }`}
                  >
                    {autoSpeak ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                    <span>{autoSpeak ? 'Speech On' : 'Speech Off'}</span>
                  </button>

                  {speechState.isSpeaking && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        throneSpeechPlayer.stop();
                      }}
                      className="px-2.5 py-1 min-h-[30px] border border-rose-500/60 bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-mono text-rose-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Square className="w-3 h-3" />
                      <span>Mute</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onOpenLiveVoice}
                    className="px-2.5 py-1 min-h-[30px] border border-cyan-500/25 bg-[#020d14] hover:border-cyan-300 text-[11px] font-mono text-cyan-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Mic className="w-3 h-3" />
                    <span>Live Mic</span>
                  </button>
                </div>
              </div>

              {/* Prompt Input + Send / Stop */}
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendPrompt(draft);
                    }
                  }}
                  placeholder={`Message ${activeMage.name} (${providerId === 'auto' ? 'Bifrost Omni-Router' : `${activeProviderInfo?.label || providerId} · ${selectedModel}`})...`}
                  className="flex-1 min-h-[48px] max-h-[140px] resize-y px-3.5 py-2.5 bg-[#031119] border border-cyan-500/30 focus:border-[#f2bd62] focus:outline-none text-sm text-slate-100 placeholder:text-slate-500"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={() => {
                      abortRef.current?.abort();
                      throneSpeechPlayer.stop();
                    }}
                    className="px-4 py-2.5 min-h-[48px] bg-rose-500 hover:bg-rose-400 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="px-4 py-2.5 min-h-[48px] bg-[#f2bd62] hover:bg-[#f7cd81] disabled:opacity-45 disabled:pointer-events-none text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* RIGHT PANE (Desktop 3 cols): Tilted 3D Summon Active HUD + Heimdall Gatekeeper */}
          <div className="hidden lg:block lg:col-span-3 min-h-[580px] max-h-[calc(100vh-11rem)]">
            <ThroneRightHud
              activeMage={activeMage}
              activeLayer={activeLayer}
              ramPercent={ramPercent}
              bifrostSealed={bifrostSealed}
              groundedSourceCount={groundedSources.length}
              vpsReachable={vpsStatusSummary.reachable}
              isSpeaking={speechState.isSpeaking}
              onNavigateRealm={onNavigateRealm}
              onOpenSecurityDrawer={onOpenSecurityDrawer}
            />
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET SLIDE-OVER DRAWER FOR LEFT & RIGHT WINGS */}
      {mobileWing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={mobileWing === 'left' ? 'Threads and Architecture' : 'Mage HUD and Gatekeeper'}
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
        >
          <div className="w-full max-w-sm h-full bg-[#020a10] border-l border-cyan-500/30 p-4 overflow-y-auto flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-cyan-500/20">
              <span className="font-heraldic text-sm text-[#f3dfb5]">
                {mobileWing === 'left' ? 'Sessions & L0–L7 Stack' : 'Active Mage HUD'}
              </span>
              <button
                type="button"
                onClick={() => setMobileWing(null)}
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mobileWing === 'left' ? (
              <ThroneLeftRail
                sessions={sessionItems}
                activeSessionId={activeSessionId}
                loadingThreads={loadingThreads}
                isSignedIn={Boolean(user)}
                authBusy={authBusy}
                onSignIn={() => void signIn()}
                onNewSession={handleNewSession}
                onSelectSession={(id) => void handleSelectSession(id)}
                onDeleteSession={(id) => void handleDeleteSession(id)}
                activeLayerCode={activeLayerCode}
                onSelectLayer={handleSelectLayer}
                onLaunchLayerTarget={handleLaunchLayerTarget}
                cloudThreads={cloudThreads}
              />
            ) : (
              <ThroneRightHud
                activeMage={activeMage}
                activeLayer={activeLayer}
                ramPercent={ramPercent}
                bifrostSealed={bifrostSealed}
                groundedSourceCount={groundedSources.length}
                vpsReachable={vpsStatusSummary.reachable}
                isSpeaking={speechState.isSpeaking}
                onNavigateRealm={(req) => {
                  setMobileWing(null);
                  onNavigateRealm(req);
                }}
                onOpenSecurityDrawer={() => {
                  setMobileWing(null);
                  onOpenSecurityDrawer();
                }}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};
