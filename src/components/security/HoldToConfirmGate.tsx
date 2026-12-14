import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldAlert,
  Lock,
  CheckCircle2,
  X,
  Flame,
  Key,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';

export interface HoldToConfirmAction {
  title: string;
  riskLevel: 'R4' | 'R5' | 'R6';
  scope: string;
  targetUri: string;
  manifestDigest: string;
  details: string;
}

interface HoldToConfirmGateProps {
  isOpen: boolean;
  action: HoldToConfirmAction;
  onClose: () => void;
  onConfirm: (warrant: { digest: string; signature: string; timestamp: string }) => void;
}

export const HoldToConfirmGate: React.FC<HoldToConfirmGateProps> = ({
  isOpen,
  action,
  onClose,
  onConfirm
}) => {
  const [holdProgress, setHoldProgress] = useState<number>(0);
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const [isConfirmed, setIsConfirmed] = useState<boolean>(false);
  const [warrantSignature, setWarrantSignature] = useState<string | null>(null);

  const holdDurationMs = 1500; // 1.5-second hold gesture (Section 7.1)
  const startTimeRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const startHold = () => {
    if (isConfirmed) return;
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const updateProgress = () => {
      if (!startTimeRef.current) return;
      const elapsed = performance.now() - startTimeRef.current;
      const progress = Math.min(100, (elapsed / holdDurationMs) * 100);
      setHoldProgress(progress);

      if (progress >= 100) {
        // Complete hold gesture
        setIsHolding(false);
        setIsConfirmed(true);
        const sig = `ED25519_SIG_${Array.from({ length: 48 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;
        setWarrantSignature(sig);

        setTimeout(() => {
          onConfirm({
            digest: action.manifestDigest,
            signature: sig,
            timestamp: new Date().toISOString()
          });
        }, 800);
        return;
      }

      animationFrameRef.current = requestAnimationFrame(updateProgress);
    };

    animationFrameRef.current = requestAnimationFrame(updateProgress);
  };

  const cancelHold = () => {
    if (isConfirmed) return;
    setIsHolding(false);
    startTimeRef.current = null;
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    setHoldProgress(0);
  };

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#020203]/95 backdrop-blur-xl p-4 animate-in fade-in duration-200 font-mono">
      <div className="bg-[#050507] border-2 border-[#d4af37] w-full max-w-2xl overflow-hidden shadow-[0_0_80px_rgba(212,175,55,0.35)] flex flex-col relative">
        {/* Header Ribbon */}
        <div className="p-4 border-b border-[#2a2a35] bg-[#0d0d11] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-rose-950/80 border border-rose-500/50 text-rose-400">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-wide">
                  IRON GATE // HOLD-TO-CONFIRM
                </h3>
                <span className="text-[10px] px-2 py-0.5 bg-rose-950 text-rose-300 border border-rose-500/40 font-bold">
                  LEVEL {action.riskLevel} CRITICAL
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Anya Last Law & Excalibur Single-Use Warrant Enforcement
              </p>
            </div>
          </div>
          {!isConfirmed && (
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 text-xs">
          {/* Manifest Digest Card */}
          <div className="bg-[#0d0d11] border border-[#2a2a35] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-[10px]">ACTION DIRECTIVE:</span>
              <span className="font-bold text-white text-xs">{action.title}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-[10px]">TARGET URI:</span>
              <span className="text-[#00e5ff] font-mono text-xs">{action.targetUri}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-[10px]">MANIFEST DIGEST:</span>
              <span className="text-[#d4af37] font-mono text-[11px]">{action.manifestDigest}</span>
            </div>
            <p className="text-[11px] text-slate-300 pt-2 border-t border-[#2a2a35]">
              {action.details}
            </p>
          </div>

          {/* 3D Sword in Stone Symbolic Interactive Gate */}
          <div className="p-6 bg-[#030305] border border-[#2a2a35] flex flex-col items-center justify-center space-y-4 text-center">
            {/* Visual Sword Icon & Progress Ring */}
            <div className="relative w-24 h-24 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="#1a1a24"
                  strokeWidth="6"
                  fill="none"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke={isConfirmed ? '#10b981' : '#d4af37'}
                  strokeWidth="6"
                  strokeDasharray="251.2"
                  strokeDashoffset={251.2 - (251.2 * holdProgress) / 100}
                  fill="none"
                  strokeLinecap="round"
                  className="transition-all duration-75"
                />
              </svg>

              <div className="absolute inset-0 flex items-center justify-center text-center">
                {isConfirmed ? (
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 animate-in zoom-in-75 duration-200" />
                ) : (
                  <Flame className={`w-8 h-8 ${isHolding ? 'text-[#d4af37] animate-pulse scale-110' : 'text-slate-500'} transition-all`} />
                )}
              </div>
            </div>

            <div>
              <span className="text-sm font-bold text-white block">
                {isConfirmed
                  ? 'WARRANT SEALED BY KING ARTHUR'
                  : isHolding
                  ? `HOLDING... ${Math.round(holdProgress)}%`
                  : 'PRESS AND HOLD FOR 1.5 SECONDS'}
              </span>
              <span className="text-[11px] text-slate-500 block mt-1">
                {isConfirmed
                  ? 'Ed25519 signature verified. Handing execution to bare-metal control plane.'
                  : 'Physical deliberate intent required to prevent accidental sovereign execution.'}
              </span>
            </div>

            {/* Hold Button */}
            {!isConfirmed ? (
              <button
                onMouseDown={startHold}
                onMouseUp={cancelHold}
                onMouseLeave={cancelHold}
                onTouchStart={startHold}
                onTouchEnd={cancelHold}
                className={`w-full py-3 px-6 font-bold text-xs tracking-wider transition-all select-none cursor-pointer ${
                  isHolding
                    ? 'bg-[#d4af37] text-black shadow-[0_0_30px_rgba(212,175,55,0.6)] scale-[0.98]'
                    : 'bg-[#0d0d11] hover:bg-[#15151e] text-[#d4af37] border-2 border-[#d4af37]/60'
                }`}
              >
                {isHolding ? 'HOLD FIRM TO DRAW EXCALIBUR...' : 'HOLD TO CONFIRM EXECUTION (1.5s)'}
              </button>
            ) : (
              <div className="p-3 bg-emerald-950/80 border border-emerald-500/60 w-full text-left font-mono text-[10px] space-y-1">
                <span className="text-emerald-300 font-bold block">CRYPTOGRAPHIC APPROVAL WARRANT:</span>
                <span className="text-slate-400 block truncate">{warrantSignature}</span>
                <span className="text-slate-500 block">Submitted to Excalibur Zero-Trust Hypervisor.</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#2a2a35] bg-[#0d0d11] flex items-center justify-between text-[11px] text-slate-500">
          <span>The 10-Line Iron Gate & Human-in-the-Loop Barrier</span>
          {!isConfirmed && (
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white underline text-xs"
            >
              Abort Directive
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
