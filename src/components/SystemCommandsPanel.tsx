import React, { useState } from 'react';
import { Lock, Maximize2, Minimize2, ScrollText } from 'lucide-react';

interface SystemCommandsPanelProps {
  onInitWorldTree: () => void;
  onSyncAllEngines: () => void;
  onFlushContext: () => void;
  onOptimizeMemory: () => void;
  onRunDiagnostics: () => void;
  onGracefulShutdown?: () => void;
  onOpenBootstrapScript?: () => void;
  onOpenSovereignLaws?: () => void;
}

export const SystemCommandsPanel: React.FC<SystemCommandsPanelProps> = ({
  onInitWorldTree,
  onSyncAllEngines,
  onFlushContext,
  onOptimizeMemory,
  onRunDiagnostics,
  onGracefulShutdown,
  onOpenBootstrapScript,
  onOpenSovereignLaws
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const commands = [
    { label: 'INIT_WORLD_TREE', action: onInitWorldTree },
    { label: 'SYNC_ALL_ENGINES', action: onSyncAllEngines },
    { label: 'FLUSH_CONTEXT', action: onFlushContext },
    { label: 'OPTIMIZE_MEMORY', action: onOptimizeMemory },
    { label: 'RUN_DIAGNOSTICS', action: onRunDiagnostics },
    {
      label: 'SHUTDOWN_GRACEFULLY',
      action: () => {
        if (onGracefulShutdown) {
          onGracefulShutdown();
        } else {
          onRunDiagnostics();
        }
      },
      danger: true
    }
  ];

  return (
    <div
      className="hud-panel hud-glint hud-depth-2 rounded-xl p-3 flex flex-col justify-between h-full group font-mono text-[10px]"
      id="bento-system-commands"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-950/80 pb-1.5 mb-1.5">
        <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
          SYSTEM COMMANDS
        </h3>
        <div className="flex items-center gap-1.5 text-slate-400">
          {onOpenSovereignLaws && (
            <button
              type="button"
              onClick={onOpenSovereignLaws}
              className="hover:text-[#d4af37] p-0.5"
              title="Open Sovereign Laws & Ledger"
              aria-label="Open Sovereign Laws"
            >
              <Lock className="w-3 h-3" />
            </button>
          )}
          {onOpenBootstrapScript && (
            <button
              type="button"
              onClick={onOpenBootstrapScript}
              className="hover:text-cyan-300 p-0.5"
              title="Open Master Bootstrap Script"
              aria-label="Open Master Bootstrap Script"
            >
              <ScrollText className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hover:text-cyan-300 p-0.5"
            title={collapsed ? 'Expand commands' : 'Collapse commands'}
            aria-label={collapsed ? 'Expand commands' : 'Collapse commands'}
          >
            {collapsed ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Command List */}
      {!collapsed ? (
        <div className="space-y-1 my-auto">
          {commands.map((cmd) => (
            <button
              key={cmd.label}
              type="button"
              onClick={cmd.action}
              className={`w-full text-left py-1 px-2 rounded transition-colors flex items-center gap-1.5 group/btn border border-transparent ${
                cmd.danger
                  ? 'text-rose-300 hover:bg-rose-950/40 hover:border-rose-500/40'
                  : 'text-slate-300 hover:bg-cyan-950/40 hover:text-cyan-200 hover:border-cyan-500/30'
              }`}
            >
              <span className={`font-bold group-hover/btn:translate-x-0.5 transition-transform ${
                cmd.danger ? 'text-rose-400' : 'text-cyan-400'
              }`}>
                &gt;
              </span>
              <span className="text-[10px] font-mono tracking-wide font-medium">
                {cmd.label}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="text-[9px] text-slate-500 py-3 text-center">
          6 SOVEREIGN COMMANDS ARMED · CLICK TO EXPAND
        </div>
      )}
    </div>
  );
};
