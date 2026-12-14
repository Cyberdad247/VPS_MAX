import React, { type CSSProperties } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import type { HubEndpointNode, HubRealm } from './realmHubData';

interface RealmEndpointConsoleProps {
  realm: HubRealm;
  onLaunch: (realm: HubRealm, node?: HubEndpointNode) => void;
}

export const RealmEndpointConsole: React.FC<RealmEndpointConsoleProps> = ({
  realm,
  onLaunch
}) => {
  const runtime = useCamelotRuntime();
  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);

  return (
    <div
      className="hub-chamfer-console w-full lg:w-[390px] xl:w-[420px] shrink-0 bg-[#020a0e]/90 border transition-colors"
      style={
        {
          '--realm-accent': realm.color,
          borderColor: `color-mix(in srgb, ${realm.color} 42%, transparent)`,
          boxShadow: `0 22px 60px rgba(0, 0, 0, 0.55), inset 0 0 36px color-mix(in srgb, ${realm.color} 5%, transparent)`
        } as CSSProperties
      }
    >
      {/* Header */}
      <div
        className="h-11 px-4 flex items-center justify-between border-b font-mono text-[10px] tracking-[0.14em] text-[#91adb2]"
        style={{
          borderColor: `color-mix(in srgb, ${realm.color} 26%, transparent)`
        }}
      >
        <span>INTEGRATED ENDPOINTS · REALM {realm.index}</span>
        <span className={bifrostSealed ? 'text-rose-400' : 'text-[#64eab8]'}>
          {bifrostSealed ? 'SEALED' : 'SYNCED'}
        </span>
      </div>

      {/* Endpoint Rows */}
      <div className="divide-y divide-cyan-300/12">
        {realm.nodes.map((node, idx) => (
          <button
            key={node.label}
            type="button"
            onClick={() => onLaunch(realm, node)}
            className="group w-full min-h-[60px] px-4 py-2.5 grid grid-cols-[36px_1fr_auto] items-center text-left transition-all duration-200 hover:pl-5 hover:bg-white/[0.04] cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <span
              className="font-heraldic text-xs font-semibold tabular-nums"
              style={{ color: realm.color }}
            >
              0{idx + 1}
            </span>
            <span className="min-w-0 pr-2">
              <strong className="block font-heraldic text-[13px] tracking-wide text-[#eefcfd] truncate">
                {node.label}
              </strong>
              <small className="block font-mono text-[10px] text-[#75969c] truncate">
                {node.uri}
              </small>
            </span>
            <span
              className="font-mono text-[10px] tracking-[0.14em] inline-flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity"
              style={{ color: realm.color }}
            >
              <span>OPEN</span>
              <ArrowUpRight className="w-3 h-3" />
            </span>
          </button>
        ))}
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-cyan-300/12 flex flex-wrap items-center justify-between gap-2 font-mono text-[9px] tracking-[0.1em] text-[#6d8e94] tabular-nums">
        <span>CONTEXT PRESERVED</span>
        <span>AUTH: HEIMDALL</span>
        <span>LATENCY: {realm.latencyMs} MS</span>
      </div>
    </div>
  );
};
