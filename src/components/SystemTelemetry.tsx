import React, { useState, useEffect } from 'react';
import { AlertTriangle, Maximize2 } from 'lucide-react';
import type { SystemVitals } from '../types';

interface SystemTelemetryProps {
  vitals: SystemVitals;
  cpuPercent?: number;
  onOpenDetails?: () => void;
}

export const SystemTelemetry: React.FC<SystemTelemetryProps> = ({
  vitals,
  cpuPercent,
  onOpenDetails
}) => {
  const ramPercent = Math.min(
    100,
    Math.max(1, Math.round((vitals.usedRamMB / Math.max(vitals.totalRamMB || 8192, 1)) * 100))
  );
  const [history, setHistory] = useState<number[]>(() => Array(12).fill(ramPercent));

  useEffect(() => {
    setHistory((prev) => [...prev.slice(1), ramPercent]);
  }, [ramPercent]);

  const isRamAlert = ramPercent >= 90;
  const isCpuAlert = (cpuPercent ?? 0) >= 90;
  const isElevated = !isRamAlert && ramPercent >= 80;

  const usedGB = (vitals.usedRamMB / 1024).toFixed(2);
  const totalGB = (vitals.totalRamMB / 1024).toFixed(2);

  const circumference = 238.7;
  const strokeDashoffset = parseFloat((circumference * (1 - ramPercent / 100)).toFixed(1));
  const ringStroke = isRamAlert ? '#f43f5e' : isElevated ? '#f59e0b' : '#22d3ee';

  const width = 140;
  const height = 48;
  const points = history
    .map((val, idx) => {
      const x = (idx / Math.max(history.length - 1, 1)) * width;
      const clamped = Math.min(100, Math.max(0, val));
      const y = height - (clamped / 100) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      className={`hud-panel hud-glint hud-depth-2 rounded-xl p-3 flex flex-col justify-between h-full group font-mono ${
        isRamAlert || isCpuAlert ? 'border-rose-500/80 shadow-[0_0_24px_rgba(244,63,94,0.3)]' : ''
      }`}
      id="bento-system-telemetry"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-950/80 pb-1.5">
        <div>
          <h3 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
            isRamAlert || isCpuAlert ? 'text-rose-400' : 'text-cyan-300'
          }`}>
            {(isRamAlert || isCpuAlert) && <AlertTriangle className="w-3.5 h-3.5 animate-pulse" />}
            <span>SYSTEM TELEMETRY</span>
          </h3>
          <span className="text-[9px] text-slate-400 block font-normal">
            8GB SCARCITY · {cpuPercent !== undefined ? `CPU ${cpuPercent.toFixed(1)}%` : 'REAL-TIME'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenDetails}
          className="text-slate-400 hover:text-cyan-300 transition-colors p-1"
          title="Open Full System Diagnostics"
          aria-label="Open Full System Diagnostics"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Row: Memory Allocation Ring + Utilization Sparkline */}
      <div className="grid grid-cols-2 gap-3 my-2 items-center">
        {/* Left: Memory Allocation Donut Meter */}
        <div className="flex flex-col items-center text-center">
          <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider mb-1">
            MEMORY ALLOCATION
          </span>
          <div className="relative w-18 h-18 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="38" fill="transparent" stroke="#0f172a" strokeWidth="10" />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke={ringStroke}
                strokeWidth="10"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-base font-bold ${
                isRamAlert ? 'text-rose-400 animate-pulse' : isElevated ? 'text-amber-300' : 'text-cyan-300'
              }`}>
                {ramPercent}%
              </span>
            </div>
          </div>
          <div className="mt-1 text-[8px] text-slate-300">
            <span className={`font-bold ${isRamAlert ? 'text-rose-400' : 'text-cyan-300'}`}>
              {usedGB} GB USED
            </span>
            <span className="block text-slate-400">{totalGB} GB TOTAL</span>
          </div>
        </div>

        {/* Right: Utilization Over Time Oscilloscope */}
        <div className="flex flex-col justify-between h-full">
          <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider text-right">
            UTILIZATION TRACE
          </span>

          <div className="relative h-14 w-full bg-[#020612]/90 rounded border border-cyan-950/80 p-1 flex items-center">
            <div className="absolute left-1 inset-y-1 flex flex-col justify-between text-[7px] text-slate-600 font-mono pointer-events-none">
              <span>100%</span>
              <span>50%</span>
              <span>0%</span>
            </div>

            <svg className="w-full h-full pl-5" viewBox={`0 0 ${width} ${height}`}>
              <polyline
                fill="none"
                stroke={isRamAlert ? '#f43f5e' : '#10b981'}
                strokeWidth="1.8"
                points={points}
              />
            </svg>
          </div>

          <div className="text-right text-[8px] text-slate-500 mt-1 font-mono">
            LIVE STREAM · 90% THRESHOLD
          </div>
        </div>
      </div>
    </div>
  );
};
