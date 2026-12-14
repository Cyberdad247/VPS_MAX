import React, { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Flame,
  Layers,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Waypoints,
  Zap
} from 'lucide-react';
import { CAMELOT_SERVICES, INITIAL_VITALS } from '../../data/bootstrapData';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import type { CamelotService, SystemVitals, TerminalLog } from '../../types';
import { GraphifyCanvas } from '../GraphifyCanvas';
import { IpcMemorySlabs } from '../IpcMemorySlabs';
import { OuroborosMatrix } from '../OuroborosMatrix';
import { ProcessMatrix } from '../ProcessMatrix';
import { SystemCommandsPanel } from '../SystemCommandsPanel';
import { SystemLogPanel } from '../SystemLogPanel';
import { SystemTelemetry } from '../SystemTelemetry';
import { VikingRefractions } from '../VikingRefractions';
import { DynamicTwinBrainsRouter } from '../panels/DynamicTwinBrainsRouter';
import { MemCastleRedisConfigurator } from '../panels/MemCastleRedisConfigurator';
import { OpenVikingFileExplorer } from '../panels/OpenVikingFileExplorer';
import { HoldToConfirmAction, HoldToConfirmGate } from '../security/HoldToConfirmGate';
import { ArchetypeId, WorldTreeCloudBrain2D3D } from '../worldtree/WorldTreeCloudBrain2D3D';
import { PersonaBattleStations } from './PersonaBattleStations';
import { QuestLootPanel } from './QuestLootPanel';
import { CloudBrainControlPlanePanel } from './CloudBrainControlPlanePanel';

const OuroborosModal = lazy(() => import('../OuroborosModal').then((m) => ({ default: m.OuroborosModal })));
const SystemDiagnosticsModal = lazy(() =>
  import('../SystemDiagnosticsModal').then((m) => ({ default: m.SystemDiagnosticsModal }))
);

interface SovereignBentoCockpitProps {
  onExecuteCommand?: (cmd: string) => void;
  onNavigateTab?: (tab: string) => void;
}

