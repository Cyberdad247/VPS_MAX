import React, { useState, type CSSProperties } from 'react';
import { ArrowRight } from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import type { WorldTreeChapterId } from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import {
  HUB_REALMS,
  NEXUS_ROUTES,
  getHubRealmById,
  type HubHandoffTarget,
  type HubRealm,
  type NexusServiceRoute
} from './realmHubData';
import { WorldTreeSigil } from './WorldTreeSigil';

interface TheNexusSectionProps {
  onOpenChannel: (
    realm: HubRealm,
    routeLabel: string,
    routeUri: string,
    target: HubHandoffTarget
  ) => void;
  onJumpToChapter: (chapterId: WorldTreeChapterId) => void;
}

const SATELLITE_POSITIONS = [
  'top-[4%] left-1/2 -translate-x-1/2',
  'top-1/2 right-[4%] -translate-y-1/2',
  'bottom-[4%] left-1/2 -translate-x-1/2',
  'top-1/2 left-[4%] -translate-y-1/2'
];

export const TheNexusSection: React.FC<TheNexusSectionProps> = ({
  onOpenChannel,
  onJumpToChapter
}) => {
  const runtime = useCamelotRuntime();
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const selectedRoute: NexusServiceRoute = NEXUS_ROUTES[selectedIndex] || NEXUS_ROUTES[0];
  const selectedRealm = getHubRealmById(selectedRoute.realmId);

  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);
  const localShare = runtime.cloudBrain?.topology.localSharePercent ?? 62;

  const getDynamicLatency = (route: NexusServiceRoute) => {
    if (route.id === 'open-notebook') return `${Math.max(4, Math.round(route.baseLatencyMs * (localShare / 60)))} ms`;
    if (route.id === 'notebooklm') return `${Math.max(12, Math.round(route.baseLatencyMs * ((100 - localShare) / 40)))} ms`;
    return `${route.baseLatencyMs} ms`;
  };

  return (
    <section
      id="chapter-nexus"
      data-chapter="nexus"
      aria-labelledby="nexus-heading"
      className="relative w-full border-t border-cyan-500/20 py-20 sm:py-24 lg:py-28 bg-[radial-gradient(circle_at_50%_58%,rgba(26,113,133,0.16),transparent_36%),linear-gradient(#020508,#061017)]"
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        {/* Centered Editorial Header */}
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <p className="font-mono text-[11px] tracking-[0.3em] text-[#6fe0f3]">
            UNIFIED CONTROL PLANE
          </p>
          <h2
            id="nexus-heading"
            className="font-heraldic text-4xl sm:text-5xl lg:text-6xl font-normal text-[#f2dfb9] tracking-tight leading-none"
          >
            The Nexus
          </h2>
          <p className="text-sm sm:text-base text-[#99afb4] leading-relaxed">
            Observe the entire Camelot fabric, choose a destination, and preserve one identity and
            memory state across every World Tree stratum.
          </p>
        </div>

        {/* 3-Column Orbital Routing Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,1fr)_minmax(300px,1.05fr)_minmax(270px,0.85fr)] gap-8 lg:gap-10 items-center">
          {/* Left: Live Service Routes Table */}
          <div className="border border-[#164753] bg-[#01080c]/85">
            <div className="h-12 px-4 flex items-center justify-between border-b border-[#164753] font-mono text-[10px] tracking-[0.14em] text-[#91adb2]">
              <span>LIVE SERVICE ROUTES</span>
              <span className={bifrostSealed ? 'text-rose-400' : 'text-[#64eab8]'}>
                {bifrostSealed ? 'GATES SEALED' : `${NEXUS_ROUTES.length} CONNECTED`}
              </span>
            </div>

            <div className="divide-y divide-[#102e35]">
              {NEXUS_ROUTES.map((route, idx) => {
                const isSelected = idx === selectedIndex;
                const isActive = route.status === 'active' && !bifrostSealed;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setSelectedIndex(idx);
                    }}
                    className={`w-full px-4 py-4 grid grid-cols-[10px_118px_1fr_auto] gap-3 items-center text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      isSelected
                        ? 'bg-cyan-400/10'
                        : 'hover:bg-cyan-400/[0.05]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        isActive
                          ? 'bg-[#48e9ad] shadow-[0_0_8px_#48e9ad]'
                          : 'bg-amber-400 shadow-[0_0_8px_#f59e0b]'
                      }`}
                    />
                    <strong
                      className={`font-mono text-[11px] tracking-wider truncate ${
                        isSelected ? 'text-[#67eaff]' : 'text-[#d8ebed]'
                      }`}
                    >
                      {route.name}
                    </strong>
                    <span className="font-mono text-[10px] text-[#6d8a91] truncate">
                      {route.uri}
                    </span>
                    <small className="font-mono text-[10px] text-[#7ea1a8] tabular-nums shrink-0">
                      {getDynamicLatency(route)}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: Animated Concentric Orbital Visual + 4 Diamond Satellites */}
          <div className="relative aspect-square w-full max-w-[380px] mx-auto grid place-items-center">
            <div className="hub-orbit hub-orbit-one" aria-hidden="true" />
            <div className="hub-orbit hub-orbit-two" aria-hidden="true" />

            <div
              className="relative z-10 w-[156px] h-[156px] rounded-full border border-[#3d9eb0] bg-[#061319] flex flex-col items-center justify-center text-center px-3 shadow-[0_0_60px_rgba(63,218,245,0.16)]"
              style={{
                borderColor: `color-mix(in srgb, ${selectedRealm.color} 68%, #3d9eb0)`
              }}
            >
              <WorldTreeSigil className="w-12 h-12" />
              <strong className="mt-2 font-mono text-[10px] tracking-[0.14em] text-[#eefcfd] truncate max-w-[126px]">
                {selectedRoute.name}
              </strong>
              <span className="mt-1 font-mono text-[9px] tracking-[0.14em] text-[#50e5b0]">
                {bifrostSealed ? 'SEALED' : selectedRoute.status.toUpperCase()}
              </span>
            </div>

            {/* 4 Diamond Roman-Numeral Satellites linking directly to each World Tree stratum */}
            {HUB_REALMS.map((realm, idx) => {
              const isHighlighted = realm.id === selectedRoute.realmId;
              return (
                <button
                  key={realm.id}
                  type="button"
                  onClick={() => onJumpToChapter(realm.chapterId)}
                  title={`Jump to Realm ${realm.index}: ${realm.name}`}
                  className={`absolute z-20 w-10 h-10 border bg-[#061319] hover:bg-[#0c2630] grid place-items-center rotate-45 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${SATELLITE_POSITIONS[idx]}`}
                  style={{
                    borderColor: isHighlighted ? realm.color : '#2c8595',
                    boxShadow: isHighlighted
                      ? `0 0 18px color-mix(in srgb, ${realm.color} 45%, transparent)`
                      : undefined
                  }}
                >
                  <span
                    className="-rotate-45 font-heraldic text-sm font-semibold"
                    style={{ color: isHighlighted ? realm.color : '#e8bd6d' }}
                  >
                    {realm.index}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right: Route Directive Command Panel */}
          <div
            className="border-t lg:border-t-0 lg:border-l border-[#184451] pt-6 lg:pt-5 lg:pb-5 lg:pl-7 space-y-5"
            style={{ '--realm-accent': selectedRealm.color } as CSSProperties}
          >
            <div className="space-y-2">
              <p className="font-mono text-[10px] tracking-[0.22em] text-[#6d9198]">
                ROUTE DIRECTIVE · REALM {selectedRealm.index}
              </p>
              <h3 className="font-heraldic text-3xl text-[#f2dfb9] leading-tight">
                {selectedRoute.name}
              </h3>
              <code className="block font-mono text-xs text-[#55dff5]">
                {selectedRoute.uri}
              </code>
              <p className="text-xs text-[#9bb3b8] leading-relaxed pt-1">
                {selectedRoute.summary}
              </p>
            </div>

            <dl className="divide-y divide-[#163741] border-y border-[#163741] font-mono text-[10px] tracking-[0.12em]">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6e8f96]">TRUST</dt>
                <dd className={bifrostSealed ? 'text-rose-400' : 'text-[#60e8b3]'}>
                  {bifrostSealed ? 'HOLD' : 'VERIFIED'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6e8f96]">LATENCY</dt>
                <dd className="text-[#60e8b3] tabular-nums">
                  {getDynamicLatency(selectedRoute)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-[#6e8f96]">CONTEXT</dt>
                <dd className="text-[#60e8b3]">SHARED ({localShare}% LOCAL)</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onOpenChannel(
                  selectedRealm,
                  selectedRoute.name,
                  selectedRoute.uri,
                  selectedRoute.target
                );
              }}
              className="w-full px-5 py-3.5 min-h-[46px] border bg-[#031015]/85 hover:bg-white/[0.06] text-[#eefcfd] font-mono text-xs tracking-[0.16em] flex items-center justify-between transition-all cursor-pointer"
              style={{
                borderColor: `color-mix(in srgb, ${selectedRealm.color} 72%, transparent)`,
                boxShadow: `inset 0 0 20px color-mix(in srgb, ${selectedRealm.color} 10%, transparent)`
              }}
            >
              <span>OPEN CHANNEL</span>
              <ArrowRight className="w-4 h-4" style={{ color: selectedRealm.color }} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
