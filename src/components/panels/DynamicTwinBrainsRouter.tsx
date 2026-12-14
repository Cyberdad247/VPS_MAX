import React, { useState } from 'react';
import {
  X,
  Sliders,
  Cpu,
  Cloud,
  Lock,
  Zap,
  Activity,
  CheckCircle2,
  RefreshCw,
  Layers,
  ArrowRightLeft,
  ShieldCheck
} from 'lucide-react';

interface DynamicTwinBrainsRouterProps {
  isOpen: boolean;
  initialLocalPercent?: number;
  onClose: () => void;
  onApplyBalance?: (ratio: number) => void;
}

export const DynamicTwinBrainsRouter: React.FC<DynamicTwinBrainsRouterProps> = ({
  isOpen,
  initialLocalPercent = 60,
  onClose,
  onApplyBalance
}) => {
  // 0 = 100% Local (Open-Notebook), 100 = 100% Cloud (NotebookLM)
  const [balanceRatio, setBalanceRatio] = useState<number>(Math.max(0, Math.min(100, 100 - initialLocalPercent)));
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const localPercent = 100 - balanceRatio;
  const cloudPercent = balanceRatio;

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    setBalanceRatio(val);
  };

  const handleSave = () => {
    setIsApplying(true);
    setTimeout(() => {
      setIsApplying(false);
      setFeedback(`Holographic Balance synchronized: ${localPercent}% Local ↔ ${cloudPercent}% Cloud`);
      if (onApplyBalance) onApplyBalance(balanceRatio);
      setTimeout(() => setFeedback(null), 3000);
    }, 400);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-6 animate-in fade-in duration-200 font-mono">
      <div className="bg-[#050507] border-2 border-[#d4af37] w-full max-w-4xl max-h-[92vh] overflow-y-auto shadow-[0_0_50px_rgba(212,175,55,0.25)] flex flex-col relative">
        {/* Header */}
        <div className="flex items-center justify-between p-3 sm:p-4 border-b border-[#2a2a35] bg-[#0d0d11] shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-[#d4af37]/20 border border-[#d4af37]/50 text-[#d4af37] shrink-0">
              <ArrowRightLeft className="w-5 h-5 text-[#d4af37]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-lg font-bold text-white tracking-wider truncate">
                  DYNAMIC TWIN BRAINS
                </h2>
                <span className="text-[9px] sm:text-[10px] px-1.5 py-0.5 bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#d4af37] font-bold shrink-0">
                  COGNITIVE SPLIT
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Local Open-Notebook ⇄ Cloud NotebookLM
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

        {/* Feedback Alert */}
        {feedback && (
          <div className="bg-emerald-950 border-b border-emerald-500/40 px-4 py-2 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Tactical Body */}
        <div className="p-4 sm:p-6 space-y-6 text-xs overflow-y-auto max-h-[80vh]">
          {/* Dual Hemisphere Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left Hemisphere: LOCAL_OPEN_CORE */}
            <div className="bg-[#0d0d11] border border-[#d4af37]/40 p-4 relative flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#d4af37] font-bold uppercase tracking-widest flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[#d4af37]" /> LEFT HEMISPHERE // LOCAL
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-500/40 font-bold">
                    AIR-GAPPED
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">LOCAL_OPEN_CORE</h3>
                  <p className="text-slate-400 text-[11px] mt-1">
                    Edge node private execution twin. Runs 4-bit quantized SLMs, local Python/WASM execution, and low-latency workspace queries.
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#2a2a35] text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Offline Inference:</span>
                    <span className="text-emerald-400 font-bold">ACTIVE (0.82ms)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">File Write Locks:</span>
                    <span className="text-cyan-300 font-bold">STRICT SANDBOXED</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Memory Slabs:</span>
                    <span className="text-white font-mono">48K SLABS (/vfs/*)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Zero-Trust Isolation:</span>
                    <span className="text-[#d4af37] font-bold">ED25519 ENFORCED</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#2a2a35] flex items-center justify-between">
                <span className="text-xs text-slate-400">Allocated Workload:</span>
                <span className="text-lg font-bold text-[#d4af37]">{localPercent}%</span>
              </div>
            </div>

            {/* Right Hemisphere: CLOUD_LM_WRAPPER */}
            <div className="bg-[#0d0d11] border border-[#00e5ff]/40 p-4 relative flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#00e5ff] font-bold uppercase tracking-widest flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-[#00e5ff]" /> RIGHT HEMISPHERE // CLOUD
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-cyan-950 text-cyan-300 border border-cyan-500/40 font-bold">
                    MCP TUNNEL
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">CLOUD_LM_WRAPPER</h3>
                  <p className="text-slate-400 text-[11px] mt-1">
                    Google NotebookLM cluster via Model Context Protocol. Ingests multi-gigabyte corpora and repository ASTs into 1M+ token window.
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#2a2a35] text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Google API Status:</span>
                    <span className="text-cyan-300 font-bold">AUTHENTICATED</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Context Window:</span>
                    <span className="text-white font-mono">1,048,576 TOKENS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Bifrost Transport:</span>
                    <span className="text-purple-300 font-bold">TAILSCALE MTLS</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Context Output:</span>
                    <span className="text-emerald-400 font-bold">TOON GLYPH BURST</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#2a2a35] flex items-center justify-between">
                <span className="text-xs text-slate-400">Allocated Workload:</span>
                <span className="text-lg font-bold text-[#00e5ff]">{cloudPercent}%</span>
              </div>
            </div>
          </div>

          {/* Holographic Balance Slider (Section 6.1) */}
          <div className="bg-[#0d0d11] border border-[#2a2a35] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#d4af37]" />
                  HOLOGRAPHIC WORKLOAD BALANCE SLIDER
                </h4>
                <p className="text-[11px] text-slate-400">
                  Slide left for ultra-low latency & zero-leakage local execution. Slide right to offload deep strategic research to NotebookLM cloud.
                </p>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-slate-500 block">SPLIT RATIO</span>
                <span className="text-xs font-bold text-[#d4af37]">{localPercent}% Local</span>
                <span className="text-slate-500 text-xs"> / </span>
                <span className="text-xs font-bold text-[#00e5ff]">{cloudPercent}% Cloud</span>
              </div>
            </div>

            {/* Slider track */}
            <div className="space-y-2">
              <input
                type="range"
                min="0"
                max="100"
                value={balanceRatio}
                onChange={handleSliderChange}
                className="w-full h-2.5 bg-slate-800 rounded-none appearance-none cursor-pointer accent-[#d4af37]"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                <span>◀ 100% LOCAL (AIR-GAPPED 4-BIT)</span>
                <span>50/50 HYBRID SYNAPSE</span>
                <span>100% CLOUD (1M+ CONTEXT) ▶</span>
              </div>
            </div>

            {/* Tactical Synapse Mode Explainer */}
            <div className="p-3 bg-[#050507] border border-[#2a2a35] text-[11px] text-slate-300 space-y-1">
              <span className="text-[#d4af37] font-bold block">OPERATIONAL ROUTING DIRECTIVE:</span>
              <p>
                {balanceRatio < 30
                  ? 'High-Security Air-Gapped Mode: Sensitive file writes and prompt evaluations execute strictly inside local WASM/WASI without internet egress.'
                  : balanceRatio > 70
                  ? 'Deep Strategic Research Mode: Full repository AST and multi-gigabyte corpora indexed by cloud NotebookLM. Strategic TOON bursts stream to edge node.'
                  : 'Balanced Symmetric Mode: Deterministic verification and code synthesis handled locally; semantic search and cross-file refactoring handled in cloud.'}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#2a2a35] bg-[#0d0d11] flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Anya First Law & Zero-Leakage Shield active on both planes.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 border border-[#2a2a35] text-slate-400 hover:text-white text-xs"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isApplying}
              className="px-4 py-1.5 bg-[#d4af37] hover:bg-[#c29e2f] text-black font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isApplying ? 'animate-spin' : ''}`} />
              <span>APPLY BALANCE</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
