import React from 'react';
import { ArrowDownRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { RealmLaunchRequest } from '../cinematic/WorldTreeCinematicHub';
import type { CouncilMage, SystemArchitectureLayer } from './throneRoomData';

interface ThroneRightHudProps {
  activeMage: CouncilMage;
  activeLayer: SystemArchitectureLayer;
  ramPercent: number;
  bifrostSealed: boolean;
  groundedSourceCount: number;
  vpsReachable: boolean | null;
  isSpeaking?: boolean;
  onNavigateRealm: (req: RealmLaunchRequest) => void;
  onOpenSecurityDrawer: () => void;
}

export const ThroneRightHud: React.FC<ThroneRightHudProps> = ({
  activeMage,
  activeLayer,
  ramPercent,
  bifrostSealed,
  groundedSourceCount,
  vpsReachable,
  isSpeaking = false,
  onNavigateRealm,
  onOpenSecurityDrawer
}) => {
  const sgePercent = (99.9 - ramPercent * 0.012).toFixed(1);
  const gates: Array<{ label: string; value: string; safe: boolean }> = [
    { label: 'Identity', value: 'Verified', safe: !bifrostSealed },
    { label: 'Integrity', value: 'Valid', safe: !bifrostSealed },
    { label: 'Intent', value: 'Aligned', safe: !bifrostSealed },
    { label: 'Payload', value: 'Sanitized', safe: true },
    { label: 'Access', value: bifrostSealed ? 'Sealed' : 'Granted', safe: !bifrostSealed }
  ];

  return (
    <aside
      aria-label="Summon Active Mage HUD and Heimdall Gatekeeper"
      className="flex flex-col gap-3 h-full min-h-0"
    >
      {/* TILTED CSS 3D SUMMON ACTIVE HOLOGRAPHIC CARD */}
      <div
        className="throne-hud-card relative overflow-hidden bg-[#03111a]/90 backdrop-blur-md border p-4 space-y-3"
        style={{
          borderColor: `${activeMage.accentHex}70`,
          boxShadow: `0 18px 42px rgba(0, 0, 0, 0.72), 0 0 28px ${activeMage.accentHex}1f`
        }}
      >
        <div aria-hidden="true" className="cinema-scan-edge z-10" />

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-mono text-cyan-300 tabular-nums">
              Summon Active · Seat {activeMage.seatNumber}/10
            </div>
            <h2
              className="font-heraldic text-lg font-semibold leading-tight mt-0.5 text-balance"
              style={{ color: activeMage.accentHex }}
            >
              {activeMage.name}
            </h2>
            <div className="text-xs text-slate-200">{activeMage.roleTitle}</div>
          </div>

          {/* Animated SVG Geometric Holo Crest */}
          <div
            className="throne-hud-levitate w-14 h-14 shrink-0 border bg-[#01080d]/95 flex items-center justify-center relative"
            style={{ borderColor: `${activeMage.accentHex}66` }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 64 64" className="w-11 h-11">
              <circle
                cx="32"
                cy="32"
                r="24"
                fill="none"
                stroke={activeMage.accentHex}
                strokeOpacity="0.45"
                strokeWidth="1.2"
                strokeDasharray="6 6"
                className="cinema-reticle-spin"
                style={{ transformOrigin: '32px 32px' }}
              />
              <polygon
                points="32,12 48,32 32,52 16,32"
                fill={`${activeMage.accentHex}1f`}
                stroke={activeMage.accentHex}
                strokeWidth="1.5"
              />
              <circle cx="32" cy="32" r="4.5" fill={activeMage.accentHex} />
            </svg>
          </div>
        </div>

        <p className="text-xs italic text-slate-300 leading-relaxed">
          &ldquo;{activeMage.motto}&rdquo;
        </p>

        {/* Metrics strip (tabular-nums) */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-cyan-500/20 text-[11px] font-mono tabular-nums">
          <div>
            <div className="text-slate-400">Semantic Graph</div>
            <div className="text-cyan-200 font-semibold">{sgePercent}% SGE</div>
          </div>
          <div>
            <div className="text-slate-400">Active Slab</div>
            <div className="text-[#f2bd62] font-semibold">
              {activeMage.vramMB} MB · {ramPercent}% Host
            </div>
          </div>
        </div>

        <div className="text-[11px] font-mono text-slate-300 pt-1 border-t border-cyan-500/15 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Core Directives</span>
            <span className={isSpeaking ? 'text-cyan-200 font-semibold' : 'text-slate-400'}>
              Voice: {activeMage.voiceName}{isSpeaking ? ' (Speaking)' : ''}
            </span>
          </div>
          <div className="text-cyan-100 truncate">{activeMage.directives.join(' · ')}</div>
        </div>

        <div className="text-[11px] font-mono text-slate-300 pt-1 border-t border-cyan-500/15 flex items-center justify-between gap-2">
          <span className="text-slate-400 truncate">{activeLayer.code} · {activeLayer.name}</span>
          <span className="text-emerald-300 shrink-0 tabular-nums">
            {groundedSourceCount} Sources
          </span>
        </div>
      </div>

      {/* HEIMDALL GATEKEEPER & REALM STRATA BRIDGE */}
      <div className="flex-1 min-h-0 bg-[#020c13]/88 backdrop-blur-md border border-cyan-500/25 p-3.5 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-500/15">
            <div className="flex items-center gap-1.5 text-xs font-heraldic text-[#f3dfb5]">
              {bifrostSealed ? (
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>Heimdall Gatekeeper</span>
            </div>
            <button
              type="button"
              onClick={onOpenSecurityDrawer}
              className={`text-[11px] font-mono cursor-pointer ${
                bifrostSealed ? 'text-rose-300 hover:text-rose-200' : 'text-emerald-300 hover:text-emerald-200'
              }`}
            >
              {bifrostSealed ? 'Sealed' : 'Secure'}
            </button>
          </div>

          <div className="mt-2 space-y-1 text-[11px] font-mono tabular-nums">
            {gates.map((gate) => (
              <div key={gate.label} className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{gate.label}</span>
                <span className={gate.safe ? 'text-emerald-300' : 'text-rose-300'}>
                  {gate.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Linked World Tree Strata Quick-Jumps */}
        <div className="pt-2 border-t border-cyan-500/15 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>World Tree Strata</span>
            <span className={vpsReachable ? 'text-emerald-300' : 'text-amber-300'}>
              {vpsReachable ? 'VPS Online' : 'VPS Ready'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { label: 'Notebooks', target: { realm: 'notebooks' as const, subTab: 'notebooklm' } },
              { label: 'Hermes VPS', target: { realm: 'hermes' as const, subTab: 'vps' } },
              { label: '3D Stage', target: { realm: 'stage' as const, subTab: 'webgpu' } },
              { label: 'The Nexus', target: { realm: 'nexus' as const, subTab: 'vps-godot' } }
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigateRealm(item.target)}
                className="px-2.5 py-2 min-h-[34px] border border-cyan-500/20 bg-[#01070a]/90 hover:border-[#f2bd62]/70 text-xs font-mono text-slate-200 hover:text-[#f3dfb5] inline-flex items-center justify-between gap-1 whitespace-nowrap transition-colors cursor-pointer"
              >
                <span className="truncate">{item.label}</span>
                <ArrowDownRight className="w-3 h-3 text-cyan-300 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
