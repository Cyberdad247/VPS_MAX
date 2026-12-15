import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  Command,
  Gamepad2,
  Mic,
  Pause,
  Play,
  Radio,
  Server,
  Sparkles
} from 'lucide-react';
import { WORLD_TREE_CONTROL_CENTER_IMG } from '../hub/realmHubData';
import { audioEngine } from '../../utils/audioEngine';
import { SpatialTiltCard } from './SpatialTiltCard';

gsap.registerPlugin(ScrollTrigger);

export type CinematicRealmId = 'hub' | 'throne' | 'notebooks' | 'hermes' | 'stage' | 'nexus';

export interface RealmLaunchRequest {
  realm: CinematicRealmId;
  subTab?: string;
}

interface HubHotspot {
  id: string;
  keyHint: string;
  label: string;
  subtitle: string;
  metric: string;
  xPercent: number;
  yPercent: number;
  depthFactor: number;
  accentHex: string;
  target: RealmLaunchRequest;
  icon: React.FC<{ className?: string }>;
}

interface WorldTreeCinematicHubProps {
  onNavigate: (req: RealmLaunchRequest) => void;
  onOpenCommandPalette: () => void;
  onOpenLiveVoice: () => void;
  isTourPlaying?: boolean;
  onToggleTour?: () => void;
  ramPercent: number;
  bifrostSealed: boolean;
  skillCount: number;
  notebookSourceCount: number;
  vpsStatusSummary: {
    reachable: boolean | null;
    authRequired: boolean;
    latencyMs: number;
  };
  godotClientCount: number;
}

