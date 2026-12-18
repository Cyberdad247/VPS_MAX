import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  XCircle
} from 'lucide-react';
import type { BifrostGateId, BifrostStateSnapshot, BifrostTargetRealm } from '../../types/controlPlane';

interface BifrostFiveGateConsoleProps {
  bifrost: BifrostStateSnapshot | null;
  compact?: boolean;
  onSetSeal: (sealed: boolean) => Promise<void>;
  onToggleGate: (gateId: BifrostGateId, verified: boolean) => Promise<void>;
  onVerifyAllGates: () => Promise<void>;
  onCross: (
    realm: BifrostTargetRealm,
    intentSummary: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const REALM_OPTIONS: Array<{ id: BifrostTargetRealm; label: string; scope: string }> = [
  { id: 'universal-llm', label: 'Universal LLM', scope: 'Omni-Router 5-Gate' },
  { id: 'git-forge', label: 'Git Forge (Gitea)', scope: 'Self-Hosted MCP Bridge' },
  { id: 'worldmonitor', label: 'WorldMonitor', scope: 'MCP / OSINT Relay' },
  { id: 'gods-eye-view', label: "God's Eye View", scope: 'Sanitized Spatial Envelope' },
  { id: 'multivoice', label: 'Multivoice', scope: 'Scoped Persona Allowlist' }
];

export const BifrostFiveGateConsole: React.FC<BifrostFiveGateConsoleProps> = ({
  bifrost,
  compact = false,
  onSetSeal,
  onToggleGate,
  onVerifyAllGates,
  onCross
}) => {
  const [selectedRealm, setSelectedRealm] = useState<BifrostTargetRealm>(
    bifrost?.activeRealm || 'universal-llm'
  );
  const [intentSummary, setIntentSummary] = useState<string>('Read-only governed realm synchronization');
  const [crossingBusy, setCrossingBusy] = useState<boolean>(false);
  const [probeBusy, setProbeBusy] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!bifrost) {
    return (
      <div className="p-4 border border-slate-800 bg-[#070a12] text-xs text-slate-400 font-mono">
        Connecting to Sir Hermes &amp; Sir Heimdall Bifrost operator state...
      </div>
    );
  }

  const verifiedCount = bifrost.gates.filter((g) => g.verified).length;
  const canCross = !bifrost.sealed && verifiedCount === bifrost.gates.length;

  const handleCross = async () => {
    setCrossingBusy(true);
    setFeedback(null);
    try {
      const res = await onCross(selectedRealm, intentSummary.trim() || `Governed crossing to ${selectedRealm}`);
      if (res.ok) {
        setFeedback({ ok: true, text: `Crossing approved and receipted for ${selectedRealm}.` });
      } else {
        setFeedback({ ok: false, text: res.error || 'Crossing denied by Sir Heimdall.' });
      }
    } finally {
      setCrossingBusy(false);
    }
  };

  const handleProbe = async () => {
    setProbeBusy(true);
    setFeedback(null);
    try {
      const resp = await fetch(`/api/bifrost/probe/${encodeURIComponent(selectedRealm)}`, {
        cache: 'no-store'
      });
      const data = await resp.json();
      setFeedback({
        ok: Boolean(data.reachable),
        text: data.detail || (data.reachable ? `${selectedRealm} reachable (${data.latencyMs}ms)` : `${selectedRealm} unreachable`)
      });
    } catch {
      setFeedback({ ok: false, text: `Probe error contacting /api/bifrost/probe/${selectedRealm}` });
    } finally {
      setProbeBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 font-mono text-xs text-slate-200">
      {/* Header & Global Bridge Seal */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-white font-semibold">
            {bifrost.sealed ? (
              <Lock className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>Hermes + Heimdall 5-Gate Bifrost</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            <span>Status: {bifrost.sealed ? 'SEALED (Fail-Closed)' : 'OPEN'}</span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span>Gates verified: {verifiedCount}/5</span>
            <span className="mx-1.5 text-slate-600">·</span>
            <span>Universal LLM {bifrost.universalBridgeReady ? 'Guarded' : 'Blocked'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onVerifyAllGates()}
            className="px-3 py-1.5 min-h-[34px] border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Verify All Gates
          </button>
          <button
            type="button"
            onClick={() => void onSetSeal(!bifrost.sealed)}
            className={`px-3 py-1.5 min-h-[34px] border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              bifrost.sealed
                ? 'border-emerald-600 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-200'
                : 'border-rose-600 bg-rose-950/70 hover:bg-rose-900 text-rose-200'
            }`}
          >
            {bifrost.sealed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{bifrost.sealed ? 'Open Bridge' : 'Seal Bridge'}</span>
          </button>
        </div>
      </div>

      {/* Sir Heimdall 5-Gate Matrix */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-5' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'}`}>
        {bifrost.gates.map((gate) => (
          <button
            key={gate.id}
            type="button"
            onClick={() => void onToggleGate(gate.id, !gate.verified)}
            className={`text-left p-2.5 border transition-colors cursor-pointer ${
              gate.verified
                ? 'border-emerald-700/60 bg-[#07120e] hover:border-emerald-500'
                : 'border-rose-700/70 bg-[#17090d] hover:border-rose-500'
            }`}
            title={`Click to toggle ${gate.label} gate verification (fail-closed test)`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-semibold text-white text-[11px]">{gate.label}</span>
              {gate.verified ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
            </div>
            <div className={`text-[10px] mt-1 font-medium ${gate.verified ? 'text-emerald-400' : 'text-rose-400'}`}>
              {gate.verified ? 'Verified' : 'Blocked'}
            </div>
            {!compact && <p className="text-[10px] text-slate-400 mt-1 leading-snug line-clamp-2">{gate.detail}</p>}
          </button>
        ))}
      </div>

      {/* Sir Hermes Route Composer & Crossing Execution */}
      <div className="p-3 border border-slate-800 bg-[#060911] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#d4af37]">Sir Hermes Route Target</span>
          <div className="flex flex-wrap items-center gap-1">
            {REALM_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedRealm(opt.id)}
                className={`px-2.5 py-1 min-h-[30px] text-[11px] border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedRealm === opt.id
                    ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#f5df8c] font-semibold'
                    : 'border-slate-800 bg-[#090d18] text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={intentSummary}
            onChange={(e) => setIntentSummary(e.target.value)}
            placeholder="Describe crossing intent (bound to Hermes route)..."
            className="flex-1 min-w-0 bg-[#03050a] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#d4af37] min-h-[36px]"
          />
          <button
            type="button"
            disabled={probeBusy}
            onClick={() => void handleProbe()}
            className="px-3 py-1.5 min-h-[36px] border border-cyan-500/40 bg-[#041016] hover:border-cyan-300 text-cyan-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{probeBusy ? 'Probing...' : 'Probe'}</span>
          </button>
          <button
            type="button"
            disabled={crossingBusy}
            onClick={() => void handleCross()}
            className={`px-3.5 py-1.5 min-h-[36px] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              canCross
                ? 'bg-[#d4af37] hover:bg-amber-400 text-black'
                : 'bg-rose-950/80 hover:bg-rose-900 border border-rose-500/60 text-rose-200'
            }`}
          >
            {canCross ? <ArrowRight className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            <span>{crossingBusy ? 'Checking...' : canCross ? 'Authorize Crossing' : 'Test Fail-Closed'}</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`px-2.5 py-1.5 border text-[11px] ${
              feedback.ok
                ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                : 'border-rose-700/70 bg-rose-950/50 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Recent Crossing Receipts */}
      {bifrost.recentCrossings.length > 0 && (
        <div className="border-t border-slate-800 pt-2 space-y-1.5">
          <div className="text-[11px] text-slate-400">Recent Bifrost Crossing Receipts</div>
          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {bifrost.recentCrossings.slice(0, compact ? 4 : 8).map((rcpt) => (
              <div
                key={rcpt.id}
                className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-[#060911] border border-slate-800/90 text-[11px] tabular-nums"
              >
                <div className="min-w-0 flex-1">
                  <span className={rcpt.verdict === 'APPROVED' ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                    {rcpt.verdict}
                  </span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-white">{rcpt.realm}</span>
                  {rcpt.providerId && (
                    <>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="text-cyan-300">{rcpt.providerId}</span>
                    </>
                  )}
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-slate-400 truncate">{rcpt.reason}</span>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">{rcpt.digest.slice(0, 18)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
