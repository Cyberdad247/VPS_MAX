import React, { useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Database,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Waypoints,
  X
} from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { BifrostFiveGateConsole } from '../controlplane/BifrostFiveGateConsole';
import { NukgGlyphContractWorkbench } from '../controlplane/NukgGlyphContractWorkbench';
import { PersonaBattleStations } from '../bento/PersonaBattleStations';
import { StudioTweaksAndAudit } from './StudioTweaksAndAudit';
import type { DualSyncTweaks } from './dualSyncTypes';
import { audioEngine } from '../../utils/audioEngine';

export type DrawerMode = 'respiration' | 'bifrost' | 'studio' | 'knights' | 'mesh' | null;

interface DualSyncDrawersProps {
  activeDrawer: DrawerMode;
  onSelectDrawer: (mode: DrawerMode) => void;
  activeUsedRamMB: number;
  capacityMB: number;
  ramRatio: number;
  ramPercent: number;
  breatheDurationCss: string;
  breathsPerMinute: number;
  breatheModeActive: boolean;
  onToggleBreathe: () => void;
  simulatedRamMB: number | null;
  onSetSimulatedRamMB: (mb: number | null) => void;
  onReclaimRam: () => void;
  tweaks: DualSyncTweaks;
  onUpdateTweaks: (patch: Partial<DualSyncTweaks>) => void;
  onResetTweaks: () => void;
  onTriggerReward: (label: string, xpDelta: number, playSeal?: boolean) => void;
}

