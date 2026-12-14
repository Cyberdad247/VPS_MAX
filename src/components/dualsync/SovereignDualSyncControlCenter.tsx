import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  Lock,
  LogIn,
  LogOut,
  Mic,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Zap
} from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import { audioEngine } from '../../utils/audioEngine';
import {
  DUAL_SYNC_STRATA,
  DualSyncStage,
  type StratumId,
  type StratumModalType
} from './DualSyncStage';
import { DualSyncDrawers, type DrawerMode } from './DualSyncDrawers';
import {
  DEFAULT_DUAL_SYNC_TWEAKS,
  type DualSyncTweaks,
  type GameRewardEvent
} from './dualSyncTypes';
import type { ForgeStateSnapshot, WorldTreeChapterId } from '../../types/forgeTypes';
import { ApexSkillsChapter } from '../forge/ApexSkillsChapter';
import { CanopyNotebookChapter } from '../forge/CanopyNotebookChapter';
import { OuroborosHermesChapter } from '../forge/OuroborosHermesChapter';
import { RootsHyperFramesChapter } from '../forge/RootsHyperFramesChapter';
import { LiveVoiceConsole } from '../multimodal/LiveVoiceConsole';
import { WorldTreeSigil } from '../hub/WorldTreeSigil';
import { HubLaunchProvider } from '../hub/HubLaunchContext';
import { TheNexusSection } from '../hub/TheNexusSection';
import { SecureLaunchDrawer } from '../hub/SecureLaunchDrawer';
import {
  HUB_REALMS,
  WORLD_TREE_CONTROL_CENTER_IMG,
  type HubEndpointNode,
  type HubHandoffTarget,
  type HubRealm
} from '../hub/realmHubData';

gsap.registerPlugin(ScrollTrigger);

const SystemDiagnosticsModal = lazy(() =>
  import('../SystemDiagnosticsModal').then((m) => ({ default: m.SystemDiagnosticsModal }))
);
const MemcastleModal = lazy(() =>
  import('../MemcastleModal').then((m) => ({ default: m.MemcastleModal }))
);
const TwinBrainsModal = lazy(() =>
  import('../TwinBrainsModal').then((m) => ({ default: m.TwinBrainsModal }))
);
const OuroborosModal = lazy(() =>
  import('../OuroborosModal').then((m) => ({ default: m.OuroborosModal }))
);
const VikingRefractionsModal = lazy(() =>
  import('../VikingRefractionsModal').then((m) => ({ default: m.VikingRefractionsModal }))
);

const TWEAKS_STORAGE_KEY = 'camelot.dualsync.tweaks.v1';

const CHAPTER_NAV: Array<{
  id: WorldTreeChapterId;
  label: string;
  altitude: string;
  repo: string;
}> = [
  { id: 'apex', label: 'I. Apex', altitude: '+4500m', repo: 'openai/skills' },
  { id: 'brains', label: 'II. Canopy', altitude: '+2800m', repo: 'open-notebook' },
  { id: 'ouroboros', label: 'III. Ouroboros', altitude: '+1200m', repo: 'hermes-agent' },
  { id: 'rivers', label: 'IV. Roots', altitude: '+0000m', repo: 'hyperframes' },
  { id: 'nexus', label: 'The Nexus', altitude: 'Control', repo: 'Unified Fabric' }
];

function loadInitialTweaks(): DualSyncTweaks {
  if (typeof window === 'undefined') return DEFAULT_DUAL_SYNC_TWEAKS;
  try {
    const raw = window.localStorage.getItem(TWEAKS_STORAGE_KEY);
    if (!raw) return DEFAULT_DUAL_SYNC_TWEAKS;
    return { ...DEFAULT_DUAL_SYNC_TWEAKS, ...(JSON.parse(raw) as Partial<DualSyncTweaks>) };
  } catch {
    return DEFAULT_DUAL_SYNC_TWEAKS;
  }
}

