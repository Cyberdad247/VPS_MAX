import React, { useState } from 'react';
import { Award, CheckCircle2, FileCode2, Flame, Gift, Layers, Sparkles } from 'lucide-react';
import type { AutonomousQuest, CloudBrainTopology, LootArtifact } from '../../types/cloudBrain';

interface QuestLootPanelProps {
  topology?: CloudBrainTopology | null;
  quests: AutonomousQuest[];
  loot: LootArtifact[];
  onClaimLoot: (artifactId: string) => Promise<void>;
  onAdvanceQuest: (knightId: string, title: string) => Promise<unknown>;
}

const ASSEMBLY_STATIONS = [
  '1. DAG',
  '2. Synthesize',
  '3. SAST',
  '4. Z3 Proof',
  '5. Pack',
  '6. Ledger',
  '7. Promote'
];

const VFS_FIVE_FILES = [
  { file: 'pre-flight.md', summary: 'Cgroup bounds & Kyber-768 handshake' },
  { file: 'blueprint.md', summary: 'Septem Regna AST dependency graph' },
  { file: 'task.md', summary: 'Active DIS-CIPL kinetic queue' },
  { file: 'harness.md', summary: 'WASM32 ephemeral microVM hooks' },
  { file: 'verification.md', summary: '44/44 Z3 SMT proof obligations' }
];

export const QuestLootPanel: React.FC<QuestLootPanelProps> = ({
  topology,
  quests,
  loot,
  onClaimLoot,
  onAdvanceQuest
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'quests' | 'loot' | 'vfs5'>('quests');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [selectedVfsFile, setSelectedVfsFile] = useState<string>('blueprint.md');

  const station = topology?.sevenStageStation ?? 1;
  const totalXp = topology?.totalXp ?? 4820;
  const hoursSaved = topology?.hoursSavedTotal ?? 142.6;
  const rank = topology?.sovereignTier ?? 'S-CLASS SOVEREIGN';
  const unclaimedCount = loot.filter((l) => !l.claimed).length;

  const handleClaim = async (id: string) => {
    setClaimingId(id);
    try {
      await onClaimLoot(id);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="hud-panel hud-panel-amber hud-depth-2 rounded-xl p-3 flex flex-col gap-2.5 font-mono text-[10px]">
      {/* Sovereign Progression Banner */}
      <div className="flex items-center justify-between border-b border-amber-500/30 pb-1.5">
        <div>
          <h3 className="text-xs font-bold text-[#d4af37] uppercase tracking-wider flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>{rank}</span>
          </h3>
          <span className="text-[9px] text-slate-400">
            {totalXp.toLocaleString()} XP · {hoursSaved}h AUTONOMOUS SAVED
          </span>
        </div>
        <span className="text-[9px] font-bold text-emerald-400">
          STATION {station}/7
        </span>
      </div>

      {/* 7-Stage Enterprise Assembly Line Strip */}
      <div className="grid grid-cols-7 gap-0.5">
        {ASSEMBLY_STATIONS.map((label, idx) => {
          const stNum = idx + 1;
          const active = stNum === station;
          const done = stNum < station;
          return (
            <div
              key={label}
              className={`px-1 py-1 text-center text-[7.5px] border truncate ${
                active
                  ? 'bg-[#d4af37] text-black border-[#d4af37] font-bold'
                  : done
                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#050811] text-slate-500 border-[#2a2a35]'
              }`}
              title={label}
            >
              {label}
            </div>
          );
        })}
      </div>

      {/* Mode Switcher */}
      <div className="flex border border-[#2a2a35] bg-[#04060d] p-0.5">
        <button
          type="button"
          onClick={() => setActiveSubTab('quests')}
          className={`flex-1 py-1 min-h-[28px] text-[9px] font-bold flex items-center justify-center gap-1 ${
            activeSubTab === 'quests' ? 'bg-amber-500/20 text-[#d4af37] border border-[#d4af37]/40' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Flame className="w-3 h-3" />
          <span>QUESTS ({quests.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('loot')}
          className={`flex-1 py-1 min-h-[28px] text-[9px] font-bold flex items-center justify-center gap-1 ${
            activeSubTab === 'loot' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Gift className="w-3 h-3" />
          <span>LOOT {unclaimedCount > 0 ? `(${unclaimedCount})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('vfs5')}
          className={`flex-1 py-1 min-h-[28px] text-[9px] font-bold flex items-center justify-center gap-1 ${
            activeSubTab === 'vfs5' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'text-slate-400 hover:text-white'
          }`}
        >
          <FileCode2 className="w-3 h-3" />
          <span>5-FILE VFS</span>
        </button>
      </div>

      {/* Quests Tab */}
      {activeSubTab === 'quests' && (
        <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
          {quests.map((q) => (
            <div key={q.id} className="p-2 bg-[#050811] border border-[#2a2a35] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white truncate">{q.title}</span>
                <button
                  type="button"
                  onClick={() => void onAdvanceQuest(q.assignedKnightId, q.title)}
                  className="px-1.5 py-0.5 bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-[8px] font-bold shrink-0"
                >
                  +{q.rewardXp} XP
                </button>
              </div>
              <p className="text-[8.5px] text-slate-400 truncate">{q.description}</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-slate-900 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      q.status === 'COMPLETED' ? 'bg-emerald-400' : 'bg-[#d4af37]'
                    }`}
                    style={{ width: `${q.progress}%` }}
                  />
                </div>
                <span className="text-[8px] text-cyan-300 font-bold">{q.progress}%</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Loot Drops Tab */}
      {activeSubTab === 'loot' && (
        <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
          {loot.map((item) => (
            <div key={item.id} className="p-2 bg-[#050811] border border-[#2a2a35] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-[#d4af37] shrink-0" />
                  <span className="font-bold text-white truncate">{item.name}</span>
                  <span className="text-[8px] text-purple-300 font-bold shrink-0">{item.rarity}</span>
                </div>
                <div className="text-[8.5px] text-slate-400 truncate mt-0.5">
                  {item.effect}
                </div>
              </div>

              {item.claimed ? (
                <span className="text-[8.5px] text-emerald-400 font-bold flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3 h-3" /> EQUIPPED
                </span>
              ) : (
                <button
                  type="button"
                  disabled={claimingId === item.id}
                  onClick={() => void handleClaim(item.id)}
                  className="px-2 py-1 min-h-[28px] bg-[#d4af37] hover:bg-[#c29e2f] text-black font-bold text-[8.5px] shrink-0 transition-all active:scale-95"
                >
                  {claimingId === item.id ? 'CLAIMING' : `CLAIM -${item.bonusRamMB}M`}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 5-File Isomorphic Scaffolding Tab */}
      {activeSubTab === 'vfs5' && (
        <div className="space-y-1.5">
          {VFS_FIVE_FILES.map((item) => {
            const active = selectedVfsFile === item.file;
            return (
              <button
                key={item.file}
                type="button"
                onClick={() => setSelectedVfsFile(item.file)}
                className={`w-full px-2 py-1.5 text-left border flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-emerald-950/60 border-emerald-400 text-white'
                    : 'bg-[#050811] border-[#2a2a35] text-slate-300 hover:border-emerald-500/50'
                }`}
              >
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Layers className="w-3 h-3" /> {item.file}
                </span>
                <span className="text-[8.5px] text-slate-400 truncate">{item.summary}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