export const SovereignBentoCockpit: React.FC<SovereignBentoCockpitProps> = ({
  onExecuteCommand,
  onNavigateTab
}) => {
  const runtime = useCamelotRuntime();
  const { cloudBrain, processes, connectionState } = runtime;

  const [services, setServices] = useState<CamelotService[]>(CAMELOT_SERVICES);
  const [selectedService, setSelectedService] = useState<CamelotService | null>(CAMELOT_SERVICES[0]);
  const [activeModal, setActiveModal] = useState<ArchetypeId | 'ouroboros' | null>(null);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [pendingGateAction, setPendingGateAction] = useState<HoldToConfirmAction | null>(null);
  const [restartingServiceId, setRestartingServiceId] = useState<string | null>(null);
  const [reclaimingRam, setReclaimingRam] = useState<boolean>(false);

  // Mobile vertical slicing tab
  const [mobileSliceTab, setMobileSliceTab] = useState<
    'knights' | 'mesh' | 'services' | 'quests' | 'telemetry' | 'commands'
  >('knights');

  const [selectedKnightForDispatch, setSelectedKnightForDispatch] = useState<string>('sir_codex');
  const [localCmdLogs, setLocalCmdLogs] = useState<TerminalLog[]>([]);

  const hostRamMB = cloudBrain?.host.ramUsedMB ?? 4920;
  const hostRamCapMB = cloudBrain?.host.ramCapMB ?? 8192;
  const hostCpuPct = cloudBrain?.host.cpuUsagePercent ?? 24.8;
  const ramPercent = Math.min(100, Math.round((hostRamMB / Math.max(hostRamCapMB, 1)) * 100));
  const isCriticalAlert = ramPercent >= 90 || hostCpuPct >= 90;

  const currentSystemVitals = useMemo<SystemVitals>(() => {
    return {
      ...INITIAL_VITALS,
      usedRamMB: hostRamMB,
      totalRamMB: hostRamCapMB,
      scarcityCapMB: cloudBrain?.host.ramHardLimitMB ?? 7372
    };
  }, [hostRamMB, hostRamCapMB, cloudBrain?.host.ramHardLimitMB]);

  const combinedLogs = useMemo<TerminalLog[]>(() => {
    const serverLogs: TerminalLog[] = (cloudBrain?.provenance || []).map((p) => ({
      id: p.id,
      timestamp: p.timestamp,
      level: p.level,
      message: `${p.actor}: ${p.action}`
    }));
    return [...serverLogs, ...localCmdLogs].slice(-24);
  }, [cloudBrain?.provenance, localCmdLogs]);

  const appendLocalLog = useCallback((message: string, level: TerminalLog['level'] = 'info') => {
    setLocalCmdLogs((prev) => [
      ...prev.slice(-10),
      {
        id: `local-${Date.now()}-${Math.random()}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        level,
        message
      }
    ]);
  }, []);

  const handleRunCommand = useCallback(
    async (cmd: string, serviceId?: string) => {
      appendLocalLog(`> ${cmd}`, 'command');
      onExecuteCommand?.(cmd);
      const res = await runtime.executeCommand(cmd, serviceId);
      if (res?.message) {
        appendLocalLog(res.message, 'success');
      }
    },
    [appendLocalLog, onExecuteCommand, runtime]
  );

  const handleQuickReclaim = useCallback(async () => {
    setReclaimingRam(true);
    try {
      await handleRunCommand('optimize-memory');
    } finally {
      setReclaimingRam(false);
    }
  }, [handleRunCommand]);

  const handleRestartService = useCallback(
    async (serviceId: string) => {
      setRestartingServiceId(serviceId);
      setServices((prev) =>
        prev.map((s) => (s.id === serviceId || s.unitName.includes(serviceId) ? { ...s, status: 'booting' } : s))
      );
      try {
        await handleRunCommand(`restart ${serviceId}`, serviceId);
      } finally {
        setServices((prev) =>
          prev.map((s) =>
            s.id === serviceId || s.unitName.includes(serviceId)
              ? { ...s, status: 'active', currentRamMB: Math.max(40, Math.round(s.currentRamMB * 0.9)) }
              : s
          )
        );
        setRestartingServiceId(null);
      }
    },
    [handleRunCommand]
  );

  const handleLaunchGate = useCallback((mode: 'patch' | 'shutdown' = 'patch') => {
    if (mode === 'shutdown') {
      setPendingGateAction({
        title: 'Arm Graceful Sovereign Quiesce & Checkpoint',
        riskLevel: 'R5',
        scope: 'systemd://camelot-target.slice/quiesce',
        targetUri: 'camelot-vps:162.35.107.134/wal2-checkpoint',
        manifestDigest: 'SHA256:4a90f32e81b44c920d7a6510b19ef82',
        details:
          'Flushes SQLite WAL2 receipts and freezes non-critical worker cgroups cleanly without corrupting VFS memory slabs.'
      });
      return;
    }

    setPendingGateAction({
      title: 'Deploy Hot-Path Kernel Patch to VPS Host',
      riskLevel: 'R5',
      scope: 'vfs://refractions/kernel/live_patch',
      targetUri: 'camelot-vps:162.35.107.134/systemd/live',
      manifestDigest: 'SHA256:8f4c2e1199a0b5d84c31278e90ab12f',
      details:
        'Executes an atomic WASI hot-patch replacement on InterServer bare-metal VPS. Requires 1.5s Iron Gate physical confirmation.'
    });
  }, []);

  const knights = cloudBrain?.knights ?? [];
  const quests = cloudBrain?.quests ?? [];
  const loot = cloudBrain?.loot ?? [];
  const topology = cloudBrain?.topology ?? null;
  const activeServiceCount = services.filter((s) => s.status === 'active' || s.status === 'converged').length;

  return (
    <div id="camelot-command-center" className="w-full min-h-screen bg-[#020203] text-slate-200 font-mono flex flex-col">
      {/* Slim Cockpit Status & Action Sub-Ribbon */}
      <div
        className={`px-3 sm:px-5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[10px] ${
          isCriticalAlert
            ? 'bg-rose-950/60 border-rose-500/70'
            : 'bg-[#040813]/95 border-cyan-950/80'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="flex items-center gap-1.5 font-bold text-white">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionState === 'live'
                  ? 'bg-emerald-400'
                  : connectionState === 'connecting'
                  ? 'bg-amber-400 animate-ping'
                  : 'bg-rose-400'
              }`}
            />
            SSE {connectionState.toUpperCase()}
          </span>
          <span className="text-slate-600">·</span>
          <span className="text-cyan-300">
            EPOCH #{cloudBrain?.authorityEpoch ?? 104} / SEQ #{cloudBrain?.sequence ?? 850}
          </span>
          <span className="text-slate-600 hidden sm:inline">·</span>
          <span className="text-[#d4af37] hidden sm:inline font-bold">
            {topology?.sovereignTier ?? 'S-CLASS SOVEREIGN'} ({(topology?.totalXp ?? 4820).toLocaleString()} XP)
          </span>
          <span className="text-slate-600 hidden md:inline">·</span>
          <span className="text-purple-300 hidden md:inline">
            SPLIT {topology?.localSharePercent ?? 60}% LOCAL / {topology?.cloudSharePercent ?? 40}% CLOUD
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isCriticalAlert && (
            <span className="text-rose-300 font-bold flex items-center gap-1 animate-pulse">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              &gt;90% THRESHOLD ALERT
            </span>
          )}
          <button
            type="button"
            disabled={reclaimingRam}
            onClick={() => void handleQuickReclaim()}
            className={`px-2.5 py-1 min-h-[30px] border font-bold text-[10px] flex items-center gap-1 transition-all active:scale-95 ${
              isCriticalAlert
                ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400'
                : 'bg-amber-950/70 hover:bg-amber-900 border-amber-500/50 text-[#d4af37]'
            }`}
          >
            <Zap className={`w-3 h-3 ${reclaimingRam ? 'animate-spin' : ''}`} />
            <span>{reclaimingRam ? 'RECLAIMING...' : 'QUICK RECLAIM'}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsDiagnosticsOpen(true)}
            className="px-2.5 py-1 min-h-[30px] bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 font-bold text-[10px] flex items-center gap-1 transition-all active:scale-95"
          >
            <Activity className="w-3 h-3" />
            <span className="hidden sm:inline">DIAGNOSTICS</span>
          </button>
        </div>
      </div>

      {/* Live Action Feedback Strip */}
      {runtime.lastBanner && (
        <div className="px-4 py-1.5 bg-emerald-950/80 border-b border-emerald-500/40 text-emerald-200 text-[11px] flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
          <span className="truncate">{runtime.lastBanner}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* RESPONSIVE MOBILE / TABLET VERTICAL SLICING (< lg)                    */}
      {/* ===================================================================== */}
      <div className="lg:hidden flex flex-col p-3 gap-3">
        {/* Compact Host Vitals Bar */}
        <div className="bg-[#0d0d11] border border-[#2a2a35] p-3 flex items-center justify-between gap-2">
          <div>
            <span className="text-white font-bold text-xs block">
              CAMELOT-OS // {cloudBrain?.host.ip || '162.35.107.134'}
            </span>
            <span className="text-[10px] text-emerald-400 font-semibold">
              {activeServiceCount}/{services.length} DAEMONS · STATION {topology?.sevenStageStation ?? 1}/7
            </span>
          </div>
          <div className="text-right">
            <span className="text-[9px] text-slate-400 block">8GB SCARCITY</span>
            <span className={`text-xs font-bold ${isCriticalAlert ? 'text-rose-400 animate-pulse' : 'text-[#00e5ff]'}`}>
              {ramPercent}% ({(hostRamMB / 1024).toFixed(1)}G) · CPU {hostCpuPct.toFixed(0)}%
            </span>
          </div>
        </div>

        {/* 2D-to-3D CSS Animated Cloud Brain World Tree */}
        <div className="bg-[#0d0d11] border border-[#2a2a35] flex flex-col overflow-hidden">
          <WorldTreeCloudBrain2D3D
            services={services}
            liveProcesses={processes}
            topology={topology}
            ramUsedMB={hostRamMB}
            ramCapMB={hostRamCapMB}
            cpuUsagePercent={hostCpuPct}
            selectedServiceId={selectedService?.id}
            onSelectService={(srv) => setSelectedService(srv)}
            onSelectArchetype={(arch) => setActiveModal(arch)}
            activeArchetype={activeModal}
            isMobile={true}
          />

          {/* Touch Action Bar */}
          <div className="p-2.5 bg-[#08080c] border-t border-[#2a2a35] flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runtime.dispatchTask(selectedKnightForDispatch, 'Autonomous Edge Synthesis')}
              className="flex-1 min-h-[44px] bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              <span>DISPATCH KNIGHT</span>
            </button>
            <button
              type="button"
              onClick={() => void runtime.executeCommand('reflux-memory')}
              className="min-h-[44px] px-3 bg-[#0d0d11] border border-[#2a2a35] text-[#d4af37] text-xs font-bold active:scale-95"
            >
              REFLUX
            </button>
            <button
              type="button"
              onClick={() => handleLaunchGate('patch')}
              className="min-h-[44px] px-3 bg-rose-950 border border-rose-500/50 text-rose-300 text-xs font-bold active:scale-95"
            >
              GATE
            </button>
          </div>
        </div>

        {/* Mobile Slice Navigation (44px+ Touch Targets) */}
        <div className="grid grid-cols-6 border border-[#2a2a35] bg-[#08080c] p-0.5 gap-0.5">
          {[
            { id: 'knights', label: 'KNIGHTS', icon: Bot },
            { id: 'mesh', label: 'VPS v3', icon: Waypoints },
            { id: 'services', label: 'NODES', icon: Server },
            { id: 'quests', label: 'QUESTS', icon: Flame },
            { id: 'telemetry', label: 'VITALS', icon: Activity },
            { id: 'commands', label: 'CMDS', icon: Terminal }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mobileSliceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileSliceTab(tab.id as typeof mobileSliceTab)}
                className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold transition-colors ${
                  active ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mobile Slice Body */}
        {mobileSliceTab === 'knights' && (
          <PersonaBattleStations
            knights={knights}
            onSetStance={runtime.setKnightStance}
            onDispatchTask={runtime.dispatchTask}
          />
        )}

        {mobileSliceTab === 'mesh' && <CloudBrainControlPlanePanel />}

        {mobileSliceTab === 'services' && (
          <ProcessMatrix
            services={services}
            liveProcesses={processes}
            onRestartService={(id) => void handleRestartService(id)}
            onInspectService={(s) => setSelectedService(s)}
            onOpenDetails={() => setIsDiagnosticsOpen(true)}
          />
        )}

        {mobileSliceTab === 'quests' && (
          <QuestLootPanel
            topology={topology}
            quests={quests}
            loot={loot}
            onClaimLoot={runtime.claimLoot}
            onAdvanceQuest={runtime.dispatchTask}
          />
        )}

        {mobileSliceTab === 'telemetry' && (
          <div className="space-y-3">
            <SystemTelemetry
              vitals={currentSystemVitals}
              cpuPercent={hostCpuPct}
              onOpenDetails={() => setIsDiagnosticsOpen(true)}
            />
            <OuroborosMatrix
              liveMatrix={topology?.ternaryMatrix}
              ternaryState={topology?.ternaryState}
              onOpenDetails={() => setActiveModal('ouroboros')}
            />
          </div>
        )}

        {mobileSliceTab === 'commands' && (
          <div className="space-y-3">
            <SystemCommandsPanel
              onInitWorldTree={() => void handleRunCommand('init-world-tree')}
              onSyncAllEngines={() => void handleRunCommand('sync-all-engines')}
              onFlushContext={() => void handleRunCommand('reflux-memory')}
              onOptimizeMemory={() => void handleQuickReclaim()}
              onRunDiagnostics={() => setIsDiagnosticsOpen(true)}
              onGracefulShutdown={() => handleLaunchGate('shutdown')}
              onOpenBootstrapScript={() => onNavigateTab?.('script')}
              onOpenSovereignLaws={() => onNavigateTab?.('laws')}
            />
            <SystemLogPanel
              logs={combinedLogs}
              onExecuteCommand={(cmd) => void handleRunCommand(cmd)}
              onOpenTerminal={() => onNavigateTab?.('terminal')}
            />
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP VIEWPORT: 3-PANE CYBERNETIC BENTO COCKPIT (>= lg)             */}
      {/* ===================================================================== */}
      <div className="hidden lg:flex flex-1 flex-col p-3 gap-3">
        <div className="flex-1 grid grid-cols-12 gap-3 min-h-0">
          {/* LEFT RAIL: Vitals, Live Processes, Ouroboros & Persona Battle Stations */}
          <aside aria-label="Left Cockpit Telemetry and Knights" className="col-span-3 flex flex-col gap-3 min-h-0">
            <SystemTelemetry
              vitals={currentSystemVitals}
              cpuPercent={hostCpuPct}
              onOpenDetails={() => setIsDiagnosticsOpen(true)}
            />
            <ProcessMatrix
              services={services}
              liveProcesses={processes}
              onRestartService={(id) => void handleRestartService(id)}
              onInspectService={(s) => setSelectedService(s)}
              onOpenDetails={() => setIsDiagnosticsOpen(true)}
            />
            <OuroborosMatrix
              liveMatrix={topology?.ternaryMatrix}
              ternaryState={topology?.ternaryState}
              onOpenDetails={() => setActiveModal('ouroboros')}
            />
            <PersonaBattleStations
              knights={knights}
              onSetStance={runtime.setKnightStance}
              onDispatchTask={runtime.dispatchTask}
            />
          </aside>

          {/* CENTER STAGE: 2D-to-3D CSS Animated Cloud Brain World Tree */}
          <section aria-label="2D-to-3D CSS World Tree Cloud Brain" className="col-span-6 flex flex-col bg-[#060912] border border-cyan-950/80 rounded-xl overflow-hidden shadow-2xl">
            <div className="flex-1 min-h-[540px] flex flex-col">
              <WorldTreeCloudBrain2D3D
                services={services}
                liveProcesses={processes}
                topology={topology}
                ramUsedMB={hostRamMB}
                ramCapMB={hostRamCapMB}
                cpuUsagePercent={hostCpuPct}
                selectedServiceId={selectedService?.id}
                onSelectService={(srv) => setSelectedService(srv)}
                onSelectArchetype={(arch) => setActiveModal(arch)}
                activeArchetype={activeModal}
                isMobile={false}
              />
            </div>

            {/* Selected Node Inspector Strip */}
            {selectedService && (
              <div className="bg-[#040813] border-t border-cyan-950/80 px-4 py-2 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="font-bold text-white truncate">{selectedService.name}</span>
                  <span className="text-[10px] text-slate-400 truncate">({selectedService.unitName})</span>
                  <span className="text-[10px] text-cyan-300 font-bold shrink-0">{selectedService.currentRamMB} MB</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] text-emerald-400 font-bold uppercase">{selectedService.status}</span>
                  <button
                    type="button"
                    onClick={() => void handleRestartService(selectedService.id)}
                    disabled={restartingServiceId === selectedService.id}
                    className="px-2.5 py-1 bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${restartingServiceId === selectedService.id ? 'animate-spin' : ''}`} />
                    <span>RESTART</span>
                  </button>
                </div>
              </div>
            )}

            {/* WebMCP Quick Dispatch & Iron Gate Control Bar */}
            <div className="bg-[#03060d] border-t border-cyan-950/80 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[#00e5ff] font-bold uppercase flex items-center gap-1">
                  <Bot className="w-3.5 h-3.5 text-[#00e5ff]" /> WEBMCP:
                </span>
                <select
                  value={selectedKnightForDispatch}
                  onChange={(e) => setSelectedKnightForDispatch(e.target.value)}
                  className="bg-[#070b14] border border-cyan-900/60 text-white text-xs px-2 py-1 focus:outline-none"
                >
                  {(knights.length > 0 ? knights : [{ id: 'sir_codex', name: 'Sir Codex', role: 'WASI' }]).map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} · {k.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (window.__WEBMCP_REGISTRY) {
                      window.__WEBMCP_REGISTRY.dispatch_task(
                        selectedKnightForDispatch,
                        'Synthesize 1.58-bit Ternary Filter'
                      );
                    } else {
                      void runtime.dispatchTask(selectedKnightForDispatch, 'Synthesize 1.58-bit Ternary Filter');
                    }
                  }}
                  className="px-3 py-1 bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-bold text-xs flex items-center gap-1 transition-all active:scale-95"
                >
                  <Play className="w-3 h-3 fill-black" />
                  <span>DISPATCH TASK</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (window.__WEBMCP_REGISTRY) {
                      window.__WEBMCP_REGISTRY.reflux_memory();
                    } else {
                      void handleRunCommand('reflux-memory');
                    }
                  }}
                  className="px-2.5 py-1 bg-amber-950/60 hover:bg-amber-900/80 border border-amber-500/40 text-[#d4af37] text-xs font-bold transition-all active:scale-95"
                >
                  REFLUX (-128M)
                </button>

                <button
                  type="button"
                  onClick={() => handleLaunchGate('patch')}
                  className="px-2.5 py-1 bg-rose-950 hover:bg-rose-900 border border-rose-500/50 text-rose-300 text-xs font-bold transition-all active:scale-95"
                >
                  IRON GATE
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT RAIL: Graphify Spatial Mesh, Viking Refractions, IPC Slabs & Quests/Loot */}
          <aside aria-label="Right Cockpit Topology and Quests" className="col-span-3 flex flex-col gap-3 min-h-0">
            <GraphifyCanvas onExpandModal={() => onNavigateTab?.('deck')} />
            <VikingRefractions onOpenDetails={() => setActiveModal('roots')} />
            <IpcMemorySlabs onOpenDetails={() => setIsDiagnosticsOpen(true)} />
            <QuestLootPanel
              topology={topology}
              quests={quests}
              loot={loot}
              onClaimLoot={runtime.claimLoot}
              onAdvanceQuest={runtime.dispatchTask}
            />
          </aside>
        </div>

        {/* CAMELOT-VPS V3 CONTROL PLANE (MESH XPENDING, STACK SUPERVISION, 5-GATE BIFROST, GLYPHS) */}
        <CloudBrainControlPlanePanel />

        {/* BOTTOM DECK RIBBON */}
        <footer className="grid grid-cols-12 gap-3 min-h-[168px]">
          <div className="col-span-4 h-full">
            <SystemLogPanel
              logs={combinedLogs}
              onExecuteCommand={(cmd) => void handleRunCommand(cmd)}
              onOpenTerminal={() => onNavigateTab?.('terminal')}
            />
          </div>

          <div className="col-span-4 hud-panel hud-glint rounded-xl p-3 flex flex-col items-center justify-center text-center border border-cyan-900/60 bg-[#040813]">
            <div className="w-9 h-9 rounded-full border-2 border-[#d4af37] bg-amber-950/60 flex items-center justify-center mb-1.5 shadow-[0_0_20px_rgba(212,175,55,0.4)]">
              <span className="text-[#d4af37] text-base">⚜️</span>
            </div>
            <h2 className="text-xs font-bold text-white tracking-widest uppercase">
              νKG_HUD // CLOUD BRAIN CONTROL CENTER
            </h2>
            <p className="text-[10px] text-slate-400 mt-1 max-w-sm">
              Zero-employee architecture: Local Open-Notebook ⇄ Cloud NotebookLM with Z3 proof gating.
            </p>
            <div className="mt-2 flex items-center gap-2.5 text-[9px] text-slate-400">
              <span className="text-cyan-400">STATION {topology?.sevenStageStation ?? 1}/7</span>
              <span>·</span>
              <span className="text-emerald-400">DRIFT {topology?.vfsTiers.driftPercent.toFixed(3) ?? '0.000'}%</span>
              <span>·</span>
              <span className="text-[#d4af37]">Z3 44/44 SAT</span>
            </div>
          </div>

          <div className="col-span-4 h-full">
            <SystemCommandsPanel
              onInitWorldTree={() => void handleRunCommand('init-world-tree')}
              onSyncAllEngines={() => void handleRunCommand('sync-all-engines')}
              onFlushContext={() => void handleRunCommand('reflux-memory')}
              onOptimizeMemory={() => void handleQuickReclaim()}
              onRunDiagnostics={() => setIsDiagnosticsOpen(true)}
              onGracefulShutdown={() => handleLaunchGate('shutdown')}
              onOpenBootstrapScript={() => onNavigateTab?.('script')}
              onOpenSovereignLaws={() => onNavigateTab?.('laws')}
            />
          </div>
        </footer>
      </div>

      {/* ===================================================================== */}
      {/* TACTICAL MODALS                                                       */}
      {/* ===================================================================== */}
      {activeModal === 'brains' && (
        <DynamicTwinBrainsRouter
          isOpen={true}
          initialLocalPercent={topology?.localSharePercent ?? 60}
          onClose={() => setActiveModal(null)}
          onApplyBalance={(cloudRatio) => {
            const localPct = 100 - cloudRatio;
            void runtime.rebalanceTwinBrains(localPct);
          }}
        />
      )}

      {activeModal === 'memcastle' && (
        <MemCastleRedisConfigurator
          isOpen={true}
          onClose={() => setActiveModal(null)}
          onApplyPolicy={(policy, ttl) => {
            appendLocalLog(`MEMCASTLE Policy set to '${policy}' (TTL: ${ttl}s) on /vfs/mempalace/*`, 'success');
          }}
        />
      )}

      {activeModal === 'roots' && (
        <OpenVikingFileExplorer isOpen={true} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'ouroboros' && (
        <Suspense fallback={null}>
          <OuroborosModal isOpen={true} onClose={() => setActiveModal(null)} />
        </Suspense>
      )}

      {isDiagnosticsOpen && (
        <Suspense fallback={null}>
          <SystemDiagnosticsModal
            isOpen={isDiagnosticsOpen}
            onClose={() => setIsDiagnosticsOpen(false)}
            onOptimizeMemory={() => void handleQuickReclaim()}
          />
        </Suspense>
      )}

      {pendingGateAction && (
        <HoldToConfirmGate
          isOpen={true}
          action={pendingGateAction}
          onClose={() => setPendingGateAction(null)}
          onConfirm={(warrant) => {
            void handleRunCommand(`z3-verify ${warrant.digest.slice(0, 14)}`);
            setTimeout(() => setPendingGateAction(null), 1000);
          }}
        />
      )}
    </div>
  );
};
