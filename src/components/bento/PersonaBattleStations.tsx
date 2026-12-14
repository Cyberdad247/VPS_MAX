import React, { useState } from 'react';
import { Bot, Play, Shield, Sparkles, Volume2, Zap } from 'lucide-react';
import type { KnightStance, PersonaKnight } from '../../types/cloudBrain';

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
  const [selectedId, setSelectedId] = useState<string>(knights[0]?.id || 'sir_codex');
  const [customTask, setCustomTask] = useState<string>('');
  const [activeQuip, setActiveQuip] = useState<string | null>(null);
  const [busyKnightId, setBusyKnightId] = useState<string | null>(null);

  const selectedKnight = knights.find((k) => k.id === selectedId) || knights[0];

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

  return (
    <div className="hud-panel hud-panel-purple hud-depth-2 rounded-xl p-3 flex flex-col gap-2.5 font-mono text-[10px]">
      <div className="flex items-center justify-between border-b border-purple-500/30 pb-1.5">
        <div>
          <h3 className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-[#d4af37]" />
            PERSONA BATTLE STATIONS
          </h3>
          <span className="text-[9px] text-slate-400">5-KNIGHT COUNCIL · STANCES & XP</span>
        </div>
        {selectedKnight && (
          <button
            type="button"
            onClick={() => handleVoiceQuip(selectedKnight)}
            className="px-2 py-1 min-h-[28px] bg-[#1a0d2e] hover:bg-purple-900 border border-purple-400/50 text-purple-200 flex items-center gap-1 transition-all active:scale-95"
            title="Hear live persona briefing quip"
          >
            <Volume2 className="w-3 h-3 text-[#d4af37]" />
            <span>QUIP</span>
          </button>
        )}
      </div>

      {/* Live Voice Quip Transmission Banner */}
      {activeQuip && (
        <div className="p-2 bg-[#120720] border border-[#d4af37]/50 text-[#f5df8c] text-[10px] leading-snug animate-pulse">
          {activeQuip}
        </div>
      )}

      {/* Knight Roster Cards */}
      <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
        {knights.map((k) => {
          const isSelected = selectedKnight?.id === k.id;
          const xpPct = Math.min(100, Math.round((k.xp / Math.max(k.nextLevelXp, 1)) * 100));
          return (
            <div
              key={k.id}
              onClick={() => setSelectedId(k.id)}
              className={`p-2 border transition-all cursor-pointer ${
                isSelected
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
                      <span className="text-[9px] text-[#d4af37] font-bold">LV.{k.level}</span>
                    </div>
                    <span className="text-[8.5px] text-slate-400 block truncate">
                      {k.layer} · {k.vramMB}MB VRAM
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
                        className={`px-1.5 py-0.5 text-[8px] font-bold transition-colors min-h-[24px] ${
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
              <div className="mt-1.5 flex items-center gap-2">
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
            className="px-2.5 py-1.5 min-h-[34px] bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-bold text-[10px] flex items-center gap-1 transition-all active:scale-95 disabled:opacity-50 shrink-0"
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
