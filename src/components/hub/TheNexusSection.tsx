import React, { useEffect, useState, type CSSProperties } from 'react';
import { ArrowRight, Compass, GitBranch, Maximize2, Mic, Server, ShieldCheck } from 'lucide-react';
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
import { VpsGodotBridgePanel } from './VpsGodotBridgePanel';
import { GitForgePanel } from './GitForgePanel';
import { MultivoiceRouterPanel } from '../multimodal/MultivoiceRouterPanel';
import { BifrostFiveGateConsole } from '../controlplane/BifrostFiveGateConsole';
import { BifrostScrollExperience } from '../BifrostScrollExperience';

interface TheNexusSectionProps {
  compactHeader?: boolean;
  requestedTab?: 'vps-godot' | 'fabric' | 'voice' | 'bifrost' | 'git-forge';
  onFocusMode?: () => void;
  onSendGitContextToThrone?: (promptText: string) => void;
  onOpenChannel: (
    realm: HubRealm,
    routeLabel: string,
    routeUri: string,
    target: HubHandoffTarget
  ) => void;
  onJumpToChapter: (chapterId: WorldTreeChapterId) => void;
  onOpenLiveVoice: () => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const SATELLITE_POSITIONS = [
  'top-[4%] left-1/2 -translate-x-1/2',
  'top-1/2 right-[4%] -translate-y-1/2',
  'bottom-[4%] left-1/2 -translate-x-1/2',
  'top-1/2 left-[4%] -translate-y-1/2'
];

export const TheNexusSection: React.FC<TheNexusSectionProps> = ({
  compactHeader = false,
  requestedTab,
  onFocusMode,
  onSendGitContextToThrone,
  onOpenChannel,
  onJumpToChapter,
  onOpenLiveVoice,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [nexusTab, setNexusTab] = useState<'vps-godot' | 'fabric' | 'voice' | 'bifrost' | 'git-forge'>(
    requestedTab || 'vps-godot'
  );

  useEffect(() => {
    if (requestedTab) setNexusTab(requestedTab);
  }, [requestedTab]);

  const selectedRoute: NexusServiceRoute = NEXUS_ROUTES[selectedIndex] || NEXUS_ROUTES[0];
  const selectedRealm = getHubRealmById(selectedRoute.realmId);

  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);
  const localShare = runtime.cloudBrain?.topology.localSharePercent ?? 62;

  const getDynamicLatency = (route: NexusServiceRoute) => {
    if (route.id === 'open-notebook') return `${Math.max(4, Math.round(route.baseLatencyMs * (localShare / 60)))} ms`;
    if (route.id === 'notebooklm') return `${Math.max(12, Math.round(route.baseLatencyMs * ((100 - localShare) / 40)))} ms`;
    return `${route.baseLatencyMs} ms`;
  };

  const tabBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      {[
        { id: 'vps-godot' as const, label: 'VPS & Godot Bridge', icon: Server },
        { id: 'bifrost' as const, label: 'Bifrost Bridge', icon: ShieldCheck },
        { id: 'git-forge' as const, label: 'Git Forge (Gitea)', icon: GitBranch },
        { id: 'fabric' as const, label: 'Orbital Fabric', icon: Compass },
        { id: 'voice' as const, label: 'MultiVoice Router', icon: Mic }
      ].map((t) => {
        const Icon = t.icon;
        const active = nexusTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setNexusTab(t.id);
            }}
            className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-cyan-400 text-[#01070a] font-semibold'
                : 'text-slate-300 hover:text-cyan-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      id={compactHeader ? undefined : 'stratum-nexus'}
      data-stratum={compactHeader ? undefined : 'nexus'}
      aria-labelledby="nexus-heading"
      className={
        compactHeader
          ? 'relative w-full py-6 sm:py-8 bg-[radial-gradient(circle_at_50%_20%,rgba(26,113,133,0.14),transparent_42%),linear-gradient(#020508,#061017)]'
          : 'relative w-full overflow-hidden py-16 sm:py-20 bg-[radial-gradient(circle_at_50%_26%,rgba(26,113,133,0.18),transparent_44%),linear-gradient(#020508,#061017)]'
      }
    >
      {!compactHeader && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="cinema-scan-edge z-20" />
          <div className="cinema-aurora-veil absolute inset-0 opacity-55" />
          <div className="cinema-godray absolute -inset-y-16 left-[20%] w-[42%] blur-3xl opacity-75" />
          <div className="parallax-orbit-ring w-[620px] h-[620px] left-1/2 top-[120px] -translate-x-1/2 opacity-42" />
          <div className="parallax-orbit-ring parallax-orbit-ring-gold w-[440px] h-[440px] left-1/2 top-[150px] -translate-x-1/2 opacity-36" />
        </div>
      )}

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {compactHeader ? (
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-cyan-500/20">
            <div className="space-y-1">
              <div className="text-xs font-mono text-[#6fe0f3]">
                Unified Control Plane · Ubuntu VPS, Godot /ws/godot &amp; MultiVoice
              </div>
              <h1 id="nexus-heading" className="font-heraldic text-2xl sm:text-3xl text-[#f2dfb9] leading-tight">
                The Nexus
              </h1>
            </div>
            {tabBar}
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-cyan-500/20">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300">
                <span className="text-[#6fe0f3]">Core Elevation</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">Unified Control Plane</span>
                <span aria-hidden="true">·</span>
                <span className="text-purple-300">Ubuntu VPS · /ws/godot · MultiVoice</span>
              </div>
              <h2
                id="nexus-heading"
                className="font-heraldic text-3xl sm:text-4xl lg:text-5xl font-normal text-[#f2dfb9] tracking-tight leading-tight text-balance"
              >
                04. The Nexus Core
              </h2>
              <p className="text-sm sm:text-base text-[#99afb4] leading-relaxed">
                Monitor your Ubuntu 26.04 HermesAgent gateway, stream real-time Godot 4 spatial telemetry over{' '}
                <code className="font-mono text-cyan-300 text-xs">/ws/godot</code>, inspect orbital routes, and orchestrate MultiVoice synthesis.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {tabBar}
              {onFocusMode && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    onFocusMode();
                  }}
                  className="px-4 py-2 min-h-[40px] bg-[#f2bd62] hover:bg-[#f7cd81] text-[#01070a] font-mono text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Focus Mode</span>
                </button>
              )}
            </div>
          </div>
        )}

        {nexusTab === 'vps-godot' && <VpsGodotBridgePanel onTriggerReward={onTriggerReward} />}

        {nexusTab === 'bifrost' && (
          <div className="space-y-6">
            <div className="border border-cyan-500/25 bg-[#030b11] p-5">
              <BifrostFiveGateConsole
                bifrost={runtime.controlPlane?.bifrost ?? null}
                onSetSeal={async (sealed) => {
                  await runtime.setBifrostSeal(sealed);
                  audioEngine.playBifrostSeal(sealed);
                  onTriggerReward(sealed ? 'Heimdall sealed Bifrost bridge' : 'Bifrost bridge opened', 25);
                }}
                onToggleGate={runtime.setBifrostGate}
                onVerifyAllGates={async () => {
                  await runtime.verifyAllBifrostGates();
                  onTriggerReward('All 5 Heimdall gates verified', 30);
                }}
                onCross={async (realm, intentSummary) => {
                  const res = await runtime.crossBifrost(realm, intentSummary);
                  if (res.ok) onTriggerReward(`Bifrost crossing approved (${realm})`, 45);
                  return res;
                }}
              />
            </div>

            <BifrostScrollExperience embedded onTriggerReward={onTriggerReward} />
          </div>
        )}

        {nexusTab === 'git-forge' && (
          <GitForgePanel
            onSendContextToThrone={onSendGitContextToThrone}
            onTriggerReward={onTriggerReward}
          />
        )}

        {nexusTab === 'voice' && (
          <MultivoiceRouterPanel
            onOpenLiveVoice={onOpenLiveVoice}
            onTriggerReward={onTriggerReward}
          />
        )}

        {/* 3-Column Orbital Routing Layout */}
        {nexusTab === 'fabric' && (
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
        )}
      </div>
    </section>
  );
};