export const SovereignDualSyncControlCenter: React.FC = () => {
  const runtime = useCamelotRuntime();
  const { user, authBusy, signIn, signOutUser } = useFirebaseAuth();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const cursorGlowRef = useRef<HTMLDivElement | null>(null);

  const [activeStratumId, setActiveStratumId] = useState<StratumId>('apex');
  const [activeChapter, setActiveChapter] = useState<WorldTreeChapterId>('hero');
  const [scrollProgress, setScrollProgress] = useState<number>(0);

  const [activeDrawer, setActiveDrawer] = useState<DrawerMode>(null);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState<boolean>(false);
  const [activeModal, setActiveModal] = useState<StratumModalType | 'diagnostics' | null>(null);
  const [launchDrawerState, setLaunchDrawerState] = useState<{
    realm: HubRealm | null;
    node: HubEndpointNode | null;
    routeLabel?: string;
    routeUri?: string;
    targetOverride?: HubHandoffTarget | null;
  }>({ realm: null, node: null });
  const [mobilePane, setMobilePane] = useState<'2d' | '3d'>('3d');
  const [energyPulseTrigger, setEnergyPulseTrigger] = useState<number>(0);

  const [forgeState, setForgeState] = useState<ForgeStateSnapshot | null>(null);
  const [forgeLoading, setForgeLoading] = useState<boolean>(true);
  const [forgeError, setForgeError] = useState<string | null>(null);

  const [tweaks, setTweaks] = useState<DualSyncTweaks>(loadInitialTweaks);
  const [sessionXp, setSessionXp] = useState<number>(0);
  const [lastReward, setLastReward] = useState<GameRewardEvent | null>(null);

  const [breatheModeActive, setBreatheModeActive] = useState<boolean>(true);
  const [simulatedRamMB, setSimulatedRamMB] = useState<number | null>(null);

  const fetchForgeState = useCallback(async () => {
    setForgeLoading(true);
    setForgeError(null);
    try {
      const res = await fetch('/api/forge/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as ForgeStateSnapshot;
      setForgeState(data);
    } catch {
      setForgeError('Could not load World Tree Forge workspaces from /api/forge/state.');
    } finally {
      setForgeLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchForgeState();
  }, [fetchForgeState]);

  useEffect(() => {
    audioEngine.setEnabled(tweaks.audioEnabled);
    audioEngine.setVolume(tweaks.audioVolume);
    try {
      window.localStorage.setItem(TWEAKS_STORAGE_KEY, JSON.stringify(tweaks));
    } catch {
      // Ignore storage quota errors
    }
  }, [tweaks]);

  const updateTweaks = useCallback((patch: Partial<DualSyncTweaks>) => {
    setTweaks((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetTweaks = useCallback(() => {
    setTweaks(DEFAULT_DUAL_SYNC_TWEAKS);
  }, []);

  const liveRamUsedMB = runtime.cloudBrain?.host.ramUsedMB ?? 4890;
  const capacityMB = runtime.cloudBrain?.host.ramCapMB || 8192;
  const liveCpuPercent = Math.round(runtime.cloudBrain?.host.cpuUsagePercent ?? 24);
  const activeUsedRamMB = simulatedRamMB !== null ? simulatedRamMB : liveRamUsedMB;

  const ramRatio = Math.min(Math.max(activeUsedRamMB / capacityMB, 0.08), 0.995);
  const ramPercent = Math.round(ramRatio * 100);
  const isCriticalAlert = ramPercent >= 90 || liveCpuPercent >= 90;

  const baseBreatheSec = 2.0 + Math.pow(ramRatio, 1.85) * 11.0;
  const breatheDurationSec = Math.max(1.2, Math.min(20, baseBreatheSec * tweaks.tempoMultiplier));
  const breatheDurationCss = `${breatheDurationSec.toFixed(2)}s`;
  const breathsPerMinute = Math.round(60 / breatheDurationSec);

  const breatheGlowColor =
    ramRatio >= 0.9
      ? 'rgba(239, 68, 68, 0.78)'
      : ramRatio > 0.72
        ? 'rgba(245, 197, 66, 0.72)'
        : ramRatio > 0.45
          ? 'rgba(16, 185, 129, 0.72)'
          : 'rgba(34, 211, 238, 0.72)';

  const breatheScale = (1.025 + ramRatio * 0.035).toFixed(3);
  const breatheZ = Math.round(12 + ramRatio * 18);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty('--tree-breathe-duration', breatheDurationCss);
    el.style.setProperty('--tree-breathe-glow', breatheGlowColor);
    el.style.setProperty('--tree-breathe-scale', breatheScale);
    el.style.setProperty('--tree-breathe-z', `${breatheZ}px`);
  }, [breatheDurationCss, breatheGlowColor, breatheScale, breatheZ]);

  useEffect(() => {
    const handleScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const chapterElements = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter]'));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const chapterId = entry.target.getAttribute('data-chapter') as WorldTreeChapterId | null;
            if (chapterId) {
              setActiveChapter(chapterId);
              if (chapterId !== 'hero' && chapterId !== 'nexus') {
                setActiveStratumId(chapterId);
              }
            }
          }
        });
      },
      { rootMargin: '-30% 0px -45% 0px', threshold: 0.05 }
    );
    chapterElements.forEach((el) => io.observe(el));

    let ctx: gsap.Context | null = null;
    if (!prefersReducedMotion && rootRef.current) {
      ctx = gsap.context(() => {
        chapterElements.forEach((section) => {
          if (section.getAttribute('data-chapter') === 'hero') return;
          const heading = section.querySelector('h2');
          if (!heading) return;
          gsap.fromTo(
            heading,
            { y: 18, opacity: 0.65 },
            {
              y: 0,
              opacity: 1,
              duration: 0.65,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: section,
                start: 'top 82%',
                toggleActions: 'play none none none'
              }
            }
          );
        });
      }, rootRef);
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      io.disconnect();
      ctx?.revert();
    };
  }, [forgeState !== null]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const handlePointerMove = (event: MouseEvent) => {
      if (cursorGlowRef.current) {
        cursorGlowRef.current.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      }
    };
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('mousemove', handlePointerMove);
  }, []);

  const scrollToChapter = useCallback((chapterId: WorldTreeChapterId) => {
    audioEngine.playClick();
    if (chapterId !== 'hero' && chapterId !== 'nexus') {
      const idx = DUAL_SYNC_STRATA.findIndex((s) => s.id === chapterId);
      setActiveStratumId(chapterId);
      audioEngine.playStratumGlide(Math.max(0, idx));
    }
    const target = document.getElementById(`chapter-${chapterId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const triggerRewardLoop = useCallback((label: string, xpDelta: number, skipDefaultAudio = false) => {
    const evt: GameRewardEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      xpDelta,
      timestamp: Date.now()
    };
    setSessionXp((prev) => prev + xpDelta);
    setLastReward(evt);
    setEnergyPulseTrigger((prev) => prev + 1);
    if (!skipDefaultAudio) {
      audioEngine.playXpGain();
    }
    setTimeout(() => {
      setLastReward((curr) => (curr?.id === evt.id ? null : curr));
    }, 3600);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'Escape') {
        if (activeModal) setActiveModal(null);
        else if (liveVoiceOpen) setLiveVoiceOpen(false);
        else if (activeDrawer) setActiveDrawer(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeDrawer, activeModal, liveVoiceOpen]);

  const activeStratum =
    DUAL_SYNC_STRATA.find((s) => s.id === activeStratumId) || DUAL_SYNC_STRATA[0];

  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);
  const sovereignTier = runtime.cloudBrain?.topology.sovereignTier ?? 'S-CLASS SOVEREIGN';
  const totalXp = (runtime.cloudBrain?.topology.totalXp ?? 4820) + sessionXp;

  const toggleDrawer = (mode: Exclude<DrawerMode, null>) => {
    audioEngine.playClick();
    setActiveDrawer((curr) => (curr === mode ? null : mode));
  };

  const handleReclaimRam = () => {
    setSimulatedRamMB(null);
    void runtime.executeCommand('optimize-memory').then((res) => {
      triggerRewardLoop(
        res ? `Reclaimed ${res.reclaimedMB} MB RAM` : '8GB Scarcity reclaim completed',
        35
      );
    });
  };

  const handlePulseSsm = () => {
    audioEngine.playStatePulse();
    setActiveStratumId('ouroboros');
    triggerRewardLoop('Ouroboros 1.58-bit SSM pulse synchronized', 25, true);
  };

  const handleOpenRealmLaunch = useCallback((realm: HubRealm, node?: HubEndpointNode) => {
    audioEngine.playClick();
    setLaunchDrawerState({
      realm,
      node: node || null,
      routeLabel: undefined,
      routeUri: undefined,
      targetOverride: null
    });
  }, []);

  const handleOpenChannelLaunch = useCallback(
    (
      realm: HubRealm,
      routeLabel: string,
      routeUri: string,
      target: HubHandoffTarget
    ) => {
      audioEngine.playClick();
      setLaunchDrawerState({
        realm,
        node: null,
        routeLabel,
        routeUri,
        targetOverride: target
      });
    },
    []
  );

  const handleExecuteHubTarget = useCallback(
    (target: HubHandoffTarget, label: string) => {
      audioEngine.playClick();
      if (target.kind === 'chapter') {
        scrollToChapter(target.chapterId);
      } else if (target.kind === 'modal') {
        setActiveModal(target.modal);
      } else if (target.kind === 'drawer') {
        setActiveDrawer(target.drawer);
      }
      triggerRewardLoop(`Handoff verified: ${label}`, 20);
    },
    [scrollToChapter, triggerRewardLoop]
  );

  return (
    <HubLaunchProvider
      value={{
        openRealmLaunch: handleOpenRealmLaunch,
        openChannelLaunch: handleOpenChannelLaunch,
        jumpToNexus: () => scrollToChapter('nexus')
      }}
    >
    <div
      ref={rootRef}
      className="relative min-h-screen w-full overflow-x-clip bg-[#020508] text-[#e6f4f5] font-sans"
    >
      {/* Subtle Ambient Cursor Glow (desktop only, reduced-motion safe) */}
      <div ref={cursorGlowRef} className="hub-cursor-glow hidden lg:block" aria-hidden="true" />

      {/* ================= STICKY 3-ZONE TOP BAR (STRICT SINGLE-ROW CONTRACT) ================= */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-6 lg:px-8 bg-[#010509]/92 border-b border-[#73d7ed]/20 flex items-center justify-between gap-6">
        {/* Zone 1: Sigil + Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => scrollToChapter('hero')}
          className="inline-flex items-center gap-3 font-heraldic text-sm sm:text-base font-bold tracking-[0.12em] text-[#f0d7a2] hover:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <WorldTreeSigil className="w-8 h-8" />
          <span>CAMELOT-VPS</span>
        </button>

        {/* Zone 2: 5 Concise Single-Line Chapter Links */}
        <nav aria-label="World Tree Chapters" className="hidden md:flex items-center gap-6">
          {CHAPTER_NAV.map((item) => {
            const isCurrent = activeChapter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToChapter(item.id)}
                className={`py-1.5 text-sm font-medium border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  isCurrent
                    ? 'border-amber-400 text-amber-100'
                    : 'border-transparent text-slate-300 hover:text-cyan-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Auth + Control Dock */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signOutUser()}
              title={`Signed in as ${user.email || user.displayName}`}
              className="px-3 py-2 min-h-[38px] border border-cyan-500/30 bg-[#041219] hover:border-amber-400/60 text-xs font-mono text-cyan-100 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline max-w-[110px] truncate">
                {user.displayName?.split(' ')[0] || 'Sign Out'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signIn()}
              className="px-3 py-2 min-h-[38px] border border-amber-400/45 bg-[#041219] hover:bg-amber-400/15 text-xs font-mono text-amber-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              isCriticalAlert ? setActiveModal('diagnostics') : toggleDrawer('studio')
            }
            className={`px-3.5 py-2 min-h-[38px] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isCriticalAlert
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-emerald-500 hover:bg-emerald-400 text-[#01070a]'
            }`}
          >
            {isCriticalAlert ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{isCriticalAlert ? 'Diagnostics' : 'Control Dock'}</span>
          </button>
        </div>
      </header>

      {/* ================= UNOBTRUSIVE RIGHT-EDGE VERTICAL ALTITUDE RAIL (XL+) ================= */}
      <aside
        aria-label="Altitude Scroll Progress"
        className="hidden xl:flex fixed right-4 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-3 pointer-events-auto"
      >
        <div className="w-0.5 h-24 bg-[#07202b] overflow-hidden mr-1.5">
          <div
            className="w-full bg-gradient-to-b from-amber-400 via-cyan-400 to-emerald-400 transition-all duration-150"
            style={{ height: `${Math.round(scrollProgress * 100)}%` }}
          />
        </div>
        {CHAPTER_NAV.map((item) => {
          const active = activeChapter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToChapter(item.id)}
              className={`text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                active ? 'text-amber-300 font-semibold' : 'text-slate-500 hover:text-cyan-200'
              }`}
            >
              {item.altitude}
            </button>
          );
        })}
      </aside>

      {/* ================= HERO: DUAL SYNC WORLD TREE SHOWCASE ================= */}
      <main>
        <section
          id="chapter-hero"
          data-chapter="hero"
          className="relative w-full bg-[#020508]"
        >
          {/* Full-Bleed Summit Hero Showcase */}
          <div className="relative overflow-hidden border-b border-[#73d7ed]/15">
            <img
              src={WORLD_TREE_CONTROL_CENTER_IMG}
              alt="Camelot-VPS Sovereign World Tree command chamber"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-55 select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(1,5,8,0.94)_0%,rgba(1,5,8,0.58)_48%,rgba(1,5,8,0.82)_100%),linear-gradient(180deg,rgba(1,5,8,0.35),transparent_42%,#020508_100%)]"
            />

            <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-12 lg:pt-16 lg:pb-16 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-10 items-end">
              <div className="space-y-5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300 tabular-nums">
                  <span className="tracking-[0.26em] text-[#6fe0f3]">
                    THE SOVEREIGN OPERATING PLANE
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">{sovereignTier}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-cyan-300">{totalXp.toLocaleString()} XP</span>
                  <span aria-hidden="true">·</span>
                  <span className={ramPercent >= 90 ? 'text-rose-400 font-semibold' : 'text-slate-200'}>
                    RAM {ramPercent}%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={bifrostSealed ? 'text-rose-400' : 'text-emerald-400'}>
                    {bifrostSealed ? (
                      <span className="inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Bifrost Sealed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Bifrost Open
                      </span>
                    )}
                  </span>
                </div>

                <h1 className="font-heraldic text-4xl sm:text-5xl lg:text-6xl font-medium text-[#f3dfb5] tracking-tight leading-[1.04] drop-shadow-[0_4px_28px_rgba(0,0,0,0.9)] text-balance">
                  Camelot-VPS
                  <span className="block text-[0.68em] italic font-normal text-[#f4f8f8] mt-1">
                    Worlds, united.
                  </span>
                </h1>

                <p className="text-sm sm:text-base text-[#b8cacd] leading-relaxed max-w-2xl">
                  One cinematic interface for command, cognition, memory, routing, and inference.
                  Descend from Memcastle Apex to Open Viking VFS Roots across four interactive strata
                  uniting Skills, Twin Brains, Hermes Memory, Live Voice, and generative media studios.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToChapter('apex')}
                    className="px-5 py-3 min-h-[44px] border border-[#58dff5]/75 bg-[#031015]/85 hover:bg-[#58dff5]/15 text-[#eefcfd] font-mono text-xs tracking-[0.16em] inline-flex items-center gap-4 whitespace-nowrap transition-all cursor-pointer"
                  >
                    <span>ENTER THE HUB</span>
                    <ArrowDown className="w-4 h-4 text-[#58dff5]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setLiveVoiceOpen((v) => !v);
                    }}
                    className={`px-4 py-3 min-h-[44px] border text-xs font-mono font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                      liveVoiceOpen
                        ? 'border-cyan-300 bg-cyan-400 text-[#01070a]'
                        : 'border-amber-400/50 bg-[#04141c]/85 hover:bg-amber-400/15 text-amber-200'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>{liveVoiceOpen ? 'Hide Live Voice' : 'Live Voice'}</span>
                  </button>
                </div>
              </div>

              {/* Summit Quick-Jump Realm Rail */}
              <nav
                aria-label="Sovereign Realms Quick Jump"
                className="border-t border-[#81d6e7]/30 divide-y divide-[#81d6e7]/18 bg-[#02090d]/70 px-3"
              >
                {HUB_REALMS.map((realm) => (
                  <button
                    key={realm.id}
                    type="button"
                    onClick={() => scrollToChapter(realm.chapterId)}
                    className="w-full py-3 px-2 flex items-center gap-4 text-left hover:pl-3.5 hover:bg-cyan-400/[0.07] transition-all cursor-pointer group"
                  >
                    <b
                      className="font-heraldic text-lg font-medium w-7 shrink-0"
                      style={{ color: realm.color }}
                    >
                      {realm.index}
                    </b>
                    <span className="min-w-0 flex-1">
                      <span className="block font-heraldic text-sm text-[#f3dfb5] group-hover:text-white tracking-wide truncate">
                        {realm.name}
                      </span>
                      <small className="block font-mono text-[9px] tracking-[0.14em] text-[#7ea1a8] truncate mt-0.5">
                        {realm.system}
                      </small>
                    </span>
                  </button>
                ))}
              </nav>
            </div>
          </div>

          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-5">

            {/* Workspace Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-cyan-500/15">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex lg:hidden items-center bg-[#041016] border border-cyan-500/20 p-0.5">
                  <button
                    type="button"
                    onClick={() => setMobilePane('2d')}
                    className={`px-2.5 py-1.5 min-h-[34px] text-xs font-mono cursor-pointer ${
                      mobilePane === '2d' ? 'bg-cyan-400 text-[#01070a] font-semibold' : 'text-slate-400'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePane('3d')}
                    className={`px-2.5 py-1.5 min-h-[34px] text-xs font-mono cursor-pointer ${
                      mobilePane === '3d' ? 'bg-amber-400 text-[#01070a] font-semibold' : 'text-slate-400'
                    }`}
                  >
                    3D
                  </button>
                </div>

                <div className="flex items-center gap-1 bg-[#041016] border border-cyan-500/20 p-0.5 overflow-x-auto no-scrollbar">
                  {DUAL_SYNC_STRATA.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        audioEngine.playStratumGlide(idx);
                        setActiveStratumId(s.id);
                      }}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-mono whitespace-nowrap cursor-pointer ${
                        activeStratum.id === s.id
                          ? 'bg-amber-400/20 text-amber-200 font-semibold'
                          : 'text-slate-400 hover:text-cyan-100'
                      }`}
                    >
                      {s.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'respiration' as const, label: 'Respiration' },
                  { id: 'knights' as const, label: 'Knights' },
                  { id: 'mesh' as const, label: 'Mesh' },
                  { id: 'bifrost' as const, label: 'Bifrost' },
                  { id: 'studio' as const, label: 'Studio & Audit' }
                ].map((drawer) => (
                  <button
                    key={drawer.id}
                    type="button"
                    onClick={() => toggleDrawer(drawer.id)}
                    className={`px-3 py-1.5 min-h-[36px] border text-xs font-mono whitespace-nowrap transition-colors cursor-pointer ${
                      activeDrawer === drawer.id
                        ? 'border-amber-400 bg-amber-400/15 text-amber-100'
                        : 'border-cyan-500/20 bg-[#041016] text-slate-300 hover:text-cyan-100'
                    }`}
                  >
                    {drawer.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={handlePulseSsm}
                  className="px-3 py-1.5 min-h-[36px] border border-cyan-400/50 bg-[#041820] hover:bg-cyan-400 text-cyan-200 hover:text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Pulse SSM</span>
                </button>
              </div>
            </div>
          </div>

          <DualSyncStage
            activeStratum={activeStratum}
            onSelectStratum={(id) => {
              setActiveStratumId(id);
              const idx = DUAL_SYNC_STRATA.findIndex((s) => s.id === id);
              audioEngine.playStratumGlide(Math.max(0, idx));
            }}
            onOpenStratumModal={(modal) => setActiveModal(modal)}
            onJumpToChapter={(id) => scrollToChapter(id)}
            breatheModeActive={breatheModeActive}
            breatheDurationCss={breatheDurationCss}
            breatheGlowColor={breatheGlowColor}
            ramPercent={ramPercent}
            energyPulseTrigger={energyPulseTrigger}
            mobilePane={mobilePane}
            tweaks={tweaks}
          />
        </section>

        {/* ================= FOUR INTERACTIVE WORLD TREE STRATA CHAPTERS ================= */}
        {forgeLoading && !forgeState && (
          <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-3">
            <div className="inline-flex items-center gap-2 text-sm font-mono text-cyan-300">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Hydrating World Tree Forge workspaces...</span>
            </div>
          </section>
        )}

        {forgeError && !forgeState && (
          <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="p-6 border border-rose-500/40 bg-rose-950/30 flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-rose-200 font-mono">{forgeError}</div>
              <button
                type="button"
                onClick={() => void fetchForgeState()}
                className="px-4 py-2 min-h-[40px] bg-rose-500 hover:bg-rose-400 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          </section>
        )}

        {forgeState && (
          <>
            <ApexSkillsChapter
              skills={forgeState.skills}
              onStateUpdated={setForgeState}
              onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
            />

            <CanopyNotebookChapter
              notebooks={forgeState.notebooks}
              skills={forgeState.skills}
              onStateUpdated={setForgeState}
              onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
            />

            <OuroborosHermesChapter
              hermes={forgeState.hermes}
              onStateUpdated={setForgeState}
              onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
              onJumpToApex={() => scrollToChapter('apex')}
            />

            <RootsHyperFramesChapter
              scenes={forgeState.hyperframes}
              ramPercent={ramPercent}
              onStateUpdated={setForgeState}
              onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
            />
          </>
        )}
        {/* ================= UNIFIED CONTROL PLANE: THE NEXUS ================= */}
        <TheNexusSection
          onOpenChannel={handleOpenChannelLaunch}
          onJumpToChapter={scrollToChapter}
        />
      </main>

      {/* ================= QUIET EDITORIAL FOOTER ================= */}
      <footer className="w-full bg-[#010406] border-t border-[#18343c] py-10">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3.5">
            <WorldTreeSigil className="w-10 h-10" />
            <div className="space-y-0.5">
              <div className="font-heraldic text-sm font-bold tracking-[0.12em] text-[#f0d7a2]">
                CAMELOT-VPS
              </div>
              <p className="font-mono text-[10px] tracking-[0.18em] text-[#72cbdc]">
                MEMCASTLE CONTROL CONSOLE
              </p>
            </div>
          </div>

          <p className="font-mono text-[10px] tracking-[0.2em] text-[#6d8a90]">
            HUMANITY × AI × HIGHER GROUND
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400">
            <button
              type="button"
              onClick={() => scrollToChapter('hero')}
              className="hover:text-[#66dff2] tracking-[0.12em] cursor-pointer"
            >
              RETURN TO SUMMIT
            </button>
            <span aria-hidden="true" className="text-cyan-900">·</span>
            <button
              type="button"
              onClick={() => setLiveVoiceOpen(true)}
              className="hover:text-cyan-200 cursor-pointer"
            >
              Live Voice
            </button>
            <span aria-hidden="true" className="text-cyan-900">·</span>
            <button
              type="button"
              onClick={() => toggleDrawer('studio')}
              className="hover:text-cyan-200 cursor-pointer"
            >
              Studio &amp; Audit
            </button>
            <span aria-hidden="true" className="text-cyan-900">·</span>
            <button
              type="button"
              onClick={() => setActiveModal('diagnostics')}
              className="hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Diagnostics</span>
            </button>
          </div>
        </div>
      </footer>

      {/* ================= NON-BLOCKING XP FEEDBACK TOAST ================= */}
      {lastReward && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 px-4 py-3 bg-[#04141c] border border-amber-400/50 shadow-[0_12px_32px_rgba(0,0,0,0.75)] flex items-center gap-2.5 text-xs font-mono text-amber-50 tabular-nums"
        >
          <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className="max-w-[260px] truncate">{lastReward.label}</span>
          <span className="text-amber-300 font-semibold shrink-0">+{lastReward.xpDelta} XP</span>
        </div>
      )}

      {/* ================= LIVE VOICE CONSOLE (gemini-4-live) ================= */}
      <LiveVoiceConsole
        isOpen={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        onTriggerReward={triggerRewardLoop}
      />

      {/* ================= COLLAPSIBLE SOVEREIGN CONTROL DRAWERS ================= */}
      <DualSyncDrawers
        activeDrawer={activeDrawer}
        onSelectDrawer={setActiveDrawer}
        activeUsedRamMB={activeUsedRamMB}
        capacityMB={capacityMB}
        ramRatio={ramRatio}
        ramPercent={ramPercent}
        breatheDurationCss={breatheDurationCss}
        breathsPerMinute={breathsPerMinute}
        breatheModeActive={breatheModeActive}
        onToggleBreathe={() => setBreatheModeActive((prev) => !prev)}
        simulatedRamMB={simulatedRamMB}
        onSetSimulatedRamMB={setSimulatedRamMB}
        onReclaimRam={handleReclaimRam}
        tweaks={tweaks}
        onUpdateTweaks={updateTweaks}
        onResetTweaks={resetTweaks}
        onTriggerReward={triggerRewardLoop}
      />

      {/* ================= ON-DEMAND DEEP INSPECTOR MODALS ================= */}
      <Suspense fallback={null}>
        {activeModal === 'diagnostics' && (
          <SystemDiagnosticsModal
            isOpen={true}
            onClose={() => setActiveModal(null)}
            onOptimizeMemory={handleReclaimRam}
          />
        )}
        {activeModal === 'memcastle' && (
          <MemcastleModal isOpen={true} onClose={() => setActiveModal(null)} />
        )}
        {activeModal === 'twin_brains' && (
          <TwinBrainsModal isOpen={true} onClose={() => setActiveModal(null)} />
        )}
        {activeModal === 'ouroboros' && (
          <OuroborosModal isOpen={true} onClose={() => setActiveModal(null)} />
        )}
        {activeModal === 'viking' && (
          <VikingRefractionsModal isOpen={true} onClose={() => setActiveModal(null)} />
        )}
      </Suspense>

      {/* ================= SECURE HANDOFF LAUNCH DRAWER ================= */}
      <SecureLaunchDrawer
        realm={launchDrawerState.realm}
        node={launchDrawerState.node}
        routeLabel={launchDrawerState.routeLabel}
        routeUri={launchDrawerState.routeUri}
        targetOverride={launchDrawerState.targetOverride}
        onClose={() => setLaunchDrawerState({ realm: null, node: null })}
        onExecuteTarget={handleExecuteHubTarget}
      />
    </div>
    </HubLaunchProvider>
  );
};
