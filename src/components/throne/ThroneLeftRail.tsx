import React from 'react';
import {
  ArrowUpRight,
  Cloud,
  Layers,
  LogIn,
  MessageSquarePlus,
  RefreshCw,
  Trash2
} from 'lucide-react';
import type { CloudChatThread } from '../../lib/firebase';
import {
  SYSTEM_ARCHITECTURE_LAYERS,
  type SystemArchitectureLayer
} from './throneRoomData';

export interface ThroneSessionItem {
  id: string;
  title: string;
  rolePersona: string;
  turnCount: number;
  cloudSynced: boolean;
}

interface ThroneLeftRailProps {
  sessions: ThroneSessionItem[];
  activeSessionId: string | null;
  loadingThreads: boolean;
  isSignedIn: boolean;
  authBusy: boolean;
  onSignIn: () => void;
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  activeLayerCode: SystemArchitectureLayer['code'];
  onSelectLayer: (layer: SystemArchitectureLayer) => void;
  onLaunchLayerTarget: (layer: SystemArchitectureLayer) => void;
  cloudThreads?: CloudChatThread[];
}

export const ThroneLeftRail: React.FC<ThroneLeftRailProps> = ({
  sessions,
  activeSessionId,
  loadingThreads,
  isSignedIn,
  authBusy,
  onSignIn,
  onNewSession,
  onSelectSession,
  onDeleteSession,
  activeLayerCode,
  onSelectLayer,
  onLaunchLayerTarget
}) => {
  return (
    <aside
      aria-label="Council Sessions and L0-L7 System Architecture"
      className="flex flex-col gap-3 h-full min-h-0"
    >
      {/* SESSION THREADS PANEL */}
      <div className="bg-[#020c13]/88 backdrop-blur-md border border-cyan-500/25 p-3 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onNewSession}
          className="w-full px-3.5 py-2.5 min-h-[40px] bg-[#f2bd62] hover:bg-[#f7cd81] text-[#01070a] font-mono text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
          <span>New Council Session</span>
        </button>

        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400 pt-0.5">
          <span>Session History</span>
          {isSignedIn ? (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Cloud className="w-3 h-3" />
              <span>Firestore</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              <LogIn className="w-3 h-3" />
              <span>Sync Google</span>
            </button>
          )}
        </div>

        <div className="max-h-[168px] overflow-y-auto space-y-1 pr-0.5">
          {loadingThreads ? (
            <div className="py-3 flex items-center justify-center gap-2 text-xs font-mono text-cyan-300">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Loading threads...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-3 px-2 text-xs text-slate-400 leading-relaxed">
              No saved threads yet. Send a message to begin your Council log.
            </div>
          ) : (
            sessions.map((s) => {
              const isActive = activeSessionId === s.id;
              return (
                <div
                  key={s.id}
                  className={`group flex items-center gap-1.5 px-2.5 py-2 border transition-colors ${
                    isActive
                      ? 'border-[#f2bd62]/70 bg-[#121922]'
                      : 'border-cyan-500/15 bg-[#031018]/75 hover:border-cyan-400/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(s.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-xs font-medium text-[#f3e6c8] truncate">{s.title}</div>
                    <div className="text-[10px] font-mono text-slate-400 truncate tabular-nums">
                      {s.rolePersona} · {s.turnCount} turns
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete thread ${s.title}`}
                    onClick={() => onDeleteSession(s.id)}
                    className="p-1 text-slate-500 hover:text-rose-300 opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ISOMETRIC CSS 3D L0–L7 SYSTEM ARCHITECTURE STACK */}
      <div className="flex-1 min-h-0 bg-[#020c13]/88 backdrop-blur-md border border-cyan-500/25 p-3 flex flex-col">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-500/15">
          <div className="flex items-center gap-1.5 text-xs font-heraldic text-[#f3dfb5]">
            <Layers className="w-3.5 h-3.5 text-cyan-300" />
            <span>System Architecture</span>
          </div>
          <span className="text-[10px] font-mono text-slate-400 tabular-nums">L7 → L0</span>
        </div>

        <div className="throne-iso-stack mt-2.5 space-y-1.5 overflow-y-auto pr-0.5 flex-1">
          {SYSTEM_ARCHITECTURE_LAYERS.map((layer) => {
            const isSelected = activeLayerCode === layer.code;
            return (
              <div
                key={layer.code}
                className={`throne-iso-layer flex items-center justify-between gap-2 px-2.5 py-1.5 border ${
                  isSelected
                    ? 'throne-iso-layer-active bg-[#061c28]/95 border-[#f2bd62]/75'
                    : 'bg-[#031018]/80 border-cyan-500/20 hover:border-cyan-300/55'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLayer(layer)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span className="font-semibold" style={{ color: layer.accentHex }}>
                      {layer.code}
                    </span>
                    <span className="text-[#eefcfd] font-sans font-medium truncate">
                      {layer.name}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate pl-6">{layer.detail}</div>
                </button>

                <button
                  type="button"
                  title={layer.actionLabel}
                  aria-label={layer.actionLabel}
                  onClick={() => onLaunchLayerTarget(layer)}
                  className="p-1.5 min-w-[28px] min-h-[28px] flex items-center justify-center border border-cyan-500/25 bg-[#01070a]/90 hover:border-amber-300 text-cyan-300 hover:text-amber-200 cursor-pointer shrink-0"
                >
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
