import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  Copy,
  Cpu,
  FileCode,
  Flame,
  HardDrive,
  Layers,
  Lock,
  Menu,
  Minus,
  Play,
  Plus,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  TreeDeciduous,
  X,
  Zap
} from 'lucide-react';
import { useCamelotRuntime } from '../runtime/CamelotRuntimeContext';
import type { SystemVitals } from '../types';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  vitals: SystemVitals;
  onGoLive: () => void;
  onDispatch: () => void;
  onRunMission: () => void;
  copied: boolean;
  onCopyScript: () => void;
  isTabMinimized?: boolean;
  onToggleTabMinimize?: () => void;
  onOpenDiagnostics?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  vitals,
  onGoLive,
  onDispatch,
  onRunMission,
  copied,
  onCopyScript,
  isTabMinimized = false,
  onToggleTabMinimize,
  onOpenDiagnostics
}) => {
  const runtime = useCamelotRuntime();
  const [compactHeader, setCompactHeader] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const liveRamMB = runtime.cloudBrain?.host.ramUsedMB ?? vitals.usedRamMB;
  const liveRamCap = runtime.cloudBrain?.host.ramCapMB ?? 8192;
  const liveCpuPct = runtime.cloudBrain?.host.cpuUsagePercent ?? 24.8;
  const ramPercent = Math.min(100, Math.round((liveRamMB / Math.max(liveRamCap, 1)) * 100));
  const isCritical = ramPercent >= 90 || liveCpuPct >= 90;

  const tabCategories = [
    {
      category: 'Primary HUDs & World Tree',
      items: [
        { id: 'cockpit', label: '3-Pane Bento Cockpit (2D-3D Tree)', icon: Sparkles, desc: 'Cloud Brain HUD & Persona Battle Stations' },
        { id: 'deck', label: 'World Tree Deck', icon: TreeDeciduous, desc: 'Deep Strata Spatial Continuity' },
        { id: 'hermes', label: 'Hermes Agent Dashboard', icon: Bot, desc: 'Autonomous Sub-agent Swarm' },
        { id: 'operator', label: 'HTMX Operator Console', icon: ShieldCheck, desc: 'Low-latency baremetal console' }
      ]
    },
    {
      category: 'VPS Infrastructure & Daemons',
      items: [
        { id: 'vps_init', label: 'VPS Hub Initiation', icon: Server, desc: 'InterServer KVM Baremetal' },
        { id: 'bento', label: 'Bento Grid Hub', icon: Layers, desc: 'Service telemetry overview' },
        { id: 'terminal', label: 'Baremetal Terminal', icon: Terminal, desc: 'Direct systemd & shell bridge' },
        { id: 'vkg', label: 'VKG-HUD Services', icon: HardDrive, desc: 'Knowledge graph & memory slabs' }
      ]
    },
    {
      category: 'Kinetic Arena & Code Forge',
      items: [
        { id: 'mission', label: 'Mission Arena', icon: Flame, desc: 'Kinetic agent mission runner' },
        { id: 'docs', label: 'Docs Forge (νKG)', icon: BookOpen, desc: 'Master architecture blueprints' },
        { id: 'script', label: 'Bootstrap Script', icon: FileCode, desc: 'One-line shell generator' }
      ]
    },
    {
      category: 'Governance & Scarcity',
      items: [
        { id: 'laws', label: 'Sovereign Laws & Ledger', icon: Lock, desc: 'Immutable laws & Z3 proof ledger' },
        { id: 'scarcity', label: '8GB Scarcity Protocol', icon: Cpu, desc: 'Hard cgroups memory clamps' }
      ]
    }
  ];

  const allTabs = tabCategories.flatMap((c) => c.items);
  const currentTabMeta = allTabs.find((t) => t.id === activeTab) || allTabs[0];

  const handleSelectTab = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <header className="border-b border-cyan-900/50 bg-[#050811]/95 backdrop-blur-xl sticky top-0 z-40">
      {/* Top Directive Ribbon */}
      {!compactHeader && (
        <div className="px-3 sm:px-4 py-1.5 bg-gradient-to-r from-[#050507] via-[#0a1122] to-[#1a092c] border-b border-[#d4af37]/30 flex flex-wrap items-center justify-between text-xs gap-2 font-mono">
          <div className="flex items-center gap-2 sm:gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 text-[#d4af37] font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
              <span>Ω_EXCALIBUR_V1000</span>
            </span>
            <div className="hidden md:flex items-center gap-2 text-slate-300">
              <span className="text-slate-600">·</span>
              <span>HOST {runtime.cloudBrain?.host.ip || vitals.targetHost}</span>
              <span className="text-slate-600">·</span>
              <span className="text-purple-300">BitNet 1.58b</span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-400">8GB Bound</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 max-w-full">
            <button
              id="btn-quick-golive"
              type="button"
              onClick={onGoLive}
              className="flex items-center gap-1 px-2.5 py-1 min-h-[34px] bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition-all active:scale-95 shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              <span>//GO_LIVE</span>
            </button>

            <button
              id="btn-quick-dispatch"
              type="button"
              onClick={onDispatch}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 min-h-[34px] bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/40 text-xs transition-all active:scale-95 shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-cyan-400" />
              <span>//DISPATCH</span>
            </button>

            <button
              id="btn-quick-mission"
              type="button"
              onClick={onRunMission}
              className="hidden md:flex items-center gap-1 px-2.5 py-1 min-h-[34px] bg-purple-950/80 hover:bg-purple-900 text-purple-300 border border-purple-500/40 text-xs transition-all active:scale-95 shrink-0"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>//RUN_MISSION</span>
            </button>

            {onOpenDiagnostics && (
              <button
                id="btn-quick-diagnostics"
                type="button"
                onClick={onOpenDiagnostics}
                className={`flex items-center gap-1 px-2.5 py-1 min-h-[34px] border text-xs transition-all active:scale-95 shrink-0 ${
                  isCritical
                    ? 'bg-rose-950 border-rose-500 text-rose-200 animate-pulse'
                    : 'bg-cyan-950/90 hover:bg-cyan-900 text-cyan-300 border-cyan-500/50'
                }`}
              >
                <Activity className="w-3.5 h-3.5 animate-pulse" />
                <span>//DIAGNOSTICS</span>
              </button>
            )}

            <button
              id="btn-quick-copy"
              type="button"
              onClick={onCopyScript}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 min-h-[34px] bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs transition-all shrink-0"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300 font-bold">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>Script</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Main Identity & Vitals Header */}
      <div className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden min-w-[44px] min-h-[44px] bg-slate-900/90 border border-cyan-500/40 text-cyan-300 flex items-center justify-center active:scale-95 hover:bg-cyan-950"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5 text-amber-400" /> : <Menu className="w-5 h-5 text-cyan-400" />}
          </button>

          <div className="w-9 h-9 bg-[#0a1428] border border-cyan-400/60 flex items-center justify-center text-[#d4af37] shrink-0">
            <TreeDeciduous className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <h1 className="font-heraldic text-base sm:text-xl font-bold tracking-wider text-white truncate">
              Camelot-OS <span className="text-cyan-400 font-sans font-semibold">World Tree</span>
            </h1>
            <p className="text-[10px] text-amber-400 font-mono tracking-wider uppercase truncate">
              SOVEREIGN CLOUD BRAIN · vMAX OMEGA
            </p>
          </div>
        </div>

        {/* Right: Live Host Gauges & Quick Reclaim */}
        <div className="flex items-center gap-2 shrink-0 font-mono">
          <div
            className={`px-2.5 py-1.5 border flex items-center gap-2 text-xs ${
              isCritical
                ? 'bg-rose-950/80 border-rose-500 text-rose-200'
                : 'bg-[#031d12] border-emerald-500/50 text-emerald-300'
            }`}
          >
            {isCritical ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 animate-pulse shrink-0" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            )}
            <span className="text-[10px] sm:text-xs font-bold">
              {isCritical ? 'THRESHOLD >90%' : 'NOMINAL'}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenDiagnostics}
            className={`border px-2.5 py-1.5 flex items-center gap-2 text-xs transition-all min-h-[38px] ${
              isCritical
                ? 'bg-rose-950/60 border-rose-500 text-rose-200'
                : 'bg-[#050b17] hover:bg-[#071329] border-cyan-900/60 hover:border-cyan-400/80 text-cyan-300'
            }`}
            title="Open System Diagnostics & Bottleneck Inspector"
          >
            <Cpu className="w-4 h-4 shrink-0" />
            <div className="text-left leading-tight">
              <div className="text-[10px] font-bold">
                RAM {ramPercent}% · CPU {liveCpuPct.toFixed(0)}%
              </div>
              <div className="text-[8.5px] text-slate-400 hidden sm:block">
                {(liveRamMB / 1024).toFixed(2)} / 8.00 GB
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void runtime.executeCommand('optimize-memory')}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] bg-amber-950/60 hover:bg-amber-900 border border-[#d4af37]/50 text-[#d4af37] text-[10px] font-bold transition-all active:scale-95"
            title="Quick Reclaim Host RAM via optimize-memory"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>RECLAIM</span>
          </button>

          <button
            type="button"
            onClick={() => setCompactHeader(!compactHeader)}
            className="p-1.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-cyan-300 transition-all hidden sm:block"
            title={compactHeader ? 'Expand Header Ribbon' : 'Compact Header'}
            aria-label={compactHeader ? 'Expand Header Ribbon' : 'Compact Header'}
          >
            {compactHeader ? <Plus className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Desktop Navigation Tabs */}
      <div className="hidden md:flex px-4 items-center justify-between overflow-x-auto border-t border-cyan-950/80 bg-[#040812]">
        <div className="flex items-center gap-1">
          {allTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-2 text-xs font-mono font-medium whitespace-nowrap transition-all border-b-2 min-h-[40px] ${
                  isActive
                    ? 'border-cyan-400 text-cyan-300 bg-cyan-950/40'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {onToggleTabMinimize && (
          <button
            type="button"
            onClick={onToggleTabMinimize}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono text-slate-400 hover:text-cyan-300 bg-slate-900/70 border border-slate-800 my-1 shrink-0 ml-2"
          >
            {isTabMinimized ? <Plus className="w-3 h-3 text-cyan-400" /> : <Minus className="w-3 h-3 text-cyan-400" />}
            <span>{isTabMinimized ? 'RESTORE' : 'MINIMIZE'}</span>
          </button>
        )}
      </div>

      {/* Mobile Fast Selector Bar */}
      <div className="md:hidden px-3 py-1.5 bg-[#040812] border-t border-cyan-950/80 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex items-center gap-2 text-xs font-mono text-cyan-300 font-bold truncate text-left min-h-[40px] flex-1"
        >
          {React.createElement(currentTabMeta.icon, { className: 'w-4 h-4 text-cyan-400 shrink-0' })}
          <span className="truncate">{currentTabMeta.label}</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="px-2.5 py-1.5 min-h-[36px] bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-[10px] font-mono font-bold shrink-0"
        >
          HUDS ({allTabs.length})
        </button>
      </div>

      {/* Mobile Slide-out Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-w-sm h-full bg-[#050914] border-r border-cyan-900/60 flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-cyan-900/60 bg-[#080f20] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <TreeDeciduous className="w-5 h-5 text-[#d4af37]" />
                <div>
                  <h2 className="text-sm font-bold text-white font-mono">CAMELOT-OS NAVIGATION</h2>
                  <p className="text-[10px] text-cyan-400 font-mono">Select Active Console</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="w-11 h-11 bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center"
                aria-label="Close Navigation Drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-[#060c1a] border-b border-cyan-950 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onGoLive();
                }}
                className="min-h-[44px] bg-amber-500 text-black font-bold text-xs flex items-center justify-center gap-1.5 font-mono"
              >
                <Play className="w-4 h-4 fill-black" />
                <span>//GO_LIVE</span>
              </button>

              {onOpenDiagnostics && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenDiagnostics();
                  }}
                  className="min-h-[44px] bg-cyan-950 text-cyan-300 border border-cyan-500/50 font-bold text-xs flex items-center justify-center gap-1.5 font-mono"
                >
                  <Activity className="w-4 h-4 text-cyan-400" />
                  <span>DIAGNOSTICS</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4 font-mono">
              {tabCategories.map((cat) => (
                <div key={cat.category} className="space-y-1.5">
                  <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider px-1">
                    {cat.category}
                  </div>
                  <div className="space-y-1">
                    {cat.items.map((tab) => {
                      const Icon = tab.icon;
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => handleSelectTab(tab.id)}
                          className={`w-full min-h-[48px] px-3 py-2 text-left flex items-center justify-between gap-3 border ${
                            isActive
                              ? 'bg-cyan-950/80 border-cyan-400 text-white'
                              : 'bg-[#091024]/60 border-slate-800/80 text-slate-300 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-cyan-300' : 'text-slate-400'}`} />
                            <div className="truncate">
                              <span className="text-xs font-bold block truncate">{tab.label}</span>
                              <span className="text-[10px] text-slate-400 block truncate font-sans">{tab.desc}</span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
