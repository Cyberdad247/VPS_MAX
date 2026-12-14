import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Waypoints
} from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { BifrostFiveGateConsole } from '../controlplane/BifrostFiveGateConsole';
import { NukgGlyphContractWorkbench } from '../controlplane/NukgGlyphContractWorkbench';

type ControlPlaneTab = 'mesh' | 'stack' | 'bifrost' | 'contracts';

export const CloudBrainControlPlanePanel: React.FC = () => {
  const runtime = useCamelotRuntime();
  const cp = runtime.controlPlane;

  const [activeTab, setActiveTab] = useState<ControlPlaneTab>('mesh');
  const [selectedQueueName, setSelectedQueueName] = useState<string>('anya-omega');
  const [handoffVerb, setHandoffVerb] = useState<string>('handoff.sync_context');
  const [handoffPayload, setHandoffPayload] = useState<string>('Symbollect v1 state checkpoint for L4 VFS');
  const [busyAction, setBusyAction] = useState<string | null>(null);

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
    } finally {
      setBusyAction(null);
    }
  };

  const handleAck = async (entryId?: string) => {
    if (!selectedQueue) return;
    setBusyAction(entryId ? `ack-${entryId}` : 'ack-all');
    try {
      await runtime.ackHandoff(selectedQueue.queue, entryId);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetention = async (dryRun: boolean) => {
    setBusyAction(dryRun ? 'ret-dry' : 'ret-apply');
    try {
      await runtime.runRetention(dryRun);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSupervise = async (serviceId: string, action: 'restart' | 'reconcile') => {
    setBusyAction(`sup-${serviceId}`);
    try {
      await runtime.superviseService(serviceId, action);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section
      aria-label="Camelot-VPS v3 Control Plane"
      className="bg-[#060912] border border-slate-800 rounded-xl p-3.5 font-mono text-xs text-slate-200 flex flex-col gap-3"
    >
      {/* Top Bar: Title, Summary Metadata & Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
            <Waypoints className="w-4 h-4 text-[#d4af37]" />
            <span>Camelot-VPS Control Plane</span>
          </h2>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            <span>Release {cp?.nativeRelease.releaseTag ?? 'v1.0.0-native'} ({cp?.nativeRelease.releaseId ?? '69afdb0f'})</span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span>Stack {stackHealthy}/{stackTotal} Healthy</span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span>XPENDING {totalPending}</span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span className={cp?.bifrost.sealed ? 'text-rose-400 font-semibold' : 'text-emerald-400'}>
              Bifrost {cp?.bifrost.sealed ? 'Sealed' : 'Open'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-[#03050a] border border-slate-800 p-1">
          {[
            { id: 'mesh', label: 'Mesh Queues' },
            { id: 'stack', label: 'CloudBrain Stack' },
            { id: 'bifrost', label: '5-Gate Bifrost' },
            { id: 'contracts', label: 'Glyphs & Contracts' }
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as ControlPlaneTab)}
                className={`px-3 py-1.5 min-h-[32px] text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#d4af37] text-black font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MESH HANDOFF QUEUES (XPENDING, SYMBOLLECT V1 & RETENTION) */}
      {activeTab === 'mesh' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* Left: Queue Selector & Retention Actions */}
          <div className="xl:col-span-5 flex flex-col gap-2.5">
            <div className="border border-slate-800 bg-[#04070e] divide-y divide-slate-800/80">
              {queues.map((q) => {
                const isSelected = selectedQueue?.queue === q.queue;
                return (
                  <button
                    key={q.queue}
                    type="button"
                    onClick={() => setSelectedQueueName(q.queue)}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#10182a] text-white' : 'hover:bg-[#090e1a] text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{q.stream}</div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {q.streamClass} · MAXLEN {q.maxLenTarget.toLocaleString()} · len {q.stream_length}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div
                        className={`font-bold ${
                          q.queue === 'anya-quarantine' && q.pending_count > 0
                            ? 'text-rose-400'
                            : q.pending_count > 0
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {q.pending_count} pending
                      </div>
                      <div className="text-[10px] text-slate-500">{q.oldest_age_seconds}s oldest</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Retention Policy Controls */}
            <div className="p-3 border border-slate-800 bg-[#04070e] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">Stream Retention Policy</span>
                <span className="text-[10px] text-emerald-400">PEL-Guarded · Export-Before-Trim</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRetention(true)}
                  className="flex-1 px-3 py-1.5 min-h-[34px] border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer"
                >
                  {busyAction === 'ret-dry' ? 'Scanning...' : 'Dry-Run Trim'}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRetention(false)}
                  className="flex-1 px-3 py-1.5 min-h-[34px] border border-[#d4af37]/60 bg-[#d4af37]/15 hover:bg-[#d4af37]/25 text-[#f5df8c] text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{busyAction === 'ret-apply' ? 'Trimming...' : 'Apply Trim'}</span>
                </button>
              </div>
              {cp?.lastRetentionReport && (
                <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-800 tabular-nums">
                  <span>{cp.lastRetentionReport.dryRun ? 'Dry-Run' : 'Applied'}</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span>Trimmed: {cp.lastRetentionReport.totalTrimmed}</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span>Exported: {cp.lastRetentionReport.totalExported}</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-emerald-400">PEL Protected: {cp.lastRetentionReport.pelGuardedSkipped}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Selected Queue XPENDING Details, Symbollect Dispatch & Ack */}
          <div className="xl:col-span-7 flex flex-col gap-2.5">
            {selectedQueue && (
              <div className="p-3 border border-slate-800 bg-[#04070e] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                  <div>
                    <div className="text-white font-semibold">{selectedQueue.stream}</div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      group: {selectedQueue.group} · stream_length: {selectedQueue.stream_length} · pending_count:{' '}
                      {selectedQueue.pending_count} · oldest: {selectedQueue.oldest_entry_id || 'none'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null || selectedQueue.pending_count === 0}
                    onClick={() => void handleAck()}
                    className="px-3 py-1.5 min-h-[32px] border border-emerald-600/60 bg-emerald-950/60 hover:bg-emerald-900 text-emerald-200 text-[11px] font-semibold disabled:opacity-40 whitespace-nowrap transition-colors cursor-pointer"
                    title="Drain consumer-group pending entries via idempotent _broker_ack()"
                  >
                    {busyAction === 'ack-all' ? 'Acking...' : 'Acknowledge Pending'}
                  </button>
                </div>

                {/* Symbollect v1 Handoff Composer */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={handoffVerb}
                    onChange={(e) => setHandoffVerb(e.target.value)}
                    placeholder="Handoff verb..."
                    className="sm:col-span-4 bg-[#020409] border border-slate-700 px-2.5 py-1.5 text-[11px] text-cyan-200 focus:outline-none focus:border-[#d4af37] min-h-[34px]"
                  />
                  <input
                    type="text"
                    value={handoffPayload}
                    onChange={(e) => setHandoffPayload(e.target.value)}
                    placeholder="Symbollect v1 handoff summary..."
                    className="sm:col-span-5 bg-[#020409] border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-[#d4af37] min-h-[34px]"
                  />
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDispatchPacket()}
                    className="sm:col-span-3 px-2.5 py-1.5 min-h-[34px] bg-[#d4af37] hover:bg-amber-400 text-black font-semibold text-[11px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    <span>Send Handoff</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>Anya Omega blocks authority verbs and routes violations to anya-quarantine.</span>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDispatchPacket('bypass_sentinel')}
                    className="text-rose-300 hover:text-rose-200 underline whitespace-nowrap ml-2 cursor-pointer"
                  >
                    Test Quarantine Policy
                  </button>
                </div>

                {/* Queue Packets List */}
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 pt-1 border-t border-slate-800/80">
                  {selectedQueue.recent_packets.length === 0 ? (
                    <div className="text-[11px] text-slate-500 py-3">
                      Queue is drained — zero pending entries in {selectedQueue.stream}.
                    </div>
                  ) : (
                    selectedQueue.recent_packets.map((pkt) => (
                      <div
                        key={pkt.entryId}
                        className="p-2 border border-slate-800/80 bg-[#020409] flex flex-wrap items-center justify-between gap-2 text-[10px] tabular-nums"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {pkt.quarantined ? (
                              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            ) : (
                              <CheckCircle2
                                className={`w-3.5 h-3.5 shrink-0 ${pkt.acked ? 'text-emerald-400' : 'text-amber-300'}`}
                              />
                            )}
                            <span className="font-semibold text-white">{pkt.verb}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-400">
                              {pkt.fromKnight} → {pkt.toKnight}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="text-cyan-300">
                              {pkt.compressedBytes}B/{pkt.rawBytes}B
                            </span>
                          </div>
                          <div className="text-slate-400 truncate mt-0.5">
                            {pkt.quarantineReason || pkt.payloadSummary}
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          <span className={pkt.acked ? 'text-emerald-400' : pkt.quarantined ? 'text-rose-400' : 'text-amber-300'}>
                            {pkt.acked ? 'ACKED' : pkt.quarantined ? 'HELD' : 'PENDING'}
                          </span>
                          {!pkt.acked && (
                            <button
                              type="button"
                              onClick={() => void handleAck(pkt.entryId)}
                              className="px-2 py-0.5 border border-slate-700 hover:border-emerald-500 text-slate-200 hover:text-emerald-300 cursor-pointer"
                            >
                              Ack
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: CLOUDBRAIN STACK & NATIVE SUPERVISION */}
      {activeTab === 'stack' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 border border-slate-800 bg-[#04070e]">
            <div className="text-[11px] text-slate-300 tabular-nums">
              <Database className="w-3.5 h-3.5 text-[#d4af37] inline mr-1.5" />
              <span>Native Hub Selfcheck: </span>
              <strong className="text-emerald-400">{cp?.nativeRelease.selfcheckStatus ?? 'PASS'}</strong>
              <span className="mx-1.5 text-slate-600">·</span>
              <span>
                Systemd Units {cp?.nativeRelease.systemdUnitsHealthy ?? 12}/{cp?.nativeRelease.systemdUnitsTotal ?? 12}
              </span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="text-slate-400">Origin: {cp?.nativeRelease.deployedFrom ?? 'Cybertronia'}</span>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSupervise('all', 'reconcile')}
              className="px-3 py-1.5 min-h-[32px] bg-[#d4af37] hover:bg-amber-400 text-black font-semibold text-[11px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sup-all' ? 'animate-spin' : ''}`} />
              <span>Reconcile Stack</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-800 bg-[#04070e]">
            <table className="w-full text-left border-collapse text-[11px] tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 px-3 font-medium">Component</th>
                  <th className="py-2 px-3 font-medium">Version</th>
                  <th className="py-2 px-3 font-medium">Endpoint</th>
                  <th className="py-2 px-3 font-medium text-right">Latency</th>
                  <th className="py-2 px-3 font-medium text-right">RAM</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {(cp?.cloudBrainStack ?? []).map((srv) => (
                  <tr key={srv.id} className="hover:bg-[#0a0f1c]">
                    <td className="py-2 px-3">
                      <div className="text-white font-semibold">{srv.name}</div>
                      <div className="text-[10px] text-slate-500">{srv.role}</div>
                    </td>
                    <td className="py-2 px-3 text-slate-300">{srv.version}</td>
                    <td className="py-2 px-3 text-cyan-300">{srv.endpoint}</td>
                    <td className="py-2 px-3 text-right text-slate-200">{srv.latencyMs.toFixed(1)} ms</td>
                    <td className="py-2 px-3 text-right text-slate-200">{srv.memoryMB} MB</td>
                    <td className="py-2 px-3">
                      <span className={srv.status === 'HEALTHY' ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
                        {srv.status}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleSupervise(srv.id, 'restart')}
                        className="px-2.5 py-1 border border-slate-700 hover:border-cyan-400 text-slate-200 hover:text-cyan-300 text-[10px] cursor-pointer"
                      >
                        {busyAction === `sup-${srv.id}` ? 'Working...' : 'Restart'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: HERMES + HEIMDALL 5-GATE BIFROST */}
      {activeTab === 'bifrost' && (
        <BifrostFiveGateConsole
          bifrost={cp?.bifrost ?? null}
          onSetSeal={runtime.setBifrostSeal}
          onToggleGate={runtime.setBifrostGate}
          onVerifyAllGates={runtime.verifyAllBifrostGates}
          onCross={runtime.crossBifrost}
        />
      )}

      {/* TAB 4: NUKG GLYPHS & CONTRACT REGISTRY */}
      {activeTab === 'contracts' && (
        <NukgGlyphContractWorkbench
          contracts={cp?.contracts ?? null}
          telemetry={cp?.recentTelemetry ?? []}
          onParseGlyph={runtime.parseGlyph}
        />
      )}
    </section>
  );
};
