import React, { useEffect, type CSSProperties } from 'react';
import { ArrowRight, Compass, Lock, ShieldCheck, X } from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { useFirebaseAuth } from '../../runtime/FirebaseAuthContext';
import type { HubEndpointNode, HubHandoffTarget, HubRealm } from './realmHubData';

interface SecureLaunchDrawerProps {
  realm: HubRealm | null;
  node: HubEndpointNode | null;
  routeLabel?: string;
  routeUri?: string;
  targetOverride?: HubHandoffTarget | null;
  onClose: () => void;
  onExecuteTarget: (target: HubHandoffTarget, label: string) => void;
}

export const SecureLaunchDrawer: React.FC<SecureLaunchDrawerProps> = ({
  realm,
  node,
  routeLabel,
  routeUri,
  targetOverride,
  onClose,
  onExecuteTarget
}) => {
  const runtime = useCamelotRuntime();
  const { user } = useFirebaseAuth();

  useEffect(() => {
    if (!realm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [realm, onClose]);

  if (!realm) return null;

  const bifrostSealed = Boolean(runtime.controlPlane?.bifrost.sealed);
  const heading = node?.label || routeLabel || realm.system;
  const activeUri = node?.uri || routeUri || `${realm.id}://workspace`;
  const description =
    node?.description ||
    `Opening a sovereign session inside the Camelot-VPS shared context envelope for ${realm.name}.`;
  const resolvedTarget: HubHandoffTarget =
    targetOverride || node?.target || realm.defaultTarget;

  const handleLaunch = () => {
    onExecuteTarget(resolvedTarget, heading);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Secure handoff for ${heading}`}
      className="fixed inset-0 z-50 bg-[#000305]/80 flex justify-end"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-[520px] h-full overflow-y-auto p-6 sm:p-10 border-l bg-gradient-to-br from-[#071319] via-[#040c10] to-[#020608] shadow-[-28px_0_80px_rgba(0,0,0,0.9)] flex flex-col justify-between gap-8"
        style={
          {
            '--realm-accent': realm.color,
            borderColor: `color-mix(in srgb, ${realm.color} 55%, transparent)`
          } as CSSProperties
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-6">
          {/* Top bar */}
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-[0.26em] text-[#6fe0f3]">
              SECURE HANDOFF · REALM {realm.index}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-[11px] tracking-[0.12em] text-[#84a6ad] hover:text-white border border-cyan-500/20 hover:border-cyan-400/50 transition-colors cursor-pointer"
            >
              <span>CLOSE</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Heading */}
          <div className="space-y-2.5">
            <h2 className="font-heraldic text-3xl sm:text-4xl font-medium text-[#f1dcaf] leading-tight">
              {heading}
            </h2>
            <p className="font-mono text-xs text-[#55dff5]">{activeUri}</p>
            <p className="text-sm text-[#9bb3b8] leading-relaxed">{description}</p>
          </div>

          {/* Handoff verification matrix */}
          <div className="grid grid-cols-3 border border-[#193d46] divide-x divide-[#193d46] bg-[#020a0e]/80">
            <div className="p-3.5 space-y-1.5">
              <span className="block font-mono text-[9px] tracking-[0.14em] text-[#6e8c92]">
                IDENTITY
              </span>
              <strong className="block font-mono text-xs text-[#5ce6b2] truncate">
                {user ? 'AUTH VERIFIED' : 'SOVEREIGN'}
              </strong>
            </div>
            <div className="p-3.5 space-y-1.5">
              <span className="block font-mono text-[9px] tracking-[0.14em] text-[#6e8c92]">
                CONTEXT
              </span>
              <strong className="block font-mono text-xs text-[#5ce6b2]">HYDRATED</strong>
            </div>
            <div className="p-3.5 space-y-1.5">
              <span className="block font-mono text-[9px] tracking-[0.14em] text-[#6e8c92]">
                ROUTE
              </span>
              <strong
                className={`block font-mono text-xs ${
                  bifrostSealed ? 'text-rose-400' : 'text-[#5ce6b2]'
                }`}
              >
                {bifrostSealed ? 'GATE SEALED' : 'ENCRYPTED'}
              </strong>
            </div>
          </div>

          {/* Terminal sequence */}
          <div className="p-5 bg-[#010405] border border-[#15333b] font-mono text-xs leading-relaxed text-[#7fa0a7] space-y-1">
            <p>&gt; heimdall.verify(identity) ... ok</p>
            <p>&gt; mempalace.mount(context) ... hydrated</p>
            <p>&gt; bifrost.route(&quot;{activeUri}&quot;)</p>
            <p
              className="pt-1 font-semibold flex items-center gap-2"
              style={{ color: bifrostSealed ? '#fb7185' : realm.color }}
            >
              {bifrostSealed ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>BIFROST GATE SEALED — UNSEAL IN CONTROL DOCK</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>SESSION READY_</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleLaunch}
            className="w-full px-5 py-3.5 min-h-[48px] border bg-[#031015] hover:bg-white/[0.06] text-[#eefcfd] font-mono text-xs tracking-[0.16em] flex items-center justify-between transition-all cursor-pointer"
            style={{
              borderColor: `color-mix(in srgb, ${realm.color} 72%, transparent)`,
              boxShadow: `inset 0 0 22px color-mix(in srgb, ${realm.color} 10%, transparent)`
            }}
          >
            <span className="truncate pr-3">LAUNCH {heading.toUpperCase()}</span>
            <ArrowRight className="w-4 h-4 shrink-0" style={{ color: realm.color }} />
          </button>

          {resolvedTarget.kind !== 'chapter' && (
            <button
              type="button"
              onClick={() => {
                onExecuteTarget({ kind: 'chapter', chapterId: realm.chapterId }, realm.name);
                onClose();
              }}
              className="w-full px-4 py-2.5 min-h-[42px] border border-cyan-500/25 bg-[#020a0e] hover:border-cyan-400/50 text-cyan-200 font-mono text-[11px] tracking-[0.12em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>DESCEND TO {realm.name.toUpperCase()} STRATUM</span>
            </button>
          )}

          <p className="font-mono text-[10px] leading-relaxed text-[#5e7c82]">
            Shared context envelope preserved across Memcastle, Twin Brains, Hermes Memory, and Open Viking VFS roots.
          </p>
        </div>
      </aside>
    </div>
  );
};