export const DualSyncDrawers: React.FC<DualSyncDrawersProps> = ({
  activeDrawer,
  onSelectDrawer,
  activeUsedRamMB,
  capacityMB,
  ramRatio,
  ramPercent,
  breatheDurationCss,
  breathsPerMinute,
  breatheModeActive,
  onToggleBreathe,
  simulatedRamMB,
  onSetSimulatedRamMB,
  onReclaimRam,
  tweaks,
  onUpdateTweaks,
  onResetTweaks,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const cp = runtime.controlPlane;

  const [bifrostSubTab, setBifrostSubTab] = useState<'gates' | 'glyphs'>('gates');
  const [meshSubTab, setMeshSubTab] = useState<'queues' | 'stack'>('queues');
  const [selectedQueueName, setSelectedQueueName] = useState<string>('anya-omega');
  const [handoffVerb, setHandoffVerb] = useState<string>('handoff.sync_context');
  const [handoffPayload, setHandoffPayload] = useState<string>('Symbollect v1 state checkpoint for L4 VFS');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const isLeftOpen = activeDrawer === 'respiration' || activeDrawer === 'bifrost' || activeDrawer === 'studio';
  const isRightOpen = activeDrawer === 'knights' || activeDrawer === 'mesh';

  const queues = cp?.meshQueues ?? [];
  const selectedQueue = queues.find((q) => q.queue === selectedQueueName) || queues[0] || null;
  const totalPending = queues.reduce((sum, q) => sum + q.pending_count, 0);
  const stackHealthy = (cp?.cloudBrainStack ?? []).filter((s) => s.status === 'HEALTHY').length;
  const stackTotal = cp?.cloudBrainStack.length ?? 8;

  const handleDispatchPacket = async (overrideVerb?: string) => {
    setBusyAction('dispatch');
    try {
      await runtime.dispatchHandoff({
        queue: selectedQueueName,
        fromKnight: 'merlin_omega',
        toKnight: selectedQueueName === 'sir-synthetos' ? 'sir_codex' : 'anya_omega',
        verb: overrideVerb || handoffVerb,
        payloadSummary: overrideVerb
          ? `Policy probe invoking forbidden verb '${overrideVerb}'`
          : handoffPayload
      });
      onTriggerReward(
        overrideVerb ? `Anya Omega quarantined '${overrideVerb}'` : `Mesh packet dispatched (${selectedQueueName})`,
        overrideVerb ? 35 : 25
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAck = async (entryId?: string) => {
    if (!selectedQueue) return;
    setBusyAction(entryId ? `ack-${entryId}` : 'ack-all');
    try {
      await runtime.ackHandoff(selectedQueue.queue, entryId);
      onTriggerReward(entryId ? `Acknowledged ${entryId}` : `Acknowledged ${selectedQueue.queue}`, 20);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetention = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'ret-dry' : 'ret-apply');
    try {
      await runtime.runRetention(dryRun);
      onTriggerReward(dryRun ? 'PEL retention dry-run verified' : 'PEL retention trim applied', dryRun ? 15 : 40);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSupervise = async (serviceId: string, action: 'restart' | 'reconcile') => {
    setBusyAction(`sup-${serviceId}`);
    try {
      await runtime.superviseService(serviceId, action);
      onTriggerReward(`CloudBrain service reconciled: ${serviceId}`, 30);
    } finally {
      setBusyAction(null);
    }
  };

  const physiologicalLabel =
    ramRatio >= 0.9
      ? 'Critical — 8GB limit slowdown'
      : ramRatio > 0.72
        ? 'Elevated — heavy respiration'
        : ramRatio > 0.45
          ? 'Nominal — steady cadence'
          : 'Light — agile pulse';

  return (
    <>
      {activeDrawer && (
        <div
          aria-hidden="true"
          onClick={() => onSelectDrawer(null)}
          className="fixed inset-0 z-20 bg-[#020709]/45 transition-opacity duration-200 ease-out"
        />
      )}

      {/* ================= LEFT COLLAPSIBLE EDGE DRAWER (Respiration · Bifrost · Studio) ================= */}
      <aside
        aria-label="System Governance and Studio Drawer"
        aria-hidden={!isLeftOpen}
        className={`fixed top-14 bottom-0 left-0 z-30 w-full sm:w-[460px] lg:w-[510px] bg-[#051014]/95 border-r border-emerald-500/20 shadow-[12px_0_40px_rgba(0,0,0,0.65)] flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isLeftOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-emerald-500/20 shrink-0">
          <div className="flex items-center gap-1 bg-[#03090B] border border-emerald-500/20 p-1 overflow-x-auto">
            {[
              { id: 'respiration' as const, label: 'Respiration', icon: Activity },
              { id: 'bifrost' as const, label: 'Bifrost', icon: ShieldCheck },
              { id: 'studio' as const, label: 'Studio', icon: SlidersHorizontal }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeDrawer === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectDrawer(tab.id)}
                  className={`px-2.5 py-1.5 min-h-[34px] text-xs font-mono font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ease-out ${
                    active
                      ? 'bg-emerald-500 text-[#03090B] font-semibold'
                      : 'text-slate-400 hover:text-emerald-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onSelectDrawer(null)}
            aria-label="Collapse left drawer"
            className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center border border-emerald-500/20 bg-[#041014] hover:border-cyan-400/60 text-slate-400 hover:text-white cursor-pointer transition-colors duration-150 ease-out"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs text-slate-200">
          {activeDrawer === 'respiration' && (
            <>
              <div className="space-y-3 pb-4 border-b border-emerald-500/20 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Memory Utilization</span>
                  <span className={`font-semibold ${ramRatio >= 0.9 ? 'text-rose-400' : 'text-emerald-50'}`}>
                    {(activeUsedRamMB / 1024).toFixed(2)} GB / {(capacityMB / 1024).toFixed(2)} GB ({ramPercent}%)
                  </span>
                </div>

                <div className="w-full h-2 bg-[#03090B] overflow-hidden border border-emerald-500/20">
                  <div
                    className={`h-full transition-all duration-300 ease-out ${
                      ramRatio >= 0.9
                        ? 'bg-rose-500'
                        : ramRatio > 0.72
                          ? 'bg-amber-500'
                          : 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                    }`}
                    style={{ width: `${ramPercent}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] text-slate-400">Respiration Cycle</div>
                    <div className="text-sm font-semibold text-cyan-300 mt-0.5">
                      {breatheDurationCss} · {breathsPerMinute} BPM
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Scarcity State</div>
                    <div
                      className={`text-xs font-semibold mt-1 ${
                        ramRatio >= 0.9
                          ? 'text-rose-400'
                          : ramRatio > 0.72
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                      }`}
                    >
                      {physiologicalLabel}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pb-4 border-b border-emerald-500/20 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-50 font-semibold">8GB Scarcity Respiration Simulator</span>
                  <span className="text-cyan-300">{(activeUsedRamMB / 1024).toFixed(2)} GB</span>
                </div>
                <input
                  type="range"
                  min={1024}
                  max={8150}
                  step={128}
                  value={activeUsedRamMB}
                  onChange={(e) => onSetSimulatedRamMB(Number(e.target.value))}
                  className="w-full h-1.5 accent-emerald-400 bg-[#091c21] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>1.0 GB (Fast)</span>
                  <span>4.9 GB (Nominal)</span>
                  <span>8.0 GB (Slow)</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: '1.8 GB · Agile', mb: 1800 },
                    { label: '4.89 GB · Nominal', mb: 4890 },
                    { label: '7.2 GB · Heavy', mb: 7200 },
                    { label: '7.98 GB · Critical', mb: 7980 }
                  ].map((preset) => (
                    <button
                      key={preset.mb}
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        onSetSimulatedRamMB(preset.mb);
                      }}
                      className="px-3 py-2 min-h-[36px] border border-emerald-500/20 bg-[#041014] hover:border-cyan-400/60 text-slate-200 text-[11px] text-left cursor-pointer transition-colors duration-150 ease-out"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      onSetSimulatedRamMB(null);
                      onTriggerReward('Synced to live SSE kernel memory', 10);
                    }}
                    className="text-[11px] text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                  >
                    {simulatedRamMB !== null ? 'Resume Live Telemetry' : 'Live SSE Sync Active'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playClick();
                        onToggleBreathe();
                      }}
                      className={`px-3 py-1.5 min-h-[36px] border text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        breatheModeActive
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-[#041014] text-slate-400'
                      }`}
                    >
                      {breatheModeActive ? 'Pause Breathe' : 'Resume Breathe'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playCommandExecute();
                        onReclaimRam();
                      }}
                      className="px-3 py-1.5 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 text-[#03090B] font-semibold text-[11px] whitespace-nowrap cursor-pointer"
                    >
                      Reclaim RAM
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2 tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-emerald-50 font-semibold">Live Host &amp; Cgroup Units</span>
                  <span className="text-[11px] text-slate-400">
                    CPU {Math.round(runtime.cloudBrain?.host.cpuUsagePercent ?? 24)}% · Epoch #{runtime.cloudBrain?.authorityEpoch ?? 1}
                  </span>
                </div>
                <div className="divide-y divide-emerald-500/15 border-t border-emerald-500/20">
                  {runtime.processes.slice(0, 6).map((proc) => (
                    <div key={proc.pid} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="text-emerald-50 truncate">{proc.name}</div>
                        <div className="text-[10px] text-slate-400">{proc.cgroup} · {proc.status}</div>
                      </div>
                      <span className="text-cyan-300 shrink-0">{proc.ramMB} MB</span>
                    </div>
                  ))}
                  {runtime.processes.length === 0 && (
                    <div className="py-2 text-[11px] text-slate-400">
                      Memcastle Redis {runtime.cloudBrain?.topology.redisMemcastleUsedMB ?? 412} MB · Storage {runtime.cloudBrain?.host.storageUsedPercent ?? 38}%
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeDrawer === 'bifrost' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1 bg-[#03090B] border border-emerald-500/20 p-1">
                <button
                  type="button"
                  onClick={() => setBifrostSubTab('gates')}
                  className={`flex-1 px-3 py-1.5 min-h-[34px] text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                    bifrostSubTab === 'gates'
                      ? 'bg-emerald-500 text-[#03090B] font-semibold'
                      : 'text-slate-400 hover:text-emerald-100'
                  }`}
                >
                  5-Gate Bifrost
                </button>
                <button
                  type="button"
                  onClick={() => setBifrostSubTab('glyphs')}
                  className={`flex-1 px-3 py-1.5 min-h-[34px] text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                    bifrostSubTab === 'glyphs'
                      ? 'bg-emerald-500 text-[#03090B] font-semibold'
                      : 'text-slate-400 hover:text-emerald-100'
                  }`}
                >
                  NUKG Glyphs &amp; Contracts
                </button>
              </div>

              {bifrostSubTab === 'gates' ? (
                <BifrostFiveGateConsole
                  compact
                  bifrost={cp?.bifrost ?? null}
                  onSetSeal={async (sealed) => {
                    await runtime.setBifrostSeal(sealed);
                    audioEngine.playBifrostSeal(sealed);
                    onTriggerReward(sealed ? 'Heimdall sealed Bifrost bridge' : 'Bifrost bridge opened', 25, true);
                  }}
                  onToggleGate={runtime.setBifrostGate}
                  onVerifyAllGates={async () => {
                    await runtime.verifyAllBifrostGates();
                    onTriggerReward('All 5 Heimdall gates verified', 30);
                  }}
                  onCross={async (realm, intent) => {
                    const res = await runtime.crossBifrost(realm, intent);
                    if (res.ok) onTriggerReward(`Bifrost crossing approved (${realm})`, 50);
                    return res;
                  }}
                />
              ) : (
                <NukgGlyphContractWorkbench
                  contracts={cp?.contracts ?? null}
                  telemetry={cp?.recentTelemetry ?? []}
                  onParseGlyph={runtime.parseGlyph}
                />
              )}
            </div>
          )}

          {activeDrawer === 'studio' && (
            <StudioTweaksAndAudit
              tweaks={tweaks}
              onUpdateTweaks={onUpdateTweaks}
              onResetTweaks={onResetTweaks}
              onTriggerPulse={(label, xp) => onTriggerReward(label, xp)}
            />
          )}
        </div>
      </aside>

      {/* ================= RIGHT COLLAPSIBLE EDGE DRAWER (Knights & CloudBrain Mesh) ================= */}
      <aside
        aria-label="Council and CloudBrain Drawer"
        aria-hidden={!isRightOpen}
        className={`fixed top-14 bottom-0 right-0 z-30 w-full sm:w-[460px] lg:w-[520px] bg-[#051014]/95 border-l border-emerald-500/20 shadow-[-12px_0_40px_rgba(0,0,0,0.65)] flex flex-col transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isRightOpen ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-emerald-500/20 shrink-0">
          <div className="flex items-center gap-1 bg-[#03090B] border border-emerald-500/20 p-1">
            <button
              type="button"
              onClick={() => onSelectDrawer('knights')}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-mono font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ease-out ${
                activeDrawer === 'knights'
                  ? 'bg-emerald-500 text-[#03090B] font-semibold'
                  : 'text-slate-400 hover:text-emerald-100'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Knights &amp; Sparks</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectDrawer('mesh')}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-mono font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ease-out ${
                activeDrawer === 'mesh'
                  ? 'bg-emerald-500 text-[#03090B] font-semibold'
                  : 'text-slate-400 hover:text-emerald-100'
              }`}
            >
              <Waypoints className="w-3.5 h-3.5" />
              <span>Mesh &amp; Stack</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectDrawer(null)}
            aria-label="Collapse right drawer"
            className="p-2 min-h-[36px] min-w-[36px] flex items-center justify-center border border-emerald-500/20 bg-[#041014] hover:border-cyan-400/60 text-slate-400 hover:text-white cursor-pointer transition-colors duration-150 ease-out"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs text-slate-200">
          {activeDrawer === 'knights' && (
            <PersonaBattleStations
              knights={runtime.cloudBrain?.knights ?? []}
              onSetStance={async (id, stance) => {
                await runtime.setKnightStance(id, stance);
                onTriggerReward(`Knight stance updated (${stance})`, 15);
              }}
              onDispatchTask={async (id, taskName) => {
                const res = await runtime.dispatchTask(id, taskName);
                onTriggerReward(`Dispatched task to ${id}`, res?.xpEarned ?? 45);
                return res;
              }}
            />
          )}

          {activeDrawer === 'mesh' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="text-[11px] text-slate-400 tabular-nums">
                  <span>Release {cp?.nativeRelease.releaseTag ?? 'v1.0.0-native'}</span>
                  <span className="mx-1.5 text-emerald-900">·</span>
                  <span>Stack {stackHealthy}/{stackTotal} Healthy</span>
                  <span className="mx-1.5 text-emerald-900">·</span>
                  <span>XPENDING {totalPending}</span>
                </div>

                <div className="flex items-center gap-1 bg-[#03090B] border border-emerald-500/20 p-1">
                  <button
                    type="button"
                    onClick={() => setMeshSubTab('queues')}
                    className={`flex-1 px-3 py-1.5 min-h-[34px] text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      meshSubTab === 'queues'
                        ? 'bg-emerald-500 text-[#03090B] font-semibold'
                        : 'text-slate-400 hover:text-emerald-100'
                    }`}
                  >
                    Mesh Queues ({totalPending})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMeshSubTab('stack')}
                    className={`flex-1 px-3 py-1.5 min-h-[34px] text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      meshSubTab === 'stack'
                        ? 'bg-emerald-500 text-[#03090B] font-semibold'
                        : 'text-slate-400 hover:text-emerald-100'
                    }`}
                  >
                    CloudBrain Stack ({stackHealthy}/{stackTotal})
                  </button>
                </div>
              </div>

              {meshSubTab === 'queues' ? (
                <div className="space-y-4 tabular-nums">
                  <div className="border border-emerald-500/20 divide-y divide-emerald-500/15">
                    {queues.map((q) => {
                      const isSelected = selectedQueue?.queue === q.queue;
                      return (
                        <button
                          key={q.queue}
                          type="button"
                          onClick={() => setSelectedQueueName(q.queue)}
                          className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors duration-150 ease-out ${
                            isSelected ? 'bg-[#092026]' : 'bg-[#041014] hover:bg-[#07191f]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-emerald-50 font-semibold truncate">{q.queue}</div>
                            <div className="text-[10px] text-slate-400">
                              {q.streamClass} · len {q.stream_length}/{q.maxLenTarget}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className={q.pending_count > 0 ? 'text-amber-300 font-semibold' : 'text-emerald-400'}>
                              {q.pending_count} pending
                            </div>
                            <div className="text-[10px] text-slate-400">{q.oldest_age_seconds}s oldest</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-emerald-500/20">
                    <div className="flex items-center justify-between">
                      <span className="text-emerald-50 font-semibold">Dispatch Symbollect Handoff</span>
                      <span className="text-[10px] text-cyan-300">{selectedQueue?.queue ?? selectedQueueName}</span>
                    </div>
                    <input
                      type="text"
                      value={handoffVerb}
                      onChange={(e) => setHandoffVerb(e.target.value)}
                      placeholder="Handoff verb (e.g. handoff.sync_context)"
                      className="w-full bg-[#03090B] border border-emerald-500/25 px-2.5 py-2 text-xs text-emerald-50 focus:outline-none focus:border-cyan-400"
                    />
                    <input
                      type="text"
                      value={handoffPayload}
                      onChange={(e) => setHandoffPayload(e.target.value)}
                      placeholder="Payload summary..."
                      className="w-full bg-[#03090B] border border-emerald-500/25 px-2.5 py-2 text-xs text-emerald-50 focus:outline-none focus:border-cyan-400"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleDispatchPacket()}
                        className="flex-1 px-3 py-2 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 text-[#03090B] font-semibold text-[11px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Packet</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleDispatchPacket('bypass_sentinel')}
                        className="px-3 py-2 min-h-[36px] border border-rose-600/70 bg-rose-950/60 hover:bg-rose-900 text-rose-200 text-[11px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Test Quarantine</span>
                      </button>
                    </div>
                  </div>

                  {selectedQueue && (
                    <div className="space-y-2 pt-2 border-t border-emerald-500/20">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-emerald-50 font-semibold">Recent Packets</span>
                        {selectedQueue.queue !== 'anya-quarantine' && selectedQueue.pending_count > 0 && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleAck()}
                            className="px-2.5 py-1 border border-emerald-500/50 bg-emerald-950/60 hover:bg-emerald-900 text-emerald-200 text-[10px] whitespace-nowrap cursor-pointer"
                          >
                            Ack Next
                          </button>
                        )}
                      </div>

                      {selectedQueue.recent_packets.length === 0 ? (
                        <div className="text-[11px] text-slate-400 py-2">No packets recorded in this stream.</div>
                      ) : (
                        <div className="divide-y divide-emerald-500/15 border border-emerald-500/20">
                          {selectedQueue.recent_packets.slice(0, 5).map((pkt) => (
                            <div key={pkt.entryId} className="p-2.5 bg-[#041014] space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-cyan-300 font-semibold truncate">{pkt.verb}</span>
                                <span className={pkt.quarantined ? 'text-rose-400' : pkt.acked ? 'text-emerald-400' : 'text-amber-300'}>
                                  {pkt.quarantined ? 'Quarantined' : pkt.acked ? 'Acked' : 'Pending'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-300">{pkt.payloadSummary}</div>
                              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                                <span>{pkt.entryId} · {pkt.compressedBytes}B/{pkt.rawBytes}B</span>
                                {!pkt.acked && (
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => void handleAck(pkt.entryId)}
                                    className="text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                                  >
                                    Ack Entry
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-emerald-500/20">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-emerald-50 font-semibold flex items-center gap-1.5">
                        <Trash2 className="w-3.5 h-3.5 text-amber-400" />
                        PEL-Guarded Retention
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRetention(true)}
                          className="px-2.5 py-1.5 border border-emerald-500/25 bg-[#041014] hover:border-cyan-400 text-slate-200 text-[10px] whitespace-nowrap cursor-pointer"
                        >
                          Dry Run
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleRetention(false)}
                          className="px-2.5 py-1.5 border border-amber-500/60 bg-amber-950/60 hover:bg-amber-900 text-amber-200 text-[10px] whitespace-nowrap cursor-pointer"
                        >
                          Apply Trim
                        </button>
                      </div>
                    </div>
                    {cp?.lastRetentionReport && (
                      <div className="text-[11px] text-slate-400">
                        Status {cp.lastRetentionReport.failClosedStatus} · Exported {cp.lastRetentionReport.totalExported} · Trimmed {cp.lastRetentionReport.totalTrimmed} · PEL Skipped {cp.lastRetentionReport.pelGuardedSkipped}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-emerald-500/15 border border-emerald-500/20 tabular-nums">
                  {(cp?.cloudBrainStack ?? []).map((svc) => (
                    <div key={svc.id} className="p-3 bg-[#041014] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-emerald-50 font-semibold">
                          <Database className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          <span className="truncate">{svc.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          v{svc.version} · {svc.endpoint} · {svc.latencyMs}ms · {svc.memoryMB} MB
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          {svc.status}
                        </span>
                        <button
                          type="button"
                          disabled={busyAction === `sup-${svc.id}`}
                          onClick={() => void handleSupervise(svc.id, 'reconcile')}
                          className="px-2.5 py-1.5 min-h-[32px] border border-emerald-500/25 bg-[#07191f] hover:border-cyan-400 text-slate-200 text-[10px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${busyAction === `sup-${svc.id}` ? 'animate-spin' : ''}`} />
                          <span>Reconcile</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
