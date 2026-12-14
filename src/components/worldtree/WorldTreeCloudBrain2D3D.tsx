import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Cpu,
  Database,
  Eye,
  HardDrive,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Orbit,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap
} from 'lucide-react';
import type { CamelotService } from '../../types';
import type { CloudBrainTopology } from '../../types/cloudBrain';
import type { LiveProcessRow } from '../../runtime/CamelotRuntimeContext';

export type ArchetypeId = 'brains' | 'memcastle' | 'roots' | 'ouroboros';

interface WorldTreeCloudBrain2D3DProps {
  services: CamelotService[];
  liveProcesses?: LiveProcessRow[];
  topology?: CloudBrainTopology | null;
  ramUsedMB: number;
  ramCapMB: number;
  cpuUsagePercent: number;
  selectedServiceId?: string;
  onSelectService: (service: CamelotService) => void;
  onSelectArchetype: (archetype: ArchetypeId) => void;
  activeArchetype?: string | null;
  isMobile?: boolean;
}

export const WorldTreeCloudBrain2D3D: React.FC<WorldTreeCloudBrain2D3DProps> = ({
  services,
  liveProcesses = [],
  topology,
  ramUsedMB,
  ramCapMB,
  cpuUsagePercent,
  selectedServiceId,
  onSelectService,
  onSelectArchetype,
  activeArchetype,
  isMobile = false
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);

  // Morph: 0 = 2.0D Flat CAD, 50 = 2.5D Isometric, 100 = 3.0D Spatial
  const [morphPct, setMorphPct] = useState<number>(isMobile ? 55 : 78);
  const [autoMorph, setAutoMorph] = useState<boolean>(false);
  const [explodeStrata, setExplodeStrata] = useState<boolean>(false);
  const [orbitX, setOrbitX] = useState<number>(0);
  const [orbitY, setOrbitY] = useState<number>(-8);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Smooth auto-morph oscillation between 2D (0) and 3D (100)
  useEffect(() => {
    if (!autoMorph) return;
    let frameId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const wave = 0.5 - 0.5 * Math.cos(elapsed * 0.75);
      setMorphPct(Math.round(wave * 100));
      setOrbitY(parseFloat((Math.sin(elapsed * 0.45) * 16).toFixed(1)));
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [autoMorph]);

  // Push CSS custom properties directly to the viewport container (zero inline JSX style attributes)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    el.style.setProperty('--morph', (morphPct / 100).toFixed(3));
    el.style.setProperty('--orbit-x', `${orbitX.toFixed(1)}deg`);
    el.style.setProperty('--orbit-y', `${orbitY.toFixed(1)}deg`);
    el.style.setProperty('--explode', explodeStrata ? '1.65' : '1');
    el.style.setProperty('--zoom', isMobile ? '0.94' : '1');
  }, [morphPct, orbitX, orbitY, explodeStrata, isMobile]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: orbitX, oy: orbitY };
    setIsDragging(true);
    if (autoMorph) setAutoMorph(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOrbitY(Math.max(-32, Math.min(32, dragStartRef.current.oy + dx * 0.16)));
    setOrbitX(Math.max(-18, Math.min(22, dragStartRef.current.ox - dy * 0.14)));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const resetView = () => {
    setAutoMorph(false);
    setExplodeStrata(false);
    setMorphPct(78);
    setOrbitX(0);
    setOrbitY(-8);
  };

  const localShare = topology?.localSharePercent ?? 60;
  const cloudShare = topology?.cloudSharePercent ?? 40;
  const localLatency = topology?.localLatencyUs ?? 56;
  const throughputMBs = topology?.bifrostThroughputMBs ?? 2.36;
  const toonRatio = topology?.toonCompressionRatio ?? 5.16;
  const ternaryState = topology?.ternaryState ?? 1;
  const redisMB = topology?.redisMemcastleUsedMB ?? 812;
  const vfs = topology?.vfsTiers ?? { l0IndexCards: 412, l1SemanticAsts: 1284, l2BlockPayloads: 10428, driftPercent: 0 };

  const ramPct = Math.round((ramUsedMB / Math.max(ramCapMB, 1)) * 100);
  const isCritical = ramPct >= 90 || cpuUsagePercent >= 90;
  const isElevated = !isCritical && ramPct >= 80;

  const dimensionalLabel =
    morphPct <= 15 ? '2.0D CAD' : morphPct <= 62 ? '2.5D ISO' : '3.0D SPATIAL';

  // Pair canopy nodes from live processes & services
  const canopyNodes = services.slice(0, 6).map((srv, idx) => {
    const procMatch = liveProcesses.find((p) => p.name.includes(srv.id) || srv.unitName.includes(p.name));
    return {
      service: srv,
      ramMB: procMatch ? procMatch.ramMB : srv.currentRamMB,
      cpu: procMatch ? procMatch.cpu : 2.1 + idx * 0.6,
      side: idx % 2 === 0 ? 'left' : 'right'
    };
  });

  return (
    <div className="flex flex-col w-full h-full bg-[#03050a] relative overflow-hidden select-none font-mono">
      {/* Top Dimensional Control Ribbon */}
      <div className="relative z-20 px-3 py-2 bg-[#050914]/95 border-b border-cyan-950/80 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
          <span className="font-bold text-white tracking-wider">CLOUD BRAIN WORLD TREE</span>
          <span className="text-slate-600">·</span>
          <span className={`font-bold ${isCritical ? 'text-rose-400 animate-pulse' : isElevated ? 'text-amber-400' : 'text-cyan-300'}`}>
            {dimensionalLabel} ({(2 + morphPct / 100).toFixed(2)}D)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Dimensional Presets */}
          <div className="flex items-center border border-[#2a2a35] bg-[#020409] p-0.5">
            {[
              { label: '2.0D', val: 0 },
              { label: '2.5D', val: 50 },
              { label: '3.0D', val: 100 }
            ].map((preset) => {
              const active = Math.abs(morphPct - preset.val) <= 10 && !autoMorph;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAutoMorph(false);
                    setMorphPct(preset.val);
                  }}
                  className={`px-2 py-1 text-[10px] font-bold transition-colors min-h-[28px] ${
                    active ? 'bg-cyan-500 text-black' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAutoMorph((v) => !v)}
            className={`px-2 py-1 min-h-[30px] border text-[10px] font-bold flex items-center gap-1 transition-all ${
              autoMorph
                ? 'bg-[#d4af37] text-black border-[#d4af37]'
                : 'bg-[#080e1c] text-[#d4af37] border-[#d4af37]/40 hover:border-[#d4af37]'
            }`}
            title="Continuously animate between 2D Flat Schematic and 3D Spatial World Tree"
          >
            <Orbit className={`w-3 h-3 ${autoMorph ? 'animate-spin' : ''}`} />
            <span>{autoMorph ? 'MORPHING' : 'AUTO-MORPH'}</span>
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={() => setExplodeStrata((v) => !v)}
              className={`px-2 py-1 min-h-[30px] border text-[10px] font-bold flex items-center gap-1 transition-all ${
                explodeStrata
                  ? 'bg-purple-600 text-white border-purple-400'
                  : 'bg-[#080e1c] text-purple-300 border-purple-500/40 hover:border-purple-400'
              }`}
              title="Expand Z-axis depth separation between Cloud Brain strata"
            >
              {explodeStrata ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              <span>{explodeStrata ? 'COLLAPSE Z' : 'SPREAD Z'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={resetView}
            className="p-1.5 min-h-[30px] border border-[#2a2a35] bg-[#080e1c] text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 transition-colors"
            title="Reset spatial camera orbit"
            aria-label="Reset spatial camera orbit"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive CSS 3D Perspective Chamber */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`wt-viewport flex-1 relative overflow-hidden flex items-center justify-center p-3 sm:p-4 cursor-grab active:cursor-grabbing ${
          isMobile ? 'min-h-[380px]' : 'min-h-[470px]'
        }`}
      >
        {/* Atmospheric Radial Aura */}
        <div
          className={`pointer-events-none absolute inset-0 opacity-60 ${
            isCritical
              ? 'bg-[radial-gradient(circle_at_50%_46%,rgba(244,63,94,0.18),transparent_65%)]'
              : isElevated
              ? 'bg-[radial-gradient(circle_at_50%_46%,rgba(245,158,11,0.16),transparent_65%)]'
              : 'bg-[radial-gradient(circle_at_50%_46%,rgba(0,229,255,0.14),rgba(46,8,84,0.12)_48%,transparent_72%)]'
          }`}
        />

        {/* Rotating 3D CSS World Tree Stage */}
        <div
          className={`wt-stage relative w-full max-w-[660px] h-full flex flex-col items-center justify-between py-2 ${
            isDragging ? 'wt-stage-dragging' : ''
          }`}
        >
          {/* Receding 2D->3D VFS Floor Grid Plane (L1 Substrate) */}
          <div
            onClick={() => onSelectArchetype('roots')}
            className="wt-floor-grid absolute inset-x-4 bottom-2 h-44 border border-emerald-500/35 bg-[#020d0a]/75 cursor-pointer group"
            title="Click to inspect Open Viking VFS Roots (viking://L0-L2)"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(16,185,129,0.22),transparent_70%)]" />
          </div>

          {/* Central Illuminated Axis Mundi Trunk Spine */}
          <div className="pointer-events-none absolute inset-y-8 left-1/2 -translate-x-1/2 w-2 rounded-full wt-trunk-beam opacity-85 shadow-[0_0_24px_rgba(212,175,55,0.55)]" />

          {/* STRATUM 5 (APEX): Redis MemCastle & L7 Anya Ω Excalibur Crown */}
          <div className="wt-stratum wt-levitate z-30 flex flex-col items-center [--z-depth:118px]">
            <div className="relative flex items-center justify-center">
              <div className="wt-torus-crown pointer-events-none absolute -inset-4 border border-dashed border-cyan-400/45 rounded-full" />
              <button
                type="button"
                onClick={() => onSelectArchetype('memcastle')}
                className={`relative px-3.5 py-2 border bg-[#061124]/95 transition-all text-left flex items-center gap-2.5 shadow-[0_0_24px_rgba(0,229,255,0.25)] hover:border-cyan-300 ${
                  activeArchetype === 'memcastle'
                    ? 'border-cyan-300 ring-1 ring-cyan-400'
                    : 'border-cyan-500/50'
                }`}
              >
                <div className="w-7 h-7 bg-cyan-950 border border-cyan-400/60 flex items-center justify-center text-cyan-300 shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-bold text-white">
                    <span>MEMCASTLE VAULT</span>
                    <span className="text-cyan-300">:6379</span>
                  </div>
                  <div className="text-[9px] text-slate-400">
                    <span className="text-emerald-400">{redisMB} MB</span> · Z3 44/44 SAT · Anya Ω Gate
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* STRATUM 4: Twin Brains Split-Brain Hemispheres & Bifrost mTLS Bridge */}
          <div className="wt-stratum z-20 w-full px-1 sm:px-3 [--z-depth:86px]">
            <div className="grid grid-cols-11 items-center gap-1 sm:gap-2">
              {/* Left Hemisphere: LOCAL_OPEN_CORE */}
              <button
                type="button"
                onClick={() => onSelectArchetype('brains')}
                className={`col-span-4 p-2 sm:p-2.5 border text-left bg-[#0c0a04]/92 transition-all shadow-[0_0_20px_rgba(212,175,55,0.18)] hover:border-[#d4af37] ${
                  activeArchetype === 'brains' ? 'border-[#d4af37]' : 'border-[#d4af37]/50'
                }`}
              >
                <div className="flex items-center justify-between text-[9px] text-[#d4af37] font-bold">
                  <span className="flex items-center gap-1">
                    <Cpu className="w-3 h-3" /> LOCAL CORE
                  </span>
                  <span>{localShare}%</span>
                </div>
                <div className="text-[10px] sm:text-xs font-bold text-white truncate mt-0.5">
                  Open-Notebook
                </div>
                <div className="text-[8px] sm:text-[9px] text-slate-400 mt-0.5 truncate">
                  DuckDB-WASM · {localLatency}μs
                </div>
              </button>

              {/* Center Bridge: Bifrost Kyber-768 Optical Packets */}
              <div
                onClick={() => onSelectArchetype('brains')}
                className="col-span-3 relative h-12 flex flex-col items-center justify-center cursor-pointer group"
                title="Bifrost mTLS + Kyber-768 Split-Brain Bridge — Click to rebalance"
              >
                <span className="text-[8px] font-bold text-[#d4af37] tracking-wider uppercase mb-1">
                  BIFROST KYBER
                </span>
                <div className="relative w-full h-3 bg-[#080d18] border border-cyan-900/60 overflow-hidden flex items-center">
                  <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-[#d4af37] via-cyan-400 to-purple-400 opacity-70" />
                  <span className="wt-packet-right absolute w-2 h-2 rounded-full bg-[#d4af37] shadow-[0_0_8px_#d4af37]" />
                  <span className="wt-packet-right-delay absolute w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_#00e5ff]" />
                  <span className="wt-packet-left absolute w-2 h-2 rounded-full bg-purple-400 shadow-[0_0_8px_#c084fc]" />
                </div>
                <span className="text-[8px] text-cyan-300 mt-1">
                  {throughputMBs} MB/s · {toonRatio}x TOON
                </span>
              </div>

              {/* Right Hemisphere: CLOUD_LM_WRAPPER */}
              <button
                type="button"
                onClick={() => onSelectArchetype('brains')}
                className={`col-span-4 p-2 sm:p-2.5 border text-left bg-[#080614]/92 transition-all shadow-[0_0_20px_rgba(168,85,247,0.2)] hover:border-purple-400 ${
                  activeArchetype === 'brains' ? 'border-purple-400' : 'border-purple-500/50'
                }`}
              >
                <div className="flex items-center justify-between text-[9px] text-purple-300 font-bold">
                  <span className="flex items-center gap-1">
                    <Cloud className="w-3 h-3" /> CLOUD BRAIN
                  </span>
                  <span>{cloudShare}%</span>
                </div>
                <div className="text-[10px] sm:text-xs font-bold text-white truncate mt-0.5">
                  NotebookLM MCP
                </div>
                <div className="text-[8px] sm:text-[9px] text-slate-400 mt-0.5 truncate">
                  1,048,576 Ctx · TOON
                </div>
              </button>
            </div>
          </div>

          {/* STRATUM 3: Axis Trunk — Ouroboros 1.58-Bit Ternary Torus & Canopy Service Nodes */}
          <div className="wt-stratum z-20 w-full flex items-center justify-between gap-2 px-1 sm:px-3 [--z-depth:54px]">
            {/* Left Canopy Bough Services */}
            <div className="flex-1 space-y-1.5">
              {canopyNodes
                .filter((n) => n.side === 'left')
                .map(({ service, ramMB }) => {
                  const isSelected = selectedServiceId === service.id;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => onSelectService(service)}
                      className={`w-full px-2 py-1.5 border text-left transition-all flex items-center justify-between gap-1.5 ${
                        isSelected
                          ? 'bg-cyan-950/90 border-cyan-300 text-white shadow-[0_0_12px_rgba(0,229,255,0.35)]'
                          : 'bg-[#070b16]/90 border-[#2a2a35] text-slate-300 hover:border-cyan-500/60'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate text-[9px] sm:text-[10px] font-bold">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            service.status === 'active' || service.status === 'converged'
                              ? 'bg-emerald-400'
                              : 'bg-amber-400 animate-ping'
                          }`}
                        />
                        <span className="truncate">{service.name}</span>
                      </span>
                      <span className="text-[9px] text-cyan-300 shrink-0">{Math.round(ramMB)}M</span>
                    </button>
                  );
                })}
            </div>

            {/* Centerpiece: Ouroboros 3D CSS Ternary Torus Core */}
            <button
              type="button"
              onClick={() => onSelectArchetype('ouroboros')}
              className="relative w-28 h-28 sm:w-32 sm:h-32 shrink-0 flex items-center justify-center group cursor-pointer focus:outline-none"
              title="Inspect Ouroboros 1.58-bit Ternary SSM & 24D Leech Lattice"
            >
              {/* Nested CSS 3D Torus Rings */}
              <div className="wt-torus-ring-outer pointer-events-none absolute inset-0 rounded-full border-2 border-[#d4af37]/75 shadow-[0_0_18px_rgba(212,175,55,0.45)]" />
              <div className="wt-torus-ring-inner pointer-events-none absolute inset-3 rounded-full border border-dashed border-cyan-400/80 shadow-[0_0_14px_rgba(0,229,255,0.4)]" />

              {/* Core Sphere */}
              <div
                className={`relative w-16 h-16 sm:w-18 sm:h-18 rounded-full border-2 flex flex-col items-center justify-center transition-all group-hover:scale-105 ${
                  isCritical
                    ? 'bg-rose-950/90 border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.8)]'
                    : isElevated
                    ? 'bg-amber-950/90 border-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.6)]'
                    : 'bg-[#090d1b]/95 border-[#d4af37] shadow-[0_0_24px_rgba(212,175,55,0.5)]'
                }`}
              >
                <span className="text-[8px] font-bold text-[#d4af37] tracking-widest">SSM 1.58b</span>
                <span className="text-sm sm:text-base font-black text-white">
                  {ternaryState > 0 ? '+1' : ternaryState}
                </span>
                <span className="text-[7px] text-cyan-300">Λ24 · {ramPct}% RAM</span>
              </div>
            </button>

            {/* Right Canopy Bough Services */}
            <div className="flex-1 space-y-1.5">
              {canopyNodes
                .filter((n) => n.side === 'right')
                .map(({ service, ramMB }) => {
                  const isSelected = selectedServiceId === service.id;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => onSelectService(service)}
                      className={`w-full px-2 py-1.5 border text-left transition-all flex items-center justify-between gap-1.5 ${
                        isSelected
                          ? 'bg-cyan-950/90 border-cyan-300 text-white shadow-[0_0_12px_rgba(0,229,255,0.35)]'
                          : 'bg-[#070b16]/90 border-[#2a2a35] text-slate-300 hover:border-cyan-500/60'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate text-[9px] sm:text-[10px] font-bold">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            service.status === 'active' || service.status === 'converged'
                              ? 'bg-emerald-400'
                              : 'bg-amber-400 animate-ping'
                          }`}
                        />
                        <span className="truncate">{service.name}</span>
                      </span>
                      <span className="text-[9px] text-cyan-300 shrink-0">{Math.round(ramMB)}M</span>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* STRATUM 1 & 2: Isomorphic VFS Roots & Gliding Viking Drakkar */}
          <div className="wt-stratum z-20 w-full px-2 sm:px-4 [--z-depth:22px]">
            <button
              type="button"
              onClick={() => onSelectArchetype('roots')}
              className={`w-full p-2 sm:p-2.5 border bg-[#041410]/92 flex items-center justify-between gap-3 transition-all hover:border-emerald-400 ${
                activeArchetype === 'roots' ? 'border-emerald-300' : 'border-emerald-500/45'
              }`}
            >
              <div className="flex items-center gap-2 text-left min-w-0">
                <div className="w-7 h-7 bg-emerald-950 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0">
                  <HardDrive className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] font-bold text-white">
                    <span>ISOMORPHIC VFS ROOTS</span>
                    <span className="text-emerald-400">viking://L0-L2</span>
                  </div>
                  <div className="text-[9px] text-slate-400 truncate">
                    L0: {vfs.l0IndexCards} · L1: {vfs.l1SemanticAsts} · L2: {vfs.l2BlockPayloads.toLocaleString()} · Drift {vfs.driftPercent.toFixed(3)}%
                  </div>
                </div>
              </div>

              {/* Mini Gliding Drakkar Carrier SVG */}
              <div className="wt-drakkar-glide flex items-center gap-1.5 shrink-0 text-emerald-300">
                <svg className="w-8 h-6 drop-shadow-[0_0_6px_rgba(16,185,129,0.85)]" viewBox="0 0 64 48" fill="none">
                  <path d="M8,32 Q32,42 56,32 L52,38 Q32,46 12,38 Z" fill="#064e3b" stroke="#34d399" strokeWidth="2" />
                  <path d="M32,10 L32,32" stroke="#34d399" strokeWidth="2" />
                  <path d="M20,14 Q32,20 44,14 L46,28 Q32,32 18,28 Z" fill="#0f766e" stroke="#22d3ee" strokeWidth="1.5" />
                </svg>
                <span className="hidden sm:inline text-[9px] font-bold text-emerald-300">12μs DMA</span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Continuous 2D -> 3D Morph Scrubber Strip */}
      <div className="relative z-20 px-3 py-2 bg-[#040813]/95 border-t border-cyan-950/80 flex items-center justify-between gap-3 text-[10px]">
        <div className="flex items-center gap-2 shrink-0 text-slate-400">
          <Eye className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden sm:inline">DRAG TO ORBIT · 2D/3D MORPH:</span>
          <span className="sm:hidden">MORPH:</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={morphPct}
          onChange={(e) => {
            setAutoMorph(false);
            setMorphPct(Number(e.target.value));
          }}
          aria-label="2D to 3D Dimensional Morph Slider"
          className="flex-1 h-1.5 bg-slate-800 appearance-none cursor-pointer accent-cyan-400"
        />
        <div className="flex items-center gap-2 text-[9px] font-bold shrink-0">
          <span className="text-slate-400">8GB RAM:</span>
          <span className={isCritical ? 'text-rose-400 animate-pulse' : isElevated ? 'text-amber-400' : 'text-emerald-400'}>
            {ramPct}%
          </span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-slate-400 hidden sm:inline">CPU:</span>
          <span className={`hidden sm:inline ${cpuUsagePercent >= 90 ? 'text-rose-400 animate-pulse' : 'text-cyan-300'}`}>
            {cpuUsagePercent.toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  );
};
