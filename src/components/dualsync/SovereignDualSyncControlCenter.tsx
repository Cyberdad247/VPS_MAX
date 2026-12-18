import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity,
  ArrowUp,
  Command,
  LogIn,
  LogOut,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  RefreshCw,
  SlidersHorizontal,
  Sparkles
} from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import { audioEngine } from '../../utils/audioEngine';
import {
  DUAL_SYNC_STRATA,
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
import { CanopyNotebookChapter } from '../forge/CanopyNotebookChapter';
import { OuroborosHermesChapter } from '../forge/OuroborosHermesChapter';
import { LiveVoiceConsole } from '../multimodal/LiveVoiceConsole';
import { WorldTreeSigil } from '../hub/WorldTreeSigil';
import { HubLaunchProvider } from '../hub/HubLaunchContext';
import { TheNexusSection } from '../hub/TheNexusSection';
import { SecureLaunchDrawer } from '../hub/SecureLaunchDrawer';
import type { HubEndpointNode, HubHandoffTarget, HubRealm } from '../hub/realmHubData';
import {
  WorldTreeCinematicHub,
  type CinematicRealmId,
  type RealmLaunchRequest
} from '../cinematic/WorldTreeCinematicHub';
import { ThroneRoomWorkspace } from '../throne/ThroneRoomWorkspace';
import {
  CommandPaletteModal,
  PALETTE_ICONS,
  type CommandPaletteItem
} from '../cinematic/CommandPaletteModal';
import { StageAndMediaWorkspace } from '../cinematic/StageAndMediaWorkspace';
import { CinematicAtmosphereCanvas } from '../cinematic/CinematicAtmosphereCanvas';
import { CinematicStratumDivider } from '../cinematic/CinematicStratumDivider';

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

type FocusableRealmId = Exclude<CinematicRealmId, 'hub' | 'throne'>;

const REALM_NAV: Array<{
  id: CinematicRealmId;
  label: string;
  altitude: string;
  keyHint: string;
  accentClass: string;
}> = [
  { id: 'hub', label: 'World Tree', altitude: '+4500m', keyHint: '1', accentClass: 'bg-[#f2bd62]' },
  { id: 'throne', label: 'Throne Room', altitude: '+3600m', keyHint: '2', accentClass: 'bg-cyan-300' },
  { id: 'notebooks', label: 'Notebooks', altitude: '+2800m', keyHint: '3', accentClass: 'bg-cyan-400' },
  { id: 'hermes', label: 'Hermes VPS', altitude: '+1200m', keyHint: '4', accentClass: 'bg-amber-400' },
  { id: 'stage', label: '3D Stage', altitude: '+0000m', keyHint: '5', accentClass: 'bg-emerald-400' },
  { id: 'nexus', label: 'Nexus', altitude: 'Core', keyHint: '6', accentClass: 'bg-cyan-300' }
];

const FOCUS_REALM_META: Record<FocusableRealmId, { title: string; subtitle: string }> = {
  notebooks: {
    title: 'Notebooks Studio',
    subtitle: 'Open-Notebook · Gemini NotebookLM MCP · Grounded Hermes Bridge'
  },
  hermes: {
    title: 'Hermes VPS & Agent Studio',
    subtitle: 'Ubuntu 26.04 Gateway · Bounded Memory · Apex Skills'
  },
  stage: {
    title: '3D Stage & Media Forge',
    subtitle: 'WebGPU 3D World · WebMCP · HyperFrames & Genie 4'
  },
  nexus: {
    title: 'The Nexus & Systems',
    subtitle: 'VPS Operations · Godot 4 WebSocket Bridge · MultiVoice Router'
  }
};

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

  // Full-page vertical parallax active stratum + optional Focus Mode overlay + Cinematic Tour
  const [activeRealm, setActiveRealm] = useState<CinematicRealmId>('hub');
  const [focusedRealm, setFocusedRealm] = useState<FocusableRealmId | null>(null);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [isTourPlaying, setIsTourPlaying] = useState<boolean>(false);

  const [notebooksSubTab, setNotebooksSubTab] = useState<
    'notebooklm' | 'studio' | 'documents' | 'semantic' | 'boilerplate'
  >('notebooklm');
  const [hermesSubTab, setHermesSubTab] = useState<'vps' | 'hermes' | 'skills' | 'chat'>('vps');
  const [stageSubTab, setStageSubTab] = useState<'webgpu' | 'foundry' | 'magnitude'>('webgpu');
  const [nexusSubTab, setNexusSubTab] = useState<'vps-godot' | 'fabric' | 'voice' | 'bifrost' | 'git-forge'>('vps-godot');
  const [pendingGitPrompt, setPendingGitPrompt] = useState<string | null>(null);

  const [activeStratumId, setActiveStratumId] = useState<StratumId>('apex');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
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
  const [energyPulseTrigger, setEnergyPulseTrigger] = useState<number>(0);

  // Live Forge + Hub telemetry snapshots
  const [forgeState, setForgeState] = useState<ForgeStateSnapshot | null>(null);
  const [forgeLoading, setForgeLoading] = useState<boolean>(true);
  const [forgeError, setForgeError] = useState<string | null>(null);
  const [vpsStatusSummary, setVpsStatusSummary] = useState<{
    reachable: boolean | null;
    authRequired: boolean;
    latencyMs: number;
  }>({ reachable: null, authRequired: false, latencyMs: 0 });
  const [godotClientCount, setGodotClientCount] = useState<number>(0);

  const [tweaks, setTweaks] = useState<DualSyncTweaks>(loadInitialTweaks);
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

  const refreshHubPulse = useCallback(async () => {
    try {
      const [vpsRes, godotRes] = await Promise.all([
        fetch('/api/hermes/status', { cache: 'no-store' }).catch(() => null),
        fetch('/api/godot/status', { cache: 'no-store' }).catch(() => null)
      ]);
      if (vpsRes && vpsRes.ok) {
        const vps = await vpsRes.json();
        setVpsStatusSummary({
          reachable: Boolean(vps.reachable),
          authRequired: vps.httpStatus === 401 || vps.httpStatus === 403,
          latencyMs: Number(vps.latencyMs || 0)
        });
      }
      if (godotRes && godotRes.ok) {
        const gdt = await godotRes.json();
        setGodotClientCount(Number(gdt.godotClientCount || 0));
      }
    } catch {
      // Non-fatal hub summary refresh
    }
  }, []);

  useEffect(() => {
    void fetchForgeState();
    void refreshHubPulse();
  }, [fetchForgeState, refreshHubPulse]);

  // Refresh GSAP ScrollTrigger bounds once async Forge strata mount
  useEffect(() => {
    if (!forgeState) return;
    const rafId = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [forgeState]);

  // Lock background page scroll cleanly while Focus Mode overlay is active
  useEffect(() => {
    if (!focusedRealm) return;
    setIsTourPlaying(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [focusedRealm]);

  // Interruptible Cinematic Auto-Tour smooth camera descent
  useEffect(() => {
    if (!isTourPlaying) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setIsTourPlaying(false);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const stopTour = () => setIsTourPlaying(false);
    window.addEventListener('wheel', stopTour, { passive: true });
    window.addEventListener('touchstart', stopTour, { passive: true });
    window.addEventListener('pointerdown', stopTour, { passive: true });

    const step = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (window.scrollY >= maxScroll - 4) {
        setIsTourPlaying(false);
        return;
      }
      window.scrollBy(0, (dt / 1000) * 145);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('wheel', stopTour);
      window.removeEventListener('touchstart', stopTour);
      window.removeEventListener('pointerdown', stopTour);
    };
  }, [isTourPlaying]);

  // Track vertical scroll progress (0..1) and active stratum via IntersectionObserver
  useEffect(() => {
    let raf = 0;
    const updateScrollProgress = () => {
      raf = 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / maxScroll)));
    };

    const onScroll = () => {
      if (!raf) {
        raf = window.requestAnimationFrame(updateScrollProgress);
      }
    };

    updateScrollProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    const strataEls = Array.from(document.querySelectorAll<HTMLElement>('[data-stratum]'));
    const ratios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.stratum;
          if (!id) continue;
          ratios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let bestId: CinematicRealmId | null = null;
        let bestRatio = 0;
        for (const [id, ratio] of ratios.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id as CinematicRealmId;
          }
        }
        if (bestId) {
          setActiveRealm(bestId);
        }
      },
      {
        rootMargin: '-20% 0px -35% 0px',
        threshold: [0, 0.1, 0.25, 0.5, 0.75]
      }
    );

    strataEls.forEach((el) => observer.observe(el));

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer.disconnect();
    };
  }, [forgeState]);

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
  const activeUsedRamMB = simulatedRamMB !== null ? simulatedRamMB : liveRamUsedMB;
  const ramRatio = Math.min(Math.max(activeUsedRamMB / capacityMB, 0.08), 0.995);
  const ramPercent = Math.round(ramRatio * 100);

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
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const handlePointerMove = (event: MouseEvent) => {
      if (cursorGlowRef.current) {
        cursorGlowRef.current.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      }
    };
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('mousemove', handlePointerMove);
  }, []);

  const openFocusMode = useCallback((realm: FocusableRealmId) => {
    audioEngine.playClick();
    setFocusedRealm(realm);
    setActiveRealm(realm);
  }, []);

  const navigateToRealm = useCallback((req: RealmLaunchRequest) => {
    setIsTourPlaying(false);
    setFocusedRealm(null);
    setActiveRealm(req.realm);

    if (req.realm === 'notebooks' && req.subTab) {
      setNotebooksSubTab(req.subTab as 'notebooklm' | 'studio' | 'documents' | 'semantic' | 'boilerplate');
    } else if (req.realm === 'hermes' && req.subTab) {
      setHermesSubTab(req.subTab as 'vps' | 'hermes' | 'skills' | 'chat');
    } else if (req.realm === 'stage' && req.subTab) {
      setStageSubTab(req.subTab as 'webgpu' | 'foundry' | 'magnitude');
    } else if (req.realm === 'nexus' && req.subTab) {
      setNexusSubTab(req.subTab as 'vps-godot' | 'fabric' | 'voice' | 'bifrost' | 'git-forge');
    }

    if (req.realm === 'notebooks') setActiveStratumId('brains');
    else if (req.realm === 'hermes') setActiveStratumId(req.subTab === 'skills' ? 'apex' : 'ouroboros');
    else if (req.realm === 'stage') setActiveStratumId('rivers');

    const idx = REALM_NAV.findIndex((r) => r.id === req.realm);
    if (idx >= 0) audioEngine.playStratumGlide(idx);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReduced ? 'auto' : 'smooth';

    window.requestAnimationFrame(() => {
      if (req.realm === 'hub') {
        window.scrollTo({ top: 0, behavior });
        return;
      }
      const targetEl = document.getElementById(`stratum-${req.realm}`);
      if (targetEl) {
        const y = targetEl.getBoundingClientRect().top + window.scrollY - 64;
        window.scrollTo({ top: Math.max(0, y), behavior });
      }
    });
  }, []);

  // Legacy chapter-id compatibility adapter
  const jumpToChapter = useCallback(
    (chapterId: WorldTreeChapterId) => {
      audioEngine.playClick();
      if (chapterId === 'hero') navigateToRealm({ realm: 'hub' });
      else if (chapterId === 'brains') navigateToRealm({ realm: 'notebooks', subTab: 'studio' });
      else if (chapterId === 'apex') navigateToRealm({ realm: 'hermes', subTab: 'skills' });
      else if (chapterId === 'ouroboros') navigateToRealm({ realm: 'hermes', subTab: 'vps' });
      else if (chapterId === 'rivers') navigateToRealm({ realm: 'stage', subTab: 'foundry' });
      else if (chapterId === 'nexus') navigateToRealm({ realm: 'nexus', subTab: 'vps-godot' });
    },
    [navigateToRealm]
  );

  const triggerRewardLoop = useCallback((label: string, xpDelta: number, skipDefaultAudio = false) => {
    const evt: GameRewardEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      xpDelta,
      timestamp: Date.now()
    };
    setLastReward(evt);
    setEnergyPulseTrigger((prev) => prev + 1);
    if (!skipDefaultAudio) {
      audioEngine.playXpGain();
    }
    setTimeout(() => {
      setLastReward((curr) => (curr?.id === evt.id ? null : curr));
    }, 3400);
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K, 1-5 smooth stratum descent, Escape close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || (e.target as HTMLElement)?.isContentEditable;

      if (e.key === 'Escape') {
        if (commandPaletteOpen) setCommandPaletteOpen(false);
        else if (activeModal) setActiveModal(null);
        else if (liveVoiceOpen) setLiveVoiceOpen(false);
        else if (activeDrawer) setActiveDrawer(null);
        else if (focusedRealm) setFocusedRealm(null);
        return;
      }

      if (isTyping || commandPaletteOpen || activeModal) return;

      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < REALM_NAV.length) {
        navigateToRealm({ realm: REALM_NAV[idx].id });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeDrawer, activeModal, commandPaletteOpen, focusedRealm, liveVoiceOpen, navigateToRealm]);

  const activeStratum =
    DUAL_SYNC_STRATA.find((s) => s.id === activeStratumId) || DUAL_SYNC_STRATA[0];
  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);

  const toggleDrawer = useCallback((mode: Exclude<DrawerMode, null>) => {
    audioEngine.playClick();
    setActiveDrawer((curr) => (curr === mode ? null : mode));
  }, []);

  const handleReclaimRam = useCallback(() => {
    setSimulatedRamMB(null);
    void runtime.executeCommand('optimize-memory').then((res) => {
      triggerRewardLoop(
        res ? `Reclaimed ${res.reclaimedMB} MB RAM` : '8GB Scarcity reclaim completed',
        35
      );
    });
  }, [runtime, triggerRewardLoop]);

  const handlePulseSsm = useCallback(() => {
    audioEngine.playStatePulse();
    setActiveStratumId('ouroboros');
    triggerRewardLoop('Ouroboros 1.58-bit SSM pulse synchronized', 25, true);
  }, [triggerRewardLoop]);

  const handleBroadcastGodotPulse = useCallback(() => {
    void fetch('/api/godot/emit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'world:pulse',
        source: 'Command Palette',
        payload: { stratum: activeStratumId, intensity: 1.0 }
      })
    }).then(() => {
      triggerRewardLoop('Sent World Tree pulse to Godot 4 bridge', 25);
      void refreshHubPulse();
    });
  }, [activeStratumId, refreshHubPulse, triggerRewardLoop]);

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
        jumpToChapter(target.chapterId);
      } else if (target.kind === 'modal') {
        setActiveModal(target.modal);
      } else if (target.kind === 'drawer') {
        setActiveDrawer(target.drawer);
      }
      triggerRewardLoop(`Opened ${label}`, 20);
    },
    [jumpToChapter, triggerRewardLoop]
  );

  const commandItems = useMemo<CommandPaletteItem[]>(
    () => [
      {
        id: 'realm-hub',
        group: 'Workspaces',
        label: 'World Tree Summit (+4500m)',
        description: 'Scroll to the 3D parallax World Tree summit with clickable spatial hotspots',
        shortcut: '1',
        keywords: 'home map hub world tree landmarks overview summit top',
        icon: PALETTE_ICONS.Sparkles,
        onSelect: () => navigateToRealm({ realm: 'hub' })
      },
      {
        id: 'realm-throne',
        group: 'Workspaces',
        label: 'Throne Room · Council of Mages (+3600m)',
        description: '3-pane Throne Room ChatGPT workspace, L0–L7 stack & Heimdall Bifrost',
        shortcut: '2',
        keywords: 'throne room council mages chat memcastle heimdall bifrost l0 l7',
        icon: PALETTE_ICONS.Sparkles,
        onSelect: () => navigateToRealm({ realm: 'throne' })
      },
      {
        id: 'realm-notebooks',
        group: 'Workspaces',
        label: 'Notebooks Studio (+2800m)',
        description: 'Open-Notebook, Gemini NotebookLM MCP, Documents & Semantic Search',
        shortcut: '3',
        keywords: 'canopy open notebook notebooklm mcp docs semantic',
        icon: PALETTE_ICONS.BookOpen,
        onSelect: () => navigateToRealm({ realm: 'notebooks', subTab: 'notebooklm' })
      },
      {
        id: 'realm-hermes',
        group: 'Workspaces',
        label: 'Hermes VPS & Agent Studio (+1200m)',
        description: 'Live Ubuntu 26.04 HermesAgent gateway, MEMORY.md & Apex Skills',
        shortcut: '4',
        keywords: 'ouroboros vps hermes agent memory skills chat',
        icon: PALETTE_ICONS.Server,
        onSelect: () => navigateToRealm({ realm: 'hermes', subTab: 'vps' })
      },
      {
        id: 'realm-stage',
        group: 'Workspaces',
        label: '3D Stage & Media Forge (+0000m)',
        description: 'Native WebGPU 3D Game (Aegis Pulse), WebMCP & HyperFrames/Genie 4',
        shortcut: '5',
        keywords: 'webgpu 3d game video webcodecs hyperframes genie',
        icon: PALETTE_ICONS.Gamepad2,
        onSelect: () => navigateToRealm({ realm: 'stage', subTab: 'webgpu' })
      },
      {
        id: 'realm-nexus',
        group: 'Workspaces',
        label: 'The Nexus & Systems (Core)',
        description: 'Ubuntu VPS Operations, Godot 4 /ws/godot Bridge & MultiVoice Router',
        shortcut: '6',
        keywords: 'nexus godot websocket multivoice orbital fabric',
        icon: PALETTE_ICONS.Radio,
        onSelect: () => navigateToRealm({ realm: 'nexus', subTab: 'vps-godot' })
      },
      {
        id: 'focus-notebooks',
        group: 'Studios & Bridges',
        label: 'Focus Mode: Notebooks Studio',
        description: 'Isolate Open-Notebook & NotebookLM full-screen without losing scroll position',
        keywords: 'focus fullscreen notebooks studio',
        icon: PALETTE_ICONS.BookOpen,
        onSelect: () => openFocusMode('notebooks')
      },
      {
        id: 'focus-hermes',
        group: 'Studios & Bridges',
        label: 'Focus Mode: Hermes VPS Gateway',
        description: 'Isolate Ubuntu 26.04 HermesAgent & Bounded Memory full-screen',
        keywords: 'focus fullscreen hermes vps agent',
        icon: PALETTE_ICONS.Server,
        onSelect: () => openFocusMode('hermes')
      },
      {
        id: 'focus-stage',
        group: 'Studios & Bridges',
        label: 'Focus Mode: 3D WebGPU Stage & Media Forge',
        description: 'Isolate the playable 3D WebGPU world & HyperFrames studio full-screen',
        keywords: 'focus fullscreen webgpu 3d stage hyperframes',
        icon: PALETTE_ICONS.Gamepad2,
        onSelect: () => openFocusMode('stage')
      },
      {
        id: 'focus-nexus',
        group: 'Studios & Bridges',
        label: 'Focus Mode: The Nexus & Godot 4 Bridge',
        description: 'Isolate VPS Ops, Godot 4 WebSocket Bridge & MultiVoice full-screen',
        keywords: 'focus fullscreen nexus godot multivoice',
        icon: PALETTE_ICONS.Radio,
        onSelect: () => openFocusMode('nexus')
      },
      {
        id: 'studio-open-notebook',
        group: 'Studios & Bridges',
        label: 'Open-Notebook + Grounded Hermes Bridge',
        description: 'Query your live Hermes VPS grounded in checked notebook sources',
        keywords: 'open notebook sources synthesis hermes bridge',
        icon: PALETTE_ICONS.BookOpen,
        onSelect: () => navigateToRealm({ realm: 'notebooks', subTab: 'studio' })
      },
      {
        id: 'studio-hermes-memory',
        group: 'Studios & Bridges',
        label: 'Hermes Bounded Memory & Self-Review',
        description: 'Edit MEMORY.md / USER.md synced to Firestore and crystallize skills',
        keywords: 'memory user md firestore self review fts5',
        icon: PALETTE_ICONS.BrainCircuit,
        onSelect: () => navigateToRealm({ realm: 'hermes', subTab: 'hermes' })
      },
      {
        id: 'studio-apex-skills',
        group: 'Studios & Bridges',
        label: 'Apex Skills & Deep Research',
        description: 'Run SKILL.md packages, Google Search Grounding & L0–L7 stack',
        keywords: 'apex skills research bifrost stack',
        icon: PALETTE_ICONS.Sparkles,
        onSelect: () => navigateToRealm({ realm: 'hermes', subTab: 'skills' })
      },
      {
        id: 'studio-hyperframes',
        group: 'Studios & Bridges',
        label: 'HyperFrames 30fps, FFmpeg Skill & Genie 4',
        description: 'Compile 30fps MP4 videos, probe/trim/grade with FFmpeg, and launch Genie 4',
        keywords: 'roots hyperframes ffmpeg mp4 probe trim svg omni video genie',
        icon: PALETTE_ICONS.Film,
        onSelect: () => navigateToRealm({ realm: 'stage', subTab: 'foundry' })
      },
      {
        id: 'studio-magnitude',
        group: 'Studios & Bridges',
        label: 'Magnitude Visual QA (Act · Extract · Verify)',
        description: 'Run interactive browser-agent stratum walkthroughs and Gemini layout checks',
        keywords: 'magnitude visual qa browser agent act extract verify audit dom',
        icon: PALETTE_ICONS.Activity,
        onSelect: () => navigateToRealm({ realm: 'stage', subTab: 'magnitude' })
      },
      {
        id: 'studio-multivoice',
        group: 'Studios & Bridges',
        label: 'Arthur MultiVoice Router',
        description: 'TTS synthesis, dual-host podcasts & STT transcription',
        keywords: 'voice tts stt podcast audio',
        icon: PALETTE_ICONS.Mic,
        onSelect: () => navigateToRealm({ realm: 'nexus', subTab: 'voice' })
      },
      {
        id: 'studio-bifrost-nexus',
        group: 'Studios & Bridges',
        label: 'Full Bifrost Bridge & Universal LLM Enclave',
        description: 'Probe Universal LLM, WorldMonitor, MultiVoice & God’s Eye through 5 Heimdall gates',
        keywords: 'bifrost omni-router universal llm heimdall hermes bridge probe',
        icon: PALETTE_ICONS.Shield,
        onSelect: () => navigateToRealm({ realm: 'nexus', subTab: 'bifrost' })
      },
      {
        id: 'studio-git-forge',
        group: 'Studios & Bridges',
        label: 'Self-Hosted Git Forge (Gitea MCP)',
        description: 'Inspect self-hosted Gitea repos, issues, branches, PRs, webhooks & R5 HITL mirroring',
        keywords: 'gitea git github self-host mcp branch pr issue mirror caddy',
        icon: PALETTE_ICONS.Server,
        onSelect: () => navigateToRealm({ realm: 'nexus', subTab: 'git-forge' })
      },
      {
        id: 'action-live-voice',
        group: 'System Tools & Actions',
        label: liveVoiceOpen ? 'Close Live Voice Console' : 'Open Live Voice Console',
        description: 'Real-time bidirectional voice session over /ws/live-voice',
        keywords: 'live voice mic audio duplex',
        icon: PALETTE_ICONS.Mic,
        onSelect: () => setLiveVoiceOpen((v) => !v)
      },
      {
        id: 'action-godot-pulse',
        group: 'System Tools & Actions',
        label: 'Broadcast Pulse to Godot 4 Bridge',
        description: 'Emit a live world:pulse event over /ws/godot',
        keywords: 'godot ws pulse emit broadcast',
        icon: PALETTE_ICONS.Radio,
        onSelect: handleBroadcastGodotPulse
      },
      {
        id: 'action-bifrost',
        group: 'System Tools & Actions',
        label: 'Bifrost Zero-Trust & Knights / Mesh Drawers',
        description: 'Open slide-over controls for Bifrost gates, Knights, Mesh & Respiration',
        keywords: 'bifrost security knights mesh respiration drawer',
        icon: PALETTE_ICONS.Shield,
        onSelect: () => toggleDrawer('bifrost')
      },
      {
        id: 'action-studio-prefs',
        group: 'System Tools & Actions',
        label: 'Audio, Motion & Audit Preferences',
        description: 'Tune sound effects, parallax intensity, and audit trail',
        keywords: 'settings tweaks audio motion preferences studio',
        icon: PALETTE_ICONS.SlidersHorizontal,
        onSelect: () => toggleDrawer('studio')
      },
      {
        id: 'action-diagnostics',
        group: 'System Tools & Actions',
        label: 'System Diagnostics & 8GB RAM Optimizer',
        description: 'Inspect host telemetry and reclaim container memory',
        keywords: 'diagnostics ram memory cpu scarcity',
        icon: PALETTE_ICONS.Activity,
        onSelect: () => setActiveModal('diagnostics')
      },
      {
        id: 'action-audio-toggle',
        group: 'System Tools & Actions',
        label: tweaks.audioEnabled ? 'Mute UI Sound Effects' : 'Enable UI Sound Effects',
        description: 'Toggle subtle procedural Web Audio interaction feedback',
        keywords: 'mute sound audio volume',
        icon: tweaks.audioEnabled ? PALETTE_ICONS.VolumeX : PALETTE_ICONS.Volume2,
        onSelect: () => updateTweaks({ audioEnabled: !tweaks.audioEnabled })
      },
      {
        id: 'action-auth',
        group: 'System Tools & Actions',
        label: user ? `Sign Out (${user.displayName || user.email || 'Account'})` : 'Sign In with Google (Cloud Sync)',
        description: user
          ? 'Disconnect Google account from Firestore sync'
          : 'Sync Hermes MEMORY.md and research runs with Firebase Firestore',
        keywords: 'login signin signout google firebase account',
        icon: user ? PALETTE_ICONS.LogOut : PALETTE_ICONS.LogIn,
        onSelect: () => {
          if (user) void signOutUser();
          else void signIn();
        }
      }
    ],
    [
      handleBroadcastGodotPulse,
      liveVoiceOpen,
      navigateToRealm,
      openFocusMode,
      signIn,
      signOutUser,
      toggleDrawer,
      tweaks.audioEnabled,
      updateTweaks,
      user
    ]
  );

  const notebookSourceCount = forgeState?.notebooks[0]?.sources.length ?? 0;
  const skillCount = forgeState?.skills.length ?? 0;

  return (
    <HubLaunchProvider
      value={{
        openRealmLaunch: handleOpenRealmLaunch,
        openChannelLaunch: handleOpenChannelLaunch,
        jumpToNexus: () => navigateToRealm({ realm: 'nexus', subTab: 'vps-godot' })
      }}
    >
      <div
        ref={rootRef}
        className="relative min-h-screen w-full overflow-x-clip bg-[#020508] text-[#e6f4f5] font-sans flex flex-col"
      >
        {/* Subtle Ambient Cursor Glow (desktop only, reduced-motion safe) */}
        <div ref={cursorGlowRef} className="hub-cursor-glow hidden lg:block" aria-hidden="true" />

        {/* 60fps Bioluminescent World Tree Ambient Particle Canvas */}
        <CinematicAtmosphereCanvas activeRealm={activeRealm} paused={Boolean(focusedRealm)} />

        {/* Continuous Luminous World Tree Vertical Conduit Spine */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-y-0 left-1/2 -translate-x-1/2 z-0 w-px bg-gradient-to-b from-amber-400/25 via-cyan-400/30 to-emerald-400/25 overflow-hidden"
        >
          <div className="world-tree-spine-packet" />
          <div className="world-tree-spine-packet world-tree-spine-packet-delayed" />
        </div>

        {/* ================= STRICT 3-ZONE STICKY TOP BAR ================= */}
        <header className="sticky top-0 z-40 h-16 px-4 sm:px-6 lg:px-8 bg-[#010509]/90 backdrop-blur-md border-b border-[#73d7ed]/20 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              navigateToRealm({ realm: 'hub' });
            }}
            className="inline-flex items-center gap-3 font-heraldic text-sm sm:text-base font-bold tracking-[0.12em] text-[#f0d7a2] hover:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <WorldTreeSigil className="w-7 h-7" />
            <span>CAMELOT-VPS</span>
          </button>

          {/* Zone 2: 5 Clean Single-Line Smooth-Scroll Stratum Links */}
          <nav aria-label="World Tree Parallax Strata" className="hidden md:flex items-center gap-6">
            {REALM_NAV.map((item) => {
              const isCurrent = activeRealm === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToRealm({ realm: item.id })}
                  className={`py-1.5 text-sm font-medium border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    isCurrent
                      ? 'border-[#f2bd62] text-[#f3dfb5]'
                      : 'border-transparent text-slate-300 hover:text-cyan-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setCommandPaletteOpen(true);
            }}
            className="px-3.5 py-2 min-h-[38px] bg-[#f2bd62] hover:bg-[#f7cd81] text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Command className="w-3.5 h-3.5 shrink-0" />
            <span>Command · ⌘K</span>
          </button>

          {/* Scroll Descent Progress Hairline */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#f2bd62] via-cyan-400 to-emerald-400 origin-left"
            style={{ transform: `scaleX(${scrollProgress.toFixed(4)})` }}
          />
        </header>

        {/* Compact Mobile Stratum Bar (md:hidden) */}
        <nav
          aria-label="Mobile Stratum Navigation"
          className="md:hidden sticky top-16 z-30 flex items-center gap-1 px-3 py-1.5 bg-[#02090e]/95 backdrop-blur-md border-b border-cyan-500/15 overflow-x-auto no-scrollbar"
        >
          {REALM_NAV.map((item) => {
            const isCurrent = activeRealm === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToRealm({ realm: item.id })}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-amber-400/20 text-amber-200 font-semibold'
                    : 'text-slate-300 hover:text-cyan-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* ================= RIGHT-EDGE INTERACTIVE ALTITUDE PARALLAX RAIL ================= */}
        <aside
          aria-label="World Tree Altitude Depth Rail"
          className="hidden xl:flex fixed right-4 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5 select-none"
        >
          <div className="relative flex flex-col items-end gap-2 pr-3.5">
            {/* Vertical Depth Track */}
            <div
              aria-hidden="true"
              className="absolute right-1 top-1 bottom-1 w-[2px] bg-cyan-950/80 overflow-hidden"
            >
              <div
                className="w-full h-full bg-gradient-to-b from-[#f2bd62] via-cyan-400 to-emerald-400 origin-top"
                style={{ transform: `scaleY(${Math.max(0.05, scrollProgress).toFixed(4)})` }}
              />
            </div>

            {REALM_NAV.map((item) => {
              const isCurrent = activeRealm === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToRealm({ realm: item.id })}
                  className={`group flex items-center gap-2 py-1 pl-2 pr-1 text-[11px] font-mono transition-all cursor-pointer ${
                    isCurrent
                      ? 'text-[#f3dfb5] font-semibold'
                      : 'text-slate-400/80 hover:text-cyan-200'
                  }`}
                >
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap bg-[#020b10]/90 px-2 py-0.5 border border-cyan-500/25">
                    {item.label}
                  </span>
                  <span className="tabular-nums tracking-wider">{item.altitude}</span>
                  <span
                    aria-hidden="true"
                    className={`h-[2px] transition-all ${
                      isCurrent ? `w-5 ${item.accentClass}` : 'w-2.5 bg-slate-600 group-hover:w-4 group-hover:bg-cyan-400'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </aside>

        {/* ================= FULL-PAGE 6-STRATUM VERTICAL PARALLAX DESCENT ================= */}
        <main className="relative z-10 flex-1 flex flex-col">
          {/* STRATUM 1 (+4500m): 3D PARALLAX WORLD TREE SUMMIT HUB */}
          <WorldTreeCinematicHub
            onNavigate={navigateToRealm}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onOpenLiveVoice={() => setLiveVoiceOpen(true)}
            isTourPlaying={isTourPlaying}
            onToggleTour={() => setIsTourPlaying((v) => !v)}
            ramPercent={ramPercent}
            bifrostSealed={bifrostSealed}
            skillCount={skillCount}
            notebookSourceCount={notebookSourceCount}
            vpsStatusSummary={vpsStatusSummary}
            godotClientCount={godotClientCount}
          />

          <CinematicStratumDivider
            fromElevation="+4500m Summit"
            toElevation="+3600m Throne"
            label="Bifrost Bridge · The Council of Mages & L0–L7 Memcastle Console"
            accentHex="#f2bd62"
          />

          {/* STRATUM 2 (+3600m): 3-PANE CINEMATIC 3D THRONE ROOM WORKSPACE */}
          <ThroneRoomWorkspace
            notebookSources={forgeState?.notebooks[0]?.sources ?? []}
            memorySummary={forgeState?.hermes.memoryMd ?? ''}
            ramPercent={ramPercent}
            bifrostSealed={bifrostSealed}
            vpsStatusSummary={vpsStatusSummary}
            isTourPlaying={isTourPlaying}
            externalPrompt={pendingGitPrompt}
            onConsumeExternalPrompt={() => setPendingGitPrompt(null)}
            onToggleTour={() => setIsTourPlaying((v) => !v)}
            onNavigateRealm={navigateToRealm}
            onOpenSecurityDrawer={() => toggleDrawer('bifrost')}
            onOpenDiagnosticsModal={() => setActiveModal('diagnostics')}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onOpenLiveVoice={() => setLiveVoiceOpen(true)}
            onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
          />

          {/* ASYNC FORGE LOADING / ERROR STATE (does not block Summit, Throne or Nexus) */}
          {forgeLoading && !forgeState && (
            <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
              <div className="inline-flex items-center gap-2.5 text-sm font-mono text-cyan-300">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Syncing Notebooks, Hermes VPS & 3D Stage strata...</span>
              </div>
            </section>
          )}

          {forgeError && !forgeState && (
            <section className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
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

          {/* STRATA 3, 4, 5: LIVE PARALLAX STUDIOS WITH 1-CLICK FOCUS MODE */}
          {forgeState && (
            <>
              <CinematicStratumDivider
                fromElevation="+3600m Throne"
                toElevation="+2800m Canopy"
                label="Notebooks · Open-Notebook & Gemini NotebookLM MCP"
                accentHex="#50e6ff"
              />

              {/* STRATUM 2 (+2800m): NOTEBOOKS STUDIO */}
              <CanopyNotebookChapter
                requestedTab={notebooksSubTab}
                onFocusMode={() => openFocusMode('notebooks')}
                notebooks={forgeState.notebooks}
                skills={forgeState.skills}
                onStateUpdated={setForgeState}
                onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
              />

              <CinematicStratumDivider
                fromElevation="+2800m Canopy"
                toElevation="+1200m Trunk"
                label="Hermes VPS · Ubuntu 26.04 Gateway & Bounded Memory"
                accentHex="#34d399"
              />

              {/* STRATUM 3 (+1200m): HERMES VPS & AGENT STUDIO */}
              <OuroborosHermesChapter
                requestedTab={hermesSubTab}
                onFocusMode={() => openFocusMode('hermes')}
                hermes={forgeState.hermes}
                skills={forgeState.skills}
                activeNotebookId={forgeState.notebooks[0]?.id}
                onStateUpdated={setForgeState}
                onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
                onJumpToApex={() => setHermesSubTab('skills')}
              />

              <CinematicStratumDivider
                fromElevation="+1200m Trunk"
                toElevation="+0000m Roots"
                label="3D Stage · Native WebGPU World, WebMCP & HyperFrames"
                accentHex="#c084fc"
              />

              {/* STRATUM 4 (+0000m): 3D WEBGPU STAGE & MEDIA FORGE */}
              <StageAndMediaWorkspace
                requestedTab={stageSubTab}
                onFocusMode={() => openFocusMode('stage')}
                onNavigateRealm={navigateToRealm}
                activeStratum={activeStratum}
                onSelectStratum={(id) => {
                  setActiveStratumId(id);
                  const idx = DUAL_SYNC_STRATA.findIndex((s) => s.id === id);
                  audioEngine.playStratumGlide(Math.max(0, idx));
                }}
                onOpenStratumModal={(modal) => setActiveModal(modal)}
                onJumpToChapter={(id) => jumpToChapter(id)}
                onPulseSsm={handlePulseSsm}
                breatheModeActive={breatheModeActive}
                breatheDurationCss={breatheDurationCss}
                breatheGlowColor={breatheGlowColor}
                ramPercent={ramPercent}
                energyPulseTrigger={energyPulseTrigger}
                tweaks={tweaks}
                scenes={forgeState.hyperframes}
                onStateUpdated={setForgeState}
                onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
              />
            </>
          )}

          <CinematicStratumDivider
            fromElevation="+0000m Roots"
            toElevation="Core Nexus"
            label="The Nexus · VPS Ops, Godot 4 /ws/godot & MultiVoice"
            accentHex="#f2bd62"
          />

          {/* STRATUM 5 (CORE): THE NEXUS & SYSTEMS */}
          <TheNexusSection
            requestedTab={nexusSubTab}
            onFocusMode={() => openFocusMode('nexus')}
            onSendGitContextToThrone={(promptText) => {
              setPendingGitPrompt(promptText);
              navigateToRealm({ realm: 'throne' });
            }}
            onOpenChannel={handleOpenChannelLaunch}
            onJumpToChapter={jumpToChapter}
            onOpenLiveVoice={() => setLiveVoiceOpen(true)}
            onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
          />
        </main>

        {/* ================= QUIET EDITORIAL FOOTER ================= */}
        <footer className="relative z-10 w-full bg-[#010406] border-t border-[#18343c] py-6">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-slate-400">
            <button
              type="button"
              onClick={() => navigateToRealm({ realm: 'hub' })}
              className="text-[#f0d7a2] hover:text-amber-200 inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Return to World Tree Summit</span>
            </button>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setLiveVoiceOpen(true)}
                className="hover:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5 text-cyan-300" />
                <span>Live Voice</span>
              </button>
              <span aria-hidden="true" className="text-cyan-900">·</span>
              <button
                type="button"
                onClick={() => toggleDrawer('studio')}
                className="hover:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
                <span>System Tools</span>
              </button>
              <span aria-hidden="true" className="text-cyan-900">·</span>
              <button
                type="button"
                onClick={() => setActiveModal('diagnostics')}
                className="hover:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span>Diagnostics</span>
              </button>
              <span aria-hidden="true" className="text-cyan-900">·</span>
              {user ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signOutUser()}
                  className="hover:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-amber-300" />
                  <span>{user.displayName?.split(' ')[0] || 'Sign Out'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signIn()}
                  className="hover:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-amber-300" />
                  <span>Sign In</span>
                </button>
              )}
            </div>
          </div>
        </footer>

        {/* ================= 1-CLICK FULL-VIEWPORT FOCUS MODE OVERLAY ================= */}
        {focusedRealm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Focused workspace: ${FOCUS_REALM_META[focusedRealm].title}`}
            className="fixed inset-0 z-[45] bg-[#01070a]/98 backdrop-blur-md overflow-y-auto realm-enter flex flex-col"
          >
            <div className="sticky top-0 z-20 h-14 px-4 sm:px-6 lg:px-8 bg-[#020a10]/95 backdrop-blur-md border-b border-cyan-500/25 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Maximize2 className="w-4 h-4 text-[#f2bd62] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-heraldic font-bold tracking-[0.06em] text-[#f5e3be] truncate">
                    {FOCUS_REALM_META[focusedRealm].title}
                  </div>
                  <div className="hidden sm:block text-[11px] font-mono text-cyan-300/75 truncate">
                    {FOCUS_REALM_META[focusedRealm].subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setCommandPaletteOpen(true);
                  }}
                  className="px-3 py-1.5 min-h-[36px] bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-cyan-100 text-xs font-mono inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Command className="w-3.5 h-3.5 text-[#f2bd62]" />
                  <span>⌘K</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setFocusedRealm(null);
                  }}
                  className="px-3.5 py-1.5 min-h-[36px] bg-[#f2bd62] hover:bg-[#f7cd81] text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit Focus · Esc</span>
                </button>
              </div>
            </div>

            <div className="flex-1">
              {focusedRealm === 'notebooks' && forgeState && (
                <CanopyNotebookChapter
                  compactHeader
                  requestedTab={notebooksSubTab}
                  notebooks={forgeState.notebooks}
                  skills={forgeState.skills}
                  onStateUpdated={setForgeState}
                  onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
                />
              )}

              {focusedRealm === 'hermes' && forgeState && (
                <OuroborosHermesChapter
                  compactHeader
                  requestedTab={hermesSubTab}
                  hermes={forgeState.hermes}
                  skills={forgeState.skills}
                  activeNotebookId={forgeState.notebooks[0]?.id}
                  onStateUpdated={setForgeState}
                  onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
                  onJumpToApex={() => setHermesSubTab('skills')}
                />
              )}

              {focusedRealm === 'stage' && forgeState && (
                <StageAndMediaWorkspace
                  compactHeader
                  requestedTab={stageSubTab}
                  onNavigateRealm={navigateToRealm}
                  activeStratum={activeStratum}
                  onSelectStratum={(id) => {
                    setActiveStratumId(id);
                    const idx = DUAL_SYNC_STRATA.findIndex((s) => s.id === id);
                    audioEngine.playStratumGlide(Math.max(0, idx));
                  }}
                  onOpenStratumModal={(modal) => setActiveModal(modal)}
                  onJumpToChapter={(id) => jumpToChapter(id)}
                  onPulseSsm={handlePulseSsm}
                  breatheModeActive={breatheModeActive}
                  breatheDurationCss={breatheDurationCss}
                  breatheGlowColor={breatheGlowColor}
                  ramPercent={ramPercent}
                  energyPulseTrigger={energyPulseTrigger}
                  tweaks={tweaks}
                  scenes={forgeState.hyperframes}
                  onStateUpdated={setForgeState}
                  onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
                />
              )}

              {focusedRealm === 'nexus' && (
                <TheNexusSection
                  compactHeader
                  requestedTab={nexusSubTab}
                  onSendGitContextToThrone={(promptText) => {
                    setPendingGitPrompt(promptText);
                    navigateToRealm({ realm: 'throne' });
                  }}
                  onOpenChannel={handleOpenChannelLaunch}
                  onJumpToChapter={jumpToChapter}
                  onOpenLiveVoice={() => setLiveVoiceOpen(true)}
                  onTriggerReward={(label, xp) => triggerRewardLoop(label, xp)}
                />
              )}
            </div>
          </div>
        )}

        {/* ================= CINEMATIC TOUR CONTROL OVERLAY (ONLY WHILE ACTIVE) ================= */}
        {isTourPlaying && (
          <div className="fixed bottom-5 left-5 z-40">
            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setIsTourPlaying(false);
              }}
              className="px-4 py-2.5 min-h-[42px] bg-[#04141c]/95 backdrop-blur-md border border-[#f2bd62]/70 text-[#f3dfb5] hover:bg-[#f2bd62] hover:text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-2 shadow-[0_12px_32px_rgba(0,0,0,0.75)] transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause Cinematic Tour</span>
            </button>
          </div>
        )}

        {/* ================= NON-BLOCKING ACTION FEEDBACK TOAST ================= */}
        {lastReward && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 px-4 py-3 bg-[#04141c] border border-amber-400/50 shadow-[0_12px_32px_rgba(0,0,0,0.75)] flex items-center gap-2.5 text-xs font-mono text-amber-50 tabular-nums"
          >
            <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="max-w-[260px] truncate">{lastReward.label}</span>
          </div>
        )}

        {/* ================= UNIVERSAL COMMAND PALETTE (⌘K) ================= */}
        <CommandPaletteModal
          isOpen={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          items={commandItems}
        />

        {/* ================= LIVE VOICE CONSOLE (gemini-4-live) ================= */}
        <LiveVoiceConsole
          isOpen={liveVoiceOpen}
          onClose={() => setLiveVoiceOpen(false)}
          onTriggerReward={triggerRewardLoop}
        />

        {/* ================= SLIDE-OVER SYSTEM TOOLS DRAWERS ================= */}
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