export const WorldTreeCinematicHub: React.FC<WorldTreeCinematicHubProps> = ({
  onNavigate,
  onOpenCommandPalette,
  onOpenLiveVoice,
  isTourPlaying = false,
  onToggleTour,
  ramPercent,
  bifrostSealed,
  skillCount,
  notebookSourceCount,
  vpsStatusSummary,
  godotClientCount
}) => {
  const stageRef = useRef<HTMLElement | null>(null);
  const backdropScrollRef = useRef<HTMLDivElement | null>(null);
  const backdropTiltRef = useRef<HTMLDivElement | null>(null);
  const midPlaneRef = useRef<HTMLDivElement | null>(null);
  const hotspotPlaneRef = useRef<HTMLDivElement | null>(null);
  const heroLockupRef = useRef<HTMLDivElement | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Choreographed cinematic entrance + scroll-scrubbed parallax + spring-damped 3D mouse depth
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let ctx: gsap.Context | null = null;
    if (stageRef.current) {
      ctx = gsap.context(() => {
        if (backdropScrollRef.current) {
          gsap.fromTo(
            backdropScrollRef.current,
            { yPercent: -3, scale: 1.06 },
            {
              yPercent: 14,
              scale: 1.0,
              ease: 'none',
              scrollTrigger: {
                trigger: stageRef.current,
                start: 'top top',
                end: 'bottom top',
                scrub: true
              }
            }
          );
        }

        // Fast, zero-latency choreographed arrival choreography
        gsap.from('.cinema-hub-reveal', {
          y: 18,
          opacity: 0,
          duration: 0.65,
          stagger: 0.07,
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        });
      }, stageRef);
    }

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = 0;

    const handleMove = (e: MouseEvent) => {
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
    };

    const handleLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.07;
      currentY += (targetY - currentY) * 0.07;

      // Plane 0: Deep backdrop shifts slowly with subtle 3D perspective tilt
      if (backdropTiltRef.current) {
        const rotY = currentX * 4.4;
        const rotX = -currentY * 3.1;
        const shiftX = -currentX * 20;
        const shiftY = -currentY * 13;
        backdropTiltRef.current.style.transform = `perspective(1400px) translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, -40px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(1.06)`;
      }

      // Plane 1: Volumetric god-rays, aurora veil & orbital CSS rings shift at mid depth
      if (midPlaneRef.current) {
        const midX = currentX * 14;
        const midY = currentY * 10;
        midPlaneRef.current.style.transform = `perspective(1400px) translate3d(${midX.toFixed(1)}px, ${midY.toFixed(1)}px, 16px) rotateX(${(-currentY * 5.2).toFixed(2)}deg) rotateY(${(currentX * 6.4).toFixed(2)}deg)`;
      }

      // Plane 2: Floating foreground spatial hotspots & energy constellation shift oppositely
      if (hotspotPlaneRef.current) {
        const fgX = currentX * 24;
        const fgY = currentY * 15;
        hotspotPlaneRef.current.style.transform = `perspective(1400px) translate3d(${fgX.toFixed(1)}px, ${fgY.toFixed(1)}px, 36px) rotateX(${(-currentY * 2.4).toFixed(2)}deg) rotateY(${(currentX * 3.0).toFixed(2)}deg)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const el = stageRef.current;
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

  const vpsLabel =
    vpsStatusSummary.reachable === null
      ? 'Probing VPS'
      : vpsStatusSummary.reachable && vpsStatusSummary.authRequired
        ? `VPS Online · Auth Ready (${vpsStatusSummary.latencyMs}ms)`
        : vpsStatusSummary.reachable
          ? `VPS Online (${vpsStatusSummary.latencyMs}ms)`
          : 'VPS Standby';

  const hotspots: HubHotspot[] = [
    {
      id: 'throne-council',
      keyHint: '2',
      label: 'Throne Room · Council',
      subtitle: '10-Mage Council, L0–L7 Isometric Stack & Heimdall Bifrost',
      metric: `+3600m · ${skillCount} Skills`,
      xPercent: 50,
      yPercent: 20,
      depthFactor: 1.25,
      accentHex: '#f2bd62',
      target: { realm: 'throne' },
      icon: Sparkles
    },
    {
      id: 'twin-brains',
      keyHint: '2',
      label: 'Notebooks · Twin Brains',
      subtitle: 'Open-Notebook + Gemini NotebookLM MCP Studio',
      metric: `${notebookSourceCount} Sources`,
      xPercent: 22,
      yPercent: 50,
      depthFactor: 1.0,
      accentHex: '#50e6ff',
      target: { realm: 'notebooks', subTab: 'notebooklm' },
      icon: BookOpen
    },
    {
      id: 'hermes-vps',
      keyHint: '3',
      label: 'Hermes VPS & Memory',
      subtitle: 'Ubuntu 26.04 live gateway & bounded MEMORY.md',
      metric: vpsLabel,
      xPercent: 50,
      yPercent: 50,
      depthFactor: 1.35,
      accentHex: '#34d399',
      target: { realm: 'hermes', subTab: 'vps' },
      icon: Server
    },
    {
      id: 'spatial-stage',
      keyHint: '4',
      label: '3D Stage & Media Forge',
      subtitle: 'WebGPU 3D Game, WebMCP, HyperFrames & Genie 4',
      metric: 'WebGPU · 60fps',
      xPercent: 78,
      yPercent: 50,
      depthFactor: 1.0,
      accentHex: '#c084fc',
      target: { realm: 'stage', subTab: 'webgpu' },
      icon: Gamepad2
    },
    {
      id: 'nexus-bridge',
      keyHint: '5',
      label: 'The Nexus · Godot Bridge',
      subtitle: 'VPS operations, /ws/godot sync & MultiVoice',
      metric: `${godotClientCount} Godot · ${ramPercent}% RAM`,
      xPercent: 50,
      yPercent: 80,
      depthFactor: 1.15,
      accentHex: '#38bdf8',
      target: { realm: 'nexus', subTab: 'vps-godot' },
      icon: Radio
    }
  ];

  const activeHotspot = hotspots.find((h) => h.id === hoveredId) || null;

  return (
    <section
      id="stratum-hub"
      data-stratum="hub"
      ref={stageRef}
      aria-label="Interactive 3D Parallax World Tree Hub"
      className="relative w-full min-h-[calc(100vh-4rem)] flex flex-col justify-between overflow-hidden bg-[#010508] border-b border-cyan-500/20 parallax-perspective"
    >
      {/* PLANE 0: Scroll-Scrubbed + 3D Pointer-Tilted + Living Ken Burns Cinematic Backdrop */}
      <div
        ref={backdropScrollRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        <div ref={backdropTiltRef} className="w-full h-full will-change-transform">
          <img
            src={WORLD_TREE_CONTROL_CENTER_IMG}
            alt="Camelot-VPS World Tree command chamber"
            referrerPolicy="no-referrer"
            className="cinema-ken-burns w-full h-full object-cover object-center opacity-86 select-none"
          />
        </div>
      </div>

      {/* PLANE 1: Volumetric God-Rays, Breathing Aurora Veil & 3D Counter-Rotating Orbital Rings */}
      <div
        ref={midPlaneRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden will-change-transform"
      >
        <div className="cinema-aurora-veil absolute inset-0" />
        <div className="cinema-godray absolute -inset-y-24 left-[8%] w-[42%] blur-3xl" />
        <div className="cinema-godray-secondary absolute -inset-y-20 right-[10%] w-[36%] blur-3xl" />
        <div className="parallax-orbit-ring w-[560px] h-[560px] sm:w-[740px] sm:h-[740px] left-1/2 top-[50%] -translate-x-1/2 -translate-y-1/2" />
        <div className="parallax-orbit-ring parallax-orbit-ring-gold w-[400px] h-[400px] sm:w-[540px] sm:h-[540px] left-1/2 top-[50%] -translate-x-1/2 -translate-y-1/2" />
      </div>

      {/* Measured Atmospheric Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(2,8,14,0.06)_0%,rgba(1,5,8,0.54)_62%,rgba(1,5,8,0.92)_100%),linear-gradient(180deg,rgba(1,5,8,0.56)_0%,rgba(1,5,8,0.08)_28%,rgba(1,5,8,0.22)_66%,rgba(1,5,8,0.97)_100%)]"
      />

      {/* Sweeping Luminous Top Horizon Filament */}
      <div className="cinema-scan-edge z-20" aria-hidden="true" />

      {/* Top Subtle Operational Horizon Line (Unboxed Metadata Only) */}
      <div className="cinema-hub-reveal relative z-20 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-slate-200 tabular-nums">
          <span className="text-[#f2bd62] font-medium">Summit Elevation +4500m</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className={vpsStatusSummary.reachable ? 'text-emerald-300' : 'text-amber-200'}>
            {vpsLabel}
          </span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className={ramPercent >= 90 ? 'text-rose-300 font-semibold' : 'text-cyan-200'}>
            RAM {ramPercent}%
          </span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span className={bifrostSealed ? 'text-rose-300' : 'text-emerald-300'}>
            {bifrostSealed ? 'Bifrost Sealed' : 'Bifrost Open'}
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-300">
          <span>Scroll to descend or press</span>
          <kbd className="px-1.5 py-0.5 border border-cyan-400/40 bg-[#020c12]/90 text-cyan-200 text-[11px]">
            1–6
          </kbd>
          <span>/</span>
          <kbd className="px-1.5 py-0.5 border border-cyan-400/40 bg-[#020c12]/90 text-cyan-200 text-[11px]">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* PLANE 2: Animated SVG World Tree Energy Constellation + Floating 3D Spatial Hotspots */}
      <div
        ref={hotspotPlaneRef}
        className="relative z-20 flex-1 w-full max-w-[1380px] mx-auto min-h-[380px] sm:min-h-[460px] will-change-transform"
      >
        {/* Animated Luminous World Tree Branch Energy Filaments (Desktop) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 500"
          preserveAspectRatio="none"
          className="hidden md:block pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        >
          <defs>
            <linearGradient id="wt-energy-gold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#50e6ff" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#f2bd62" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.85" />
            </linearGradient>
            <filter id="wt-energy-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Central Holographic Rotating Reticle behind Hermes Core */}
          <g transform="translate(500, 250)">
            <g className="cinema-reticle-spin" style={{ transformOrigin: '0px 0px' }}>
              <circle
                r="82"
                fill="none"
                stroke="rgba(242, 189, 98, 0.28)"
                strokeWidth="1"
                strokeDasharray="10 14"
              />
              <circle
                r="116"
                fill="none"
                stroke="rgba(80, 230, 255, 0.22)"
                strokeWidth="1"
                strokeDasharray="4 18"
              />
            </g>
          </g>

          {/* Animated Energy Conduits connecting the World Tree Core to all 4 outer Landmarks */}
          {[
            { id: 'throne-council', d: 'M 500 250 C 500 185, 500 155, 500 100', color: '#f2bd62' },
            { id: 'twin-brains', d: 'M 500 250 C 400 250, 320 220, 220 250', color: '#50e6ff' },
            { id: 'spatial-stage', d: 'M 500 250 C 600 250, 680 220, 780 250', color: '#c084fc' },
            { id: 'nexus-bridge', d: 'M 500 250 C 500 315, 500 345, 500 400', color: '#38bdf8' }
          ].map((arc) => {
            const isHighlighted = hoveredId === arc.id || hoveredId === 'hermes-vps';
            return (
              <g key={arc.id}>
                <path
                  d={arc.d}
                  fill="none"
                  stroke={arc.color}
                  strokeOpacity={isHighlighted ? 0.45 : 0.16}
                  strokeWidth={isHighlighted ? 2.2 : 1.2}
                />
                <path
                  d={arc.d}
                  fill="none"
                  stroke={isHighlighted ? arc.color : 'url(#wt-energy-gold)'}
                  strokeOpacity={isHighlighted ? 0.95 : 0.62}
                  strokeWidth={isHighlighted ? 2.6 : 1.7}
                  filter="url(#wt-energy-glow)"
                  className="cinema-filament-flow"
                />
              </g>
            );
          })}
        </svg>

        {hotspots.map((spot, idx) => {
          const Icon = spot.icon;
          const isHovered = hoveredId === spot.id;
          return (
            <div
              key={spot.id}
              style={{ left: `${spot.xPercent}%`, top: `${spot.yPercent}%` }}
              className="cinema-hub-reveal hidden md:block absolute -translate-x-1/2 -translate-y-1/2"
            >
              <div
                className="cinema-hotspot-float"
                style={{ animationDelay: `${(idx * 0.75).toFixed(2)}s` }}
              >
                <button
                  type="button"
                  onMouseEnter={() => setHoveredId(spot.id)}
                  onMouseLeave={() => setHoveredId((curr) => (curr === spot.id ? null : curr))}
                  onFocus={() => setHoveredId(spot.id)}
                  onBlur={() => setHoveredId((curr) => (curr === spot.id ? null : curr))}
                  onClick={() => {
                    audioEngine.playClick();
                    onNavigate(spot.target);
                  }}
                  aria-label={`${spot.label} — ${spot.subtitle}`}
                  className="group relative flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] bg-[#020b10]/86 backdrop-blur-md border transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-300 overflow-hidden"
                  style={{
                    borderColor: isHovered ? spot.accentHex : 'rgba(115, 215, 237, 0.38)',
                    boxShadow: isHovered
                      ? `0 0 34px ${spot.accentHex}58, 0 14px 32px rgba(0,0,0,0.75)`
                      : '0 8px 26px rgba(0,0,0,0.58)',
                    transform: isHovered
                      ? 'translate3d(0, -4px, 24px) scale(1.06)'
                      : 'translate3d(0, 0, 0) scale(1)'
                  }}
                >
                  <span
                    className="w-7 h-7 flex items-center justify-center border shrink-0 transition-colors"
                    style={{
                      borderColor: `${spot.accentHex}88`,
                      color: spot.accentHex,
                      backgroundColor: 'rgba(1, 7, 10, 0.92)'
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-left min-w-0">
                    <span className="block text-xs font-semibold text-[#f3e6c8] group-hover:text-white whitespace-nowrap">
                      {spot.label}
                    </span>
                    <span className="block text-[11px] font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {spot.metric}
                    </span>
                  </span>
                  <ArrowRight
                    className="w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                    style={{ color: spot.accentHex }}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* PLANE 3: Foreground Command Lockup + 3D Specular Tilt Realm Strip */}
      <div
        ref={heroLockupRef}
        className="relative z-20 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 pb-8 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-end"
      >
        <div className="cinema-hub-reveal lg:col-span-6 space-y-4">
          <h1 className="font-heraldic text-3xl sm:text-5xl font-medium text-[#f3dfb5] tracking-tight leading-[1.06] text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]">
            Camelot-VPS
            <span className="block text-[0.52em] font-sans font-normal text-slate-200 mt-1.5 tracking-normal">
              {activeHotspot
                ? activeHotspot.subtitle
                : 'An animated 3D World Tree interface uniting Notebooks, HermesAgent VPS, WebGPU 3D, and Godot.'}
            </span>
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onNavigate({ realm: 'throne' });
              }}
              className="px-5 py-2.5 min-h-[44px] bg-[#f2bd62] hover:bg-[#f7cd81] text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <span>Enter Throne Room</span>
              <ArrowDown className="w-3.5 h-3.5" />
            </button>

            {onToggleTour && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  onToggleTour();
                }}
                className={`px-4 py-2.5 min-h-[44px] border text-xs font-mono font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isTourPlaying
                    ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                    : 'border-cyan-400/55 bg-[#031218]/90 hover:bg-cyan-400/15 text-cyan-200'
                }`}
              >
                {isTourPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isTourPlaying ? 'Pause Tour' : 'Cinematic Tour'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onOpenLiveVoice();
              }}
              className="px-4 py-2.5 min-h-[44px] border border-emerald-400/45 bg-[#031218]/90 hover:bg-emerald-400/15 text-emerald-200 text-xs font-mono inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Live Voice</span>
            </button>

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onOpenCommandPalette();
              }}
              className="px-4 py-2.5 min-h-[44px] border border-slate-500/40 bg-[#020a0f]/90 hover:border-cyan-300 text-slate-200 text-xs font-mono inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Command className="w-3.5 h-3.5 text-cyan-300" />
              <span>Command</span>
            </button>
          </div>
        </div>

        {/* 4 Interactive 3D Specular Tilt Realm Cards */}
        <div className="cinema-hub-reveal lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            {
              realm: 'throne' as const,
              subTab: undefined,
              altitude: '+3600m',
              title: 'Throne Room',
              meta: 'Council · L0–L7 · Bifrost',
              accent: 'text-[#f2bd62]'
            },
            {
              realm: 'notebooks' as const,
              subTab: 'notebooklm',
              altitude: '+2800m',
              title: 'Notebooks',
              meta: 'Open-Notebook · MCP',
              accent: 'text-cyan-300'
            },
            {
              realm: 'hermes' as const,
              subTab: 'vps',
              altitude: '+1200m',
              title: 'Hermes VPS',
              meta: 'Ubuntu · Memory · Skills',
              accent: 'text-emerald-300'
            },
            {
              realm: 'stage' as const,
              subTab: 'webgpu',
              altitude: '+0000m',
              title: '3D Stage',
              meta: 'WebGPU · HyperFrames',
              accent: 'text-purple-300'
            }
          ].map((card) => (
            <SpatialTiltCard
              key={card.realm}
              maxTiltDeg={8}
              liftPx={5}
              ariaLabel={`Descend to ${card.title} (${card.altitude})`}
              onClick={() => {
                audioEngine.playClick();
                onNavigate({ realm: card.realm, subTab: card.subTab });
              }}
              className="p-3.5 text-left bg-[#030e14]/90 backdrop-blur-md border border-cyan-500/25 hover:border-amber-400/65 hover:shadow-[0_12px_28px_rgba(0,0,0,0.65)] group"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <span className={card.accent}>{card.altitude}</span>
                <ArrowRight className="w-3 h-3 text-slate-500 group-hover:text-amber-300 transition-colors" />
              </div>
              <div className="mt-1.5 text-sm font-medium text-[#f3dfb5] group-hover:text-white truncate">
                {card.title}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">{card.meta}</div>
            </SpatialTiltCard>
          ))}
        </div>
      </div>
    </section>
  );
};
