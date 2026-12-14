import React, { useState } from 'react';
import { Bot, Play, Shield, ShieldBan, ShieldCheck, Sparkles, Volume2, X, Zap } from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import type { KnightStance, PersonaKnight } from '../../types/cloudBrain';
import type { CognitionCeiling } from '../../types/controlPlane';

interface PersonaBattleStationsProps {
  knights: PersonaKnight[];
  onSetStance: (knightId: string, stance: KnightStance) => Promise<void>;
  onDispatchTask: (knightId: string, taskName: string) => Promise<unknown>;
}

const DEFAULT_MISSIONS: Record<string, string> = {
  anya_omega: 'Run Triple-QFT L7 Leakage Purge',
  merlin_omega: 'Re-score Split-Brain DAG Topology',
  sir_codex: 'Compile WASI 1.58b Ternary Kernel',
  lady_mnemosyne: 'Seal viking://L0-L2 VFS Snapshot',
  sir_boris: 'Verify 44/44 Z3 Safety Invariants'
};

export const PersonaBattleStations: React.FC<PersonaBattleStationsProps> = ({
  knights,
  onSetStance,
  onDispatchTask
}) => {
  const runtime = useCamelotRuntime();
  const admissions = runtime.controlPlane?.knightAdmissions ?? [];
  const activeSparks = runtime.controlPlane?.activeSparks ?? [];

  const [selectedId, setSelectedId] = useState<string>(knights[0]?.id || 'sir_codex');
  const [customTask, setCustomTask] = useState<string>('');
  const [activeQuip, setActiveQuip] = useState<string | null>(null);
  const [busyKnightId, setBusyKnightId] = useState<string | null>(null);

  // Spark Compiler inline drawer state
  const [showSparkDrawer, setShowSparkDrawer] = useState<boolean>(false);
  const [sparkCeiling, setSparkCeiling] = useState<CognitionCeiling>('L2');
  const [sparkBudget, setSparkBudget] = useState<number>(4096);
  const [sparkBusy, setSparkBusy] = useState<boolean>(false);
  const [sparkNotice, setSparkNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedKnight = knights.find((k) => k.id === selectedId) || knights[0];
  const selectedAdmission = admissions.find((a) => a.knightId === selectedKnight?.id) || null;

  const handleVoiceQuip = (knight: PersonaKnight) => {
    setActiveQuip(`${knight.glyph} ${knight.name}: "${knight.quip}"`);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(knight.quip);
        utter.rate = 1.04;
        utter.pitch = knight.id.includes('anya') || knight.id.includes('mnemosyne') ? 1.12 : 0.92;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech restriction in headless/muted environments
      }
    }
    setTimeout(() => {
      setActiveQuip((curr) => (curr?.includes(knight.name) ? null : curr));
    }, 5500);
  };

  const handleDispatch = async (knight: PersonaKnight) => {
    const taskName = customTask.trim() || DEFAULT_MISSIONS[knight.id] || 'Execute Autonomous Stratum Cycle';
    setBusyKnightId(knight.id);
    try {
      await onDispatchTask(knight.id, taskName);
      setCustomTask('');
    } finally {
      setBusyKnightId(null);
    }
  };

  const handleCompileSpark = async () => {
    if (!selectedKnight) return;
    setSparkBusy(true);
    setSparkNotice(null);
    try {
      const taskRef = customTask.trim() || DEFAULT_MISSIONS[selectedKnight.id] || 'Bounded Control-Plane Task';
      const res = await runtime.compileSpark({
        knightId: selectedKnight.id,
        questRef: 'QST-02',
        taskRef,
        tokenBudget: sparkBudget,
        cognitionCeiling: sparkCeiling
      });
      if (res.ok && res.spark) {
        setSparkNotice({
          ok: true,
          text: `Signed ${res.spark.object_id} (${res.spark.integrity.digest.slice(0, 18)}...)`
        });
      } else {
        setSparkNotice({ ok: false, text: res.error || 'Spark compile denied.' });
      }
    } finally {
      setSparkBusy(false);
    }
  };

  return (
    <div className="hud-panel hud-panel-purple hud-depth-2 rounded-xl p-3 flex flex-col gap-2.5 font-mono text-[10px]">
      <div className="flex items-center justify-between border-b border-purple-500/30 pb-1.5 gap-2">
        <div>
          <h3 className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-[#d4af37]" />
            PERSONA BATTLE STATIONS
          </h3>
          <span className="text-[9px] text-slate-400">5-KNIGHT COUNCIL · REGISTRY &amp; SPARKS</span>
        </div>
        {selectedKnight && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowSparkDrawer((v) => !v);
                setSparkNotice(null);
              }}
              className={`px-2 py-1 min-h-[28px] border flex items-center gap-1 transition-all cursor-pointer ${
                showSparkDrawer
                  ? 'bg-[#d4af37] border-[#d4af37] text-black font-bold'
                  : 'bg-[#121629] hover:bg-[#1a203b] border-[#d4af37]/50 text-[#f5df8c]'
              }`}
              title="Compile short-lived signed camelot-spark/1 context envelope"
            >
              <Sparkles className="w-3 h-3" />
              <span>SPARK</span>
            </button>
            <button
              type="button"
              onClick={() => handleVoiceQuip(selectedKnight)}
              className="px-2 py-1 min-h-[28px] bg-[#1a0d2e] hover:bg-purple-900 border border-purple-400/50 text-purple-200 flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
              title="Hear live persona briefing quip"
            >
              <Volume2 className="w-3 h-3 text-[#d4af37]" />
              <span>QUIP</span>
            </button>
          </div>
        )}
      </div>

      {/* Live Voice Quip Transmission Banner */}
      {activeQuip && (
        <div className="p-2 bg-[#120720] border border-[#d4af37]/50 text-[#f5df8c] text-[10px] leading-snug">
          {activeQuip}
        </div>
      )}

      {/* Knight Roster Cards with v3 Knight Registry Admission Metadata */}
      <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
        {knights.map((k) => {
          const isSelected = selectedKnight?.id === k.id;
          const xpPct = Math.min(100, Math.round((k.xp / Math.max(k.nextLevelXp, 1)) * 100));
          const adm = admissions.find((a) => a.knightId === k.id);

          return (
            <div
              key={k.id}
              onClick={() => setSelectedId(k.id)}
              className={`p-2 border transition-all cursor-pointer ${
                adm?.revoked
                  ? 'bg-[#1a090d] border-rose-700/70'
                  : isSelected
                  ? 'bg-[#121629] border-cyan-400 shadow-[0_0_12px_rgba(0,229,255,0.2)]'
                  : 'bg-[#060913] border-[#2a2a35] hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm shrink-0">{k.glyph}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-white truncate">{k.name}</span>
                      <span className="text-[9px] text-[#d4af37] font-bold tabular-nums">LV.{k.level}</span>
                    </div>
                    <span className="text-[8.5px] text-slate-400 block truncate tabular-nums">
                      {k.layer} · {k.vramMB}MB
                      {adm && (
                        <>
                          {' '}
                          · {adm.maxRiskTier}/{adm.maxCognitionCeiling} ·{' '}
                          <span className={adm.revoked ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                            {adm.revoked ? 'REVOKED' : 'ADMITTED'}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Stance Selector */}
                <div className="flex items-center border border-[#2a2a35] bg-black shrink-0">
                  {(['DEFENSIVE', 'AUTONOMOUS', 'OVERCLOCK'] as KnightStance[]).map((st) => {
                    const active = k.stance === st;
                    const shortLabel = st === 'DEFENSIVE' ? 'DEF' : st === 'AUTONOMOUS' ? 'AUTO' : 'OC';
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onSetStance(k.id, st);
                        }}
                        className={`px-1.5 py-0.5 text-[8px] font-bold transition-colors min-h-[24px] cursor-pointer ${
                          active
                            ? st === 'OVERCLOCK'
                              ? 'bg-rose-600 text-white'
                              : st === 'DEFENSIVE'
                              ? 'bg-emerald-600 text-black'
                              : 'bg-cyan-500 text-black'
                            : 'text-slate-500 hover:text-slate-200'
                        }`}
                        title={`Switch ${k.name} to ${st} stance`}
                      >
                        {shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* XP Bar */}
              <div className="mt-1.5 flex items-center gap-2 tabular-nums">
                <div className="flex-1 h-1 bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#d4af37] to-cyan-400 transition-all duration-300"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <span className="text-[8px] text-slate-400 shrink-0">
                  {k.xp}/{k.nextLevelXp} XP
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline v3 Knight Registry & Spark Context Compiler Drawer */}
      {showSparkDrawer && selectedKnight && (
        <div className="p-2.5 border border-[#d4af37]/50 bg-[#050811] space-y-2">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-bold text-[#d4af37] text-[10px]">
              Context Compiler · {selectedKnight.name}
            </span>
            <button
              type="button"
              onClick={() => setShowSparkDrawer(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Close Spark Compiler"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {selectedAdmission && (
            <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400 tabular-nums">
              <span className="truncate">
                Pkg: <strong className="text-slate-200">{selectedAdmission.packageId}</strong> · Limit{' '}
                <strong className="text-cyan-300">{selectedAdmission.maxCognitionCeiling}</strong>
              </span>
              <button
                type="button"
                onClick={() => void runtime.toggleKnightRevocation(selectedKnight.id, !selectedAdmission.revoked)}
                className={`px-2 py-0.5 border text-[9px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                  selectedAdmission.revoked
                    ? 'border-emerald-600/60 bg-emerald-950/60 text-emerald-300'
                    : 'border-rose-600/60 bg-rose-950/60 text-rose-300'
                }`}
              >
                {selectedAdmission.revoked ? (
                  <>
                    <ShieldCheck className="w-3 h-3" />
                    <span>Reinstate</span>
                  </>
                ) : (
                  <>
                    <ShieldBan className="w-3 h-3" />
                    <span>Revoke</span>
                  </>
                )}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <label className="text-[9px] text-slate-400 flex flex-col gap-0.5">
              <span>Cognition Ceiling</span>
              <select
                value={sparkCeiling}
                onChange={(e) => setSparkCeiling(e.target.value as CognitionCeiling)}
                className="bg-[#020409] border border-slate-700 px-1.5 py-1 text-[10px] text-white"
              >
                {(['L1', 'L2', 'L3', 'L4'] as CognitionCeiling[]).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[9px] text-slate-400 flex flex-col gap-0.5">
              <span>Token Budget</span>
              <input
                type="number"
                min={512}
                max={32768}
                step={512}
                value={sparkBudget}
                onChange={(e) => setSparkBudget(Number(e.target.value))}
                className="bg-[#020409] border border-slate-700 px-1.5 py-1 text-[10px] text-cyan-200 tabular-nums"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={sparkBusy}
            onClick={() => void handleCompileSpark()}
            className="w-full py-1.5 bg-[#d4af37] hover:bg-amber-400 text-black font-bold text-[10px] transition-colors cursor-pointer"
          >
            {sparkBusy ? 'Signing Ed25519 Spark...' : 'Compile Signed Spark (camelot-spark/1)'}
          </button>

          {sparkNotice && (
            <div
              className={`p-1.5 border text-[9px] ${
                sparkNotice.ok
                  ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-300'
                  : 'border-rose-700/70 bg-rose-950/50 text-rose-300'
              }`}
            >
              {sparkNotice.text}
            </div>
          )}

          {/* Active Compiled Sparks */}
          {activeSparks.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-800 max-h-28 overflow-y-auto">
              {activeSparks.slice(0, 4).map((sp) => (
                <div
                  key={sp.object_id}
                  className="flex items-center justify-between gap-1.5 p-1.5 bg-[#03050a] border border-slate-800 text-[9px] tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="text-slate-200 truncate font-semibold">{sp.object_id}</div>
                    <div className="text-slate-500 truncate">
                      {sp.cognition_ceiling} · {sp.token_budget} tok · {sp.lifecycle} · {sp.authority_semantics}
                    </div>
                  </div>
                  {sp.lifecycle === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => void runtime.revokeSpark(sp.object_id)}
                      className="px-1.5 py-0.5 border border-rose-700/60 text-rose-300 hover:bg-rose-950 shrink-0 cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Direct Dispatch Form for Selected Knight */}
      {selectedKnight && (
        <div className="pt-1 border-t border-[#2a2a35] flex items-center gap-1.5">
          <input
            type="text"
            value={customTask}
            onChange={(e) => setCustomTask(e.target.value)}
            placeholder={DEFAULT_MISSIONS[selectedKnight.id] || 'Assign task...'}
            className="flex-1 min-w-0 bg-[#03050a] border border-cyan-900/60 px-2 py-1.5 text-[10px] text-cyan-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 min-h-[34px]"
          />
          <button
            type="button"
            disabled={busyKnightId === selectedKnight.id}
            onClick={() => void handleDispatch(selectedKnight)}
            className="px-2.5 py-1.5 min-h-[34px] bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-bold text-[10px] flex items-center gap-1 transition-all active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
          >
            {selectedKnight.stance === 'OVERCLOCK' ? (
              <Zap className="w-3 h-3 fill-black" />
            ) : selectedKnight.stance === 'DEFENSIVE' ? (
              <Shield className="w-3 h-3" />
            ) : (
              <Play className="w-3 h-3 fill-black" />
            )}
            <span>ACTUATE</span>
          </button>
        </div>
      )}
    </div>
  );
};
