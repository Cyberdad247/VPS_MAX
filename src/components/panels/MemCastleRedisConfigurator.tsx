import React, { useState } from 'react';
import {
  X,
  Database,
  Layers,
  Zap,
  CheckCircle2,
  RefreshCw,
  Sliders,
  Flame,
  ShieldCheck,
  Server
} from 'lucide-react';

interface MemCastleRedisConfiguratorProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyPolicy?: (policy: string, ttl: number) => void;
}

export const MemCastleRedisConfigurator: React.FC<MemCastleRedisConfiguratorProps> = ({
  isOpen,
  onClose,
  onApplyPolicy
}) => {
  const [selectedPolicy, setSelectedPolicy] = useState<string>('volatile-lru');
  const [contextTtlSeconds, setContextTtlSeconds] = useState<number>(3600);
  const [activeDb, setActiveDb] = useState<number>(0);
  const [isFlushing, setIsFlushing] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  // 16 Fluid Database Columns (DB0 through DB15) with simulated allocations
  const [dbChambers, setDbChambers] = useState<Array<{ id: number; name: string; keys: number; memMB: number; maxMB: number; percent: number }>>([
    { id: 0, name: 'DB0: Core Kernel State', keys: 1420, memMB: 124, maxMB: 256, percent: 48 },
    { id: 1, name: 'DB1: Arthur Warrants', keys: 840, memMB: 68, maxMB: 128, percent: 53 },
    { id: 2, name: 'DB2: Sentinel Leases', keys: 2100, memMB: 145, maxMB: 256, percent: 56 },
    { id: 3, name: 'DB3: Task DAGs', keys: 340, memMB: 42, maxMB: 128, percent: 32 },
    { id: 4, name: 'DB4: MemPalace Index', keys: 9800, memMB: 220, maxMB: 512, percent: 43 },
    { id: 5, name: 'DB5: Vector Chunks L0', keys: 4300, memMB: 180, maxMB: 512, percent: 35 },
    { id: 6, name: 'DB6: Vector Chunks L1', keys: 3100, memMB: 160, maxMB: 512, percent: 31 },
    { id: 7, name: 'DB7: Refraction Cache', keys: 1200, memMB: 88, maxMB: 256, percent: 34 },
    { id: 8, name: 'DB8: Twin Brain Synapse', keys: 620, memMB: 54, maxMB: 128, percent: 42 },
    { id: 9, name: 'DB9: Ephemeral Slabs', keys: 1850, memMB: 130, maxMB: 256, percent: 50 },
    { id: 10, name: 'DB10: Agent Roster', keys: 48, memMB: 12, maxMB: 64, percent: 18 },
    { id: 11, name: 'DB11: Z3 Proof Cache', keys: 780, memMB: 72, maxMB: 128, percent: 56 },
    { id: 12, name: 'DB12: WAL2 Receipts Log', keys: 4200, memMB: 195, maxMB: 384, percent: 51 },
    { id: 13, name: 'DB13: WebMCP Events', keys: 890, memMB: 64, maxMB: 128, percent: 50 },
    { id: 14, name: 'DB14: VoIP Streaming', keys: 120, memMB: 28, maxMB: 64, percent: 44 },
    { id: 15, name: 'DB15: Diagnostics Temp', keys: 450, memMB: 36, maxMB: 64, percent: 56 }
  ]);

  const totalAllocatedMB = dbChambers.reduce((acc, db) => acc + db.memMB, 0);

  const handleEvictNow = () => {
    setIsFlushing(true);
    setTimeout(() => {
      setDbChambers(prev =>
        prev.map(db => (db.id === activeDb ? { ...db, memMB: Math.max(12, db.memMB * 0.6), percent: Math.max(15, db.percent * 0.6) } : db))
      );
      setIsFlushing(false);
      setNotice(`Evicted expired keys in DB${activeDb} via policy: ${selectedPolicy}`);
      if (onApplyPolicy) onApplyPolicy(selectedPolicy, contextTtlSeconds);
      setTimeout(() => setNotice(null), 3000);
    }, 450);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-6 animate-in fade-in duration-200 font-mono">
      <div className="bg-[#050507] border-2 border-[#00e5ff] w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-[0_0_50px_rgba(0,229,255,0.25)] flex flex-col relative">
        {/* Header */}
        <div className="flex items-center justify-between p-3 sm:p-4 border-b border-[#2a2a35] bg-[#0d0d11] shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-[#00e5ff]/20 border border-[#00e5ff]/50 text-[#00e5ff] shrink-0">
              <Database className="w-5 h-5 text-[#00e5ff]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-lg font-bold text-white tracking-wider truncate">
                  MEMCASTLE REDIS CONFIG
                </h2>
                <span className="text-[9px] sm:text-[10px] px-1.5 py-0.5 bg-[#00e5ff]/20 border border-[#00e5ff]/40 text-[#00e5ff] font-bold shrink-0">
                  VOLATILE TIER 0
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Central in-memory volatile store · 8GB Cap (7.2 GB limit)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors active:scale-95 shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice */}
        {notice && (
          <div className="bg-cyan-950 border-b border-[#00e5ff]/40 px-4 py-2 text-xs text-[#00e5ff] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#00e5ff]" />
            <span>{notice}</span>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-6 text-xs overflow-y-auto max-h-[80vh]">
          {/* Top Status Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0d0d11] p-3 border border-[#2a2a35]">
            <div>
              <span className="text-[10px] text-slate-500 block">TOTAL MEMORY USED</span>
              <span className="text-sm font-bold text-[#00e5ff] font-mono">{totalAllocatedMB} MB / 1,618 MB Limit</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">ACTIVE INSTANCES</span>
              <span className="text-sm font-bold text-white font-mono">16 Fluid DBs (DB0–DB15)</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">EVICTION POLICY</span>
              <span className="text-sm font-bold text-[#d4af37] font-mono">{selectedPolicy}</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">SLAB TIME-TO-LIVE</span>
              <span className="text-sm font-bold text-[#34d399] font-mono">{contextTtlSeconds}s</span>
            </div>
          </div>

          {/* 16 Fluid Database Columns (Section 6.2) */}
          <div className="bg-[#0d0d11] border border-[#2a2a35] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#00e5ff]" />
                  16 FLUID DATABASE COLUMNS (DB0 - DB15)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Real-time fluid chamber levels representing active key-value state allocations. Click a chamber to inspect or prune.
                </p>
              </div>
              <span className="text-[10px] text-slate-400">Selected: DB{activeDb}</span>
            </div>

            {/* Fluid columns grid */}
            <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5 h-36 pt-2 pb-1">
              {dbChambers.map(db => {
                const isSelected = activeDb === db.id;
                return (
                  <button
                    key={db.id}
                    onClick={() => setActiveDb(db.id)}
                    className={`flex flex-col justify-end items-center h-full p-1 bg-[#050507] border transition-all cursor-pointer relative group ${
                      isSelected
                        ? 'border-[#00e5ff] shadow-[0_0_12px_rgba(0,229,255,0.4)]'
                        : 'border-[#2a2a35] hover:border-slate-500'
                    }`}
                    title={`${db.name}: ${db.memMB}MB (${db.percent}%)`}
                  >
                    {/* Liquid fill */}
                    <div
                      className="w-full bg-gradient-to-t from-[#00e5ff]/80 to-[#00a3cc] transition-all duration-300 relative overflow-hidden"
                      style={{ height: `${db.percent}%` }}
                    >
                      <div className="absolute inset-0 bg-white/10 animate-pulse" />
                    </div>

                    <span className="text-[9px] font-bold text-white mt-1 z-10">DB{db.id}</span>
                    <span className="text-[8px] text-slate-400 z-10">{db.percent}%</span>
                  </button>
                );
              })}
            </div>

            {/* Active Chamber Inspector */}
            <div className="p-3 bg-[#050507] border border-[#2a2a35] flex flex-wrap items-center justify-between gap-3 text-[11px]">
              <div>
                <span className="font-bold text-white">{dbChambers[activeDb]?.name}</span>
                <span className="text-slate-400 ml-2">
                  ({dbChambers[activeDb]?.keys.toLocaleString()} keys · {dbChambers[activeDb]?.memMB} MB allocated)
                </span>
              </div>
              <button
                onClick={handleEvictNow}
                disabled={isFlushing}
                className="px-3 py-1 bg-cyan-950 hover:bg-cyan-900 border border-[#00e5ff]/50 text-[#00e5ff] text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
              >
                {isFlushing ? 'PRUNING...' : `PRUNE DB${activeDb} SLABS`}
              </button>
            </div>
          </div>

          {/* Tactile Eviction Dials & Controls (Section 6.2) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Eviction Policy Dial */}
            <div className="bg-[#0d0d11] border border-[#2a2a35] p-4 space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#d4af37]" />
                CACHE EVICTION POLICY
              </h4>
              <p className="text-[11px] text-slate-400">
                Determines which context slabs are evicted when volatile memory approaches the cgroup threshold.
              </p>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {[
                  { id: 'volatile-lru', label: 'volatile-lru', desc: 'Prunes expired conversational context' },
                  { id: 'allkeys-lru', label: 'allkeys-lru', desc: 'Evicts least recently queried slabs' },
                  { id: 'volatile-ttl', label: 'volatile-ttl', desc: 'Prunes shortest remaining TTL first' },
                  { id: 'noeviction', label: 'noeviction', desc: 'Strict memory clamp (returns OOM error)' }
                ].map(policy => (
                  <button
                    key={policy.id}
                    onClick={() => setSelectedPolicy(policy.id)}
                    className={`p-2.5 text-left border transition-all ${
                      selectedPolicy === policy.id
                        ? 'bg-[#00e5ff]/15 border-[#00e5ff] text-white shadow-[0_0_10px_rgba(0,229,255,0.2)]'
                        : 'bg-[#050507] border-[#2a2a35] text-slate-400 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    <span className="font-bold block text-xs">{policy.label}</span>
                    <span className="text-[10px] text-slate-500 block leading-tight mt-0.5">{policy.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Context TTL Slider */}
            <div className="bg-[#0d0d11] border border-[#2a2a35] p-4 space-y-3 flex flex-col justify-between">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#34d399]" />
                  CONTEXT SLAB TIME-TO-LIVE (TTL)
                </h4>
                <p className="text-[11px] text-slate-400">
                  Controls the lifespan of ephemeral memory vectors before automatic eviction to NVMe storage reflux.
                </p>

                <div className="my-4 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Selected Lifespan:</span>
                    <span className="font-bold text-[#34d399] font-mono">{contextTtlSeconds} seconds ({Math.round(contextTtlSeconds / 60)} min)</span>
                  </div>
                  <input
                    type="range"
                    min="300"
                    max="86400"
                    step="300"
                    value={contextTtlSeconds}
                    onChange={(e) => setContextTtlSeconds(parseInt(e.target.value, 10))}
                    className="w-full h-2 bg-slate-800 rounded-none appearance-none cursor-pointer accent-[#34d399]"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>5 MIN (AGGRESSIVE)</span>
                    <span>1 HOUR</span>
                    <span>24 HOURS (PINNED)</span>
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-[#050507] border border-[#2a2a35] text-[11px] text-slate-400">
                <span className="text-emerald-400 font-bold">REFLUX TRIGGER: </span>
                Slabs exceeding TTL are compressed via 1.58b ternary quantization and streamed to NVMe.
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#2a2a35] bg-[#0d0d11] flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Enforces 8GB Physical Boundary. Zero Redis memory leakage.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 border border-[#2a2a35] text-slate-400 hover:text-white text-xs"
            >
              Close
            </button>
            <button
              onClick={handleEvictNow}
              className="px-4 py-1.5 bg-[#00e5ff] hover:bg-[#00c8e0] text-black font-bold text-xs transition-all active:scale-95"
            >
              SAVE CONFIGURATION
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
