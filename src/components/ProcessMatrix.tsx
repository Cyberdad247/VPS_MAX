import React from 'react';
import { Maximize2, RefreshCw } from 'lucide-react';
import type { CamelotService } from '../types';
import type { LiveProcessRow } from '../runtime/CamelotRuntimeContext';

interface ProcessMatrixProps {
  services: CamelotService[];
  liveProcesses?: LiveProcessRow[];
  onRestartService: (id: string) => void;
  onInspectService: (svc: CamelotService) => void;
  onOpenDetails?: () => void;
}

export const ProcessMatrix: React.FC<ProcessMatrixProps> = ({
  services,
  liveProcesses = [],
  onRestartService,
  onInspectService,
  onOpenDetails
}) => {
  const rows =
    liveProcesses.length > 0
      ? liveProcesses.map((proc) => ({
          id: proc.name,
          name: proc.name,
          pid: String(proc.pid),
          cpu: `${proc.cpu.toFixed(1)}%`,
          ram: proc.ramMB >= 1024 ? `${(proc.ramMB / 1024).toFixed(2)} GB` : `${Math.round(proc.ramMB)} MB`,
          status: proc.status,
          serviceMatch: services.find((s) => proc.name.includes(s.id) || s.unitName.includes(proc.name)) || services[0]
        }))
      : services.map((srv, idx) => ({
          id: srv.id,
          name: srv.unitName.replace('.service', ''),
          pid: String(1040 + idx * 44),
          cpu: `${(1.8 + idx * 0.7).toFixed(1)}%`,
          ram: srv.currentRamMB >= 1024 ? `${(srv.currentRamMB / 1024).toFixed(2)} GB` : `${Math.round(srv.currentRamMB)} MB`,
          status: srv.status.toUpperCase(),
          serviceMatch: srv
        }));

  return (
    <div
      className="hud-panel hud-glint hud-depth-1 rounded-xl p-3 flex flex-col justify-between h-full group font-mono text-[10px]"
      id="bento-process-matrix"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-950/80 pb-1.5 mb-1.5">
        <div>
          <h3 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
            PROCESS MATRIX
          </h3>
          <span className="text-[8.5px] text-slate-400">{rows.length} LIVE UNITS · CLICK TO INSPECT</span>
        </div>
        <button
          type="button"
          onClick={onOpenDetails}
          className="text-slate-400 hover:text-cyan-300 transition-colors p-1"
          title="Open Process Inspector"
          aria-label="Open Process Inspector"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-[195px] overflow-y-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-cyan-950/80 text-[8px] uppercase tracking-wider text-slate-400">
              <th className="pb-1 font-semibold">PROCESS</th>
              <th className="pb-1 font-semibold text-center">PID</th>
              <th className="pb-1 font-semibold text-center">CPU%</th>
              <th className="pb-1 font-semibold text-center">RAM</th>
              <th className="pb-1 font-semibold text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cyan-950/40 text-[9px]">
            {rows.map((proc) => (
              <tr
                key={proc.name}
                className="hover:bg-cyan-950/30 transition-colors cursor-pointer"
                onClick={() => proc.serviceMatch && onInspectService(proc.serviceMatch)}
                title={`Click to inspect ${proc.name}`}
              >
                <td className="py-1 text-cyan-200 font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate max-w-[100px]">{proc.name}</span>
                </td>
                <td className="py-1 text-slate-400 text-center">{proc.pid}</td>
                <td className="py-1 text-slate-300 text-center">{proc.cpu}</td>
                <td className="py-1 text-cyan-300 font-semibold text-center">{proc.ram}</td>
                <td className="py-1 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRestartService(proc.id);
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-emerald-500/40 bg-emerald-950/60 hover:bg-emerald-900 text-emerald-300 text-[8px] font-bold"
                    title={`Restart ${proc.name}`}
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>{proc.status}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
