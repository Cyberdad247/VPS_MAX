import React from 'react';

interface CinematicStratumDividerProps {
  fromElevation: string;
  toElevation: string;
  label: string;
  accentHex?: string;
}

export const CinematicStratumDivider: React.FC<CinematicStratumDividerProps> = ({
  fromElevation,
  toElevation,
  label,
  accentHex = '#6fe0f3'
}) => {
  return (
    <div
      aria-hidden="true"
      className="relative w-full py-5 overflow-hidden select-none bg-gradient-to-b from-[#010508]/60 via-[#031018]/75 to-[#010508]/60"
    >
      {/* Sweeping luminous horizontal light filament */}
      <div className="relative max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative h-px w-full bg-gradient-to-r from-transparent via-cyan-400/25 to-transparent overflow-hidden">
          <div className="cinema-scan-edge" />
        </div>

        <div className="mt-3 flex items-center justify-between gap-4 text-[11px] font-mono text-slate-400 tabular-nums">
          <span>
            {fromElevation} → <span style={{ color: accentHex }}>{toElevation}</span>
          </span>
          <span className="text-slate-300/85 tracking-wide">{label}</span>
        </div>
      </div>
    </div>
  );
};
