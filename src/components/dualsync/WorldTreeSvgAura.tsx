import React, { useId } from 'react';
import type { StratumId } from './DualSyncStage';

interface WorldTreeSvgAuraProps {
  ramPercent: number;
  breatheModeActive: boolean;
  breatheDurationCss: string;
  activeStratumId: StratumId;
  variant: 'blueprint' | 'spatial';
  intensity?: number;
}

const STRATUM_CORE_Y: Record<StratumId, number> = {
  apex: 175,
  brains: 245,
  ouroboros: 305,
  rivers: 410
};

export const WorldTreeSvgAura: React.FC<WorldTreeSvgAuraProps> = ({
  ramPercent,
  breatheModeActive,
  breatheDurationCss,
  activeStratumId,
  variant,
  intensity = 1.0
}) => {
  const uid = useId().replace(/:/g, '');
  const coreGradId = `wt-aura-core-${uid}`;
  const conduitGradId = `wt-aura-conduit-${uid}`;
  const ringGradId = `wt-aura-ring-${uid}`;

  // Bioluminescent Cyber-Botanical Palette shifted by live 8GB Scarcity RAM pressure
  const palette =
    ramPercent >= 90
      ? { primary: '#ef4444', secondary: '#f97316', accent: '#fca5a5' }
      : ramPercent >= 73
        ? { primary: '#f59e0b', secondary: '#10b981', accent: '#fde68a' }
        : ramPercent >= 46
          ? { primary: '#10b981', secondary: '#22d3ee', accent: '#6ee7b7' }
          : { primary: '#22d3ee', secondary: '#34d399', accent: '#a5f3fc' };

  const focusY = STRATUM_CORE_Y[activeStratumId];
  const isSpatial = variant === 'spatial';
  const clampedOpacity = Math.min(1, Math.max(0.18, (isSpatial ? 0.85 : 0.68) * intensity));

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 600"
      preserveAspectRatio="xMidYMid slice"
      style={{ opacity: breatheModeActive ? clampedOpacity : clampedOpacity * 0.35 }}
      className={`pointer-events-none absolute inset-0 w-full h-full select-none transition-opacity duration-300 ease-out ${
        isSpatial ? 'mix-blend-screen' : ''
      } ${breatheModeActive ? '' : 'svg-aura-paused'}`}
    >
      <defs>
        <radialGradient id={coreGradId} cx="50%" cy="48%" r="48%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity={isSpatial ? 0.44 : 0.24} />
          <stop offset="32%" stopColor={palette.primary} stopOpacity={isSpatial ? 0.28 : 0.15} />
          <stop offset="68%" stopColor={palette.secondary} stopOpacity={isSpatial ? 0.12 : 0.06} />
          <stop offset="100%" stopColor={palette.primary} stopOpacity={0} />
        </radialGradient>

        <linearGradient id={conduitGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={palette.secondary} stopOpacity={0} />
          <stop offset="28%" stopColor={palette.primary} stopOpacity={0.6} />
          <stop offset="52%" stopColor={palette.accent} stopOpacity={0.88} />
          <stop offset="76%" stopColor={palette.primary} stopOpacity={0.5} />
          <stop offset="100%" stopColor={palette.secondary} stopOpacity={0} />
        </linearGradient>

        <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity={0.9} />
          <stop offset="50%" stopColor={palette.primary} stopOpacity={0.5} />
          <stop offset="100%" stopColor={palette.secondary} stopOpacity={0.85} />
        </linearGradient>
      </defs>

      {/* 1. Primary Breathing Core Halo */}
      <g className="svg-aura-core-pulse">
        <circle cx="300" cy="285" r="245" fill={`url(#${coreGradId})`} />
        <ellipse
          cx="300"
          cy={focusY}
          rx={isSpatial ? 158 : 138}
          ry={isSpatial ? 74 : 60}
          fill={palette.primary}
          fillOpacity={isSpatial ? 0.14 : 0.09}
          style={{ transition: 'cy 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </g>

      {/* 2. Three Staggered Respiration Ripples Locked to --tree-breathe-duration */}
      {[0, 1, 2].map((idx) => (
        <circle
          key={idx}
          cx="300"
          cy="285"
          r={165 + idx * 14}
          fill="none"
          stroke={`url(#${ringGradId})`}
          strokeWidth={idx === 0 ? (isSpatial ? 1.5 : 1.15) : 0.85}
          strokeDasharray={idx === 1 ? '4 6' : undefined}
          className="svg-aura-ring-wave"
          style={{
            animationDelay: `calc(${breatheDurationCss} * -${(idx * 0.333).toFixed(3)})`
          }}
        />
      ))}

      {/* 3. Harmonic Tempo Rings (Rotation slows proportionally as RAM approaches 8GB) */}
      <g className="svg-aura-orbit-cw" opacity={isSpatial ? 0.58 : 0.48}>
        <circle
          cx="300"
          cy="285"
          r="192"
          fill="none"
          stroke={palette.primary}
          strokeWidth="0.9"
          strokeDasharray="2 10"
        />
        {Array.from({ length: 12 }).map((_, i) => {
          const angle = (i / 12) * Math.PI * 2;
          const x1 = 300 + Math.cos(angle) * 184;
          const y1 = 285 + Math.sin(angle) * 184;
          const x2 = 300 + Math.cos(angle) * 198;
          const y2 = 285 + Math.sin(angle) * 198;
          return (
            <line
              key={i}
              x1={x1.toFixed(1)}
              y1={y1.toFixed(1)}
              x2={x2.toFixed(1)}
              y2={y2.toFixed(1)}
              stroke={i % 3 === 0 ? palette.accent : palette.primary}
              strokeWidth={i % 3 === 0 ? 1.4 : 0.75}
              strokeOpacity={i % 3 === 0 ? 0.8 : 0.42}
            />
          );
        })}
      </g>

      <g className="svg-aura-orbit-ccw" opacity={isSpatial ? 0.48 : 0.38}>
        <circle
          cx="300"
          cy="285"
          r="138"
          fill="none"
          stroke={palette.secondary}
          strokeWidth="0.85"
          strokeDasharray="16 12 3 12"
        />
      </g>

      {/* 4. Central Axis Mundi Breath Conduit & Active Stratum Focal Beacon */}
      <g className="svg-aura-conduit-pulse">
        <line
          x1="300"
          y1="56"
          x2="300"
          y2="528"
          stroke={`url(#${conduitGradId})`}
          strokeWidth={isSpatial ? 2.1 : 1.4}
        />
        <circle
          cx="300"
          cy={focusY}
          r="24"
          fill="none"
          stroke={palette.accent}
          strokeWidth="1.2"
          strokeOpacity="0.7"
          style={{ transition: 'cy 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
        <circle
          cx="300"
          cy={focusY}
          r="4"
          fill={palette.accent}
          fillOpacity="0.95"
          style={{ transition: 'cy 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </g>
    </svg>
  );
};
