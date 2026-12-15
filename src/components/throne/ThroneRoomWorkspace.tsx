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
  Layers,
  Mic,
  Pause,
  Play,
  Send,
  Server,
  Sparkles,
  Square,
  UserCircle2,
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
  onToggleTour?: () => void;
  onNavigateRealm: (req: RealmLaunchRequest) => void;
  onOpenSecurityDrawer: () => void;
  onOpenDiagnosticsModal: () => void;
  onOpenCommandPalette: () => void;
  onOpenLiveVoice: () => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

export const ThroneRoomWorkspace: React.FC<ThroneRoomWorkspaceProps> = ({
  notebookSources,
  memorySummary,
  ramPercent,
  bifrostSealed,
  vpsStatusSummary,
  isTourPlaying = false,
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

  // Council & Architecture state
  const [activeMageId, setActiveMageId] = useState<string>(COUNCIL_MAGES[0].id);
  const [activeLayerCode, setActiveLayerCode] = useState<SystemArchitectureLayer['code']>('L4');
  const [engineMode, setEngineMode] = useState<'gemini' | 'hermes'>('gemini');
  const [geminiModel, setGeminiModel] = useState<'gemini-4-hydrogen' | 'gemini-3.5-flash-lite'>(
    'gemini-4-hydrogen'
  );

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
    setIsStreaming(false);
    setActiveSessionId(null);
    setMessages([]);
    setChatError(null);
    setMobileWing(null);
  };

  const handleSelectSession = async (id: string) => {
    audioEngine.playClick();
    abortRef.current?.abort();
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
        if (thread.modelId === 'gemini-3.5-flash-lite') setGeminiModel('gemini-3.5-flash-lite');
        else setGeminiModel('gemini-4-hydrogen');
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
      const usedEngineLabel = engineMode === 'hermes' ? 'hermes-vps' : geminiModel;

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

      try {
        if (engineMode === 'hermes') {
          const started = Date.now();
          const resp = await fetch('/api/hermes/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              prompt: clean,
              messages: [
                {
                  role: 'system',
                  content: `Council Persona: ${mage.name} (${mage.roleTitle}). Focus Layer: ${activeLayer.code} ${activeLayer.name}. ${mage.systemPrompt}`
                },
                ...priorHistory.map((h) => ({
                  role: h.role === 'model' ? 'assistant' : 'user',
                  content: h.content
                }))
              ],
              memoryContext: memorySummary,
              notebookContext
            })
          });
          const data = await resp.json();
          if (!resp.ok || !data.ok) {
            throw new Error(
              data.error || 'Hermes VPS gateway returned an error. Switch back to Gemini or check VPS auth.'
            );
          }
          finalReplyText = String(data.reply || '').trim();
          finalModelName = String(data.model || 'hermes-vps');
          finalElapsedMs = Number(data.latencyMs || Date.now() - started);

          setMessages((prev) =>
            prev.map((m) =>
              m.id === modelMsgId
                ? {
                    ...m,
                    content: finalReplyText,
                    modelUsed: finalModelName,
                    elapsedMs: finalElapsedMs
                  }
                : m
            )
          );
        } else {
          const started = Date.now();
          const resp = await fetch('/api/throne/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              modelId: geminiModel,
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
            throw new Error(errJson.error || `Gemini stream failed (HTTP ${resp.status})`);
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
                    modelId?: string;
                  };
                  if (currentEvent === 'delta' && payload.text) {
                    finalReplyText += payload.text;
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === modelMsgId ? { ...m, content: finalReplyText } : m
                      )
                    );
                  } else if (currentEvent === 'done') {
                    finalElapsedMs = payload.elapsedMs || Date.now() - started;
                    if (payload.modelId) finalModelName = payload.modelId;
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === modelMsgId
                          ? { ...m, modelUsed: finalModelName, elapsedMs: finalElapsedMs }
                          : m
                      )
                    );
                  } else if (currentEvent === 'error') {
                    throw new Error(payload.error || 'Gemini SSE stream error');
                  }
                } catch (parseErr) {
                  if (parseErr instanceof Error && currentEvent === 'error') {
                    throw parseErr;
                  }
                }
              }
            }
          }
        }

        if (!finalReplyText.trim()) {
          throw new Error('No response tokens returned.');
        }

        onTriggerReward(`${mage.name} replied`, 35);

        const completedModelTurn: ThroneChatMessage = {
          id: modelMsgId,
          role: 'model',
          content: finalReplyText,
          modelUsed: finalModelName,
          mageName: mage.name,
          elapsedMs: finalElapsedMs
        };

        // Persist to Firestore if signed in, or guest session store
        if (user) {
          let tid = activeSessionId;
          if (!tid) {
            const created = await createCloudChatThread({
              title: clean.slice(0, 68),
              rolePersona: `${mage.name} · ${mage.roleTitle}`.slice(0, 78),
              systemPrompt: mage.systemPrompt,
              modelId: geminiModel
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
            modelUsed: usedEngineLabel,
            nextTurnCount: nextTurnCount - 1
          });
          await appendCloudChatMessage({
            threadId: tid,
            role: 'model',
            content: finalReplyText,
            modelUsed: finalModelName,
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
      activeSessionId,
      engineMode,
      geminiModel,
      isStreaming,
      memorySummary,
      messages,
      notebookSources,
      onTriggerReward,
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

                      {!isUser && msg.content && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-cyan-200 cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="w-3 h-3 text-emerald-300" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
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
                <button
                  type="button"
                  onClick={() => setChatError(null)}
                  className="text-rose-200 hover:text-white cursor-pointer shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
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

              {/* Engine + Model + Notebook Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex border border-cyan-500/25 bg-[#020d14] p-0.5">
                    <button
                      type="button"
                      onClick={() => setEngineMode('gemini')}
                      className={`px-2.5 py-1 text-[11px] font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        engineMode === 'gemini'
                          ? 'bg-cyan-400 text-[#01070a] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Gemini</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEngineMode('hermes')}
                      className={`px-2.5 py-1 text-[11px] font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        engineMode === 'hermes'
                          ? 'bg-emerald-400 text-[#01070a] font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Server className="w-3 h-3" />
                      <span>Hermes VPS</span>
                    </button>
                  </div>

                  {engineMode === 'gemini' && (
                    <select
                      aria-label="Select Gemini model"
                      value={geminiModel}
                      onChange={(e) =>
                        setGeminiModel(
                          e.target.value as 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite'
                        )
                      }
                      className="px-2.5 py-1.5 min-h-[30px] border border-cyan-500/25 bg-[#020d14] text-[11px] font-mono text-cyan-100 cursor-pointer"
                    >
                      <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
                      <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite</option>
                    </select>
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
                </div>

                <button
                  type="button"
                  onClick={onOpenLiveVoice}
                  className="px-2.5 py-1 min-h-[30px] border border-cyan-500/25 bg-[#020d14] hover:border-cyan-300 text-[11px] font-mono text-cyan-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Mic className="w-3 h-3" />
                  <span>Voice</span>
                </button>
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
                  placeholder={`Message ${activeMage.name} (${engineMode === 'hermes' ? 'Ubuntu Hermes VPS' : geminiModel})...`}
                  className="flex-1 min-h-[48px] max-h-[140px] resize-y px-3.5 py-2.5 bg-[#031119] border border-cyan-500/30 focus:border-[#f2bd62] focus:outline-none text-sm text-slate-100 placeholder:text-slate-500"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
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
