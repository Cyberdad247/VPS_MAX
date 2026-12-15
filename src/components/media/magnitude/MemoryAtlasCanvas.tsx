import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Layers } from 'lucide-react';

export interface AtlasLeafNode {
  id: string;
  label: string;
  weight: number;
  metricText: string;
  detailLines: string[];
  color: string;
}

export interface AtlasProjection {
  id: string;
  name: string;
  summary: string;
  accent: string;
  children: AtlasLeafNode[];
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface HitRegion {
  rect: Rect;
  kind: 'projection' | 'leaf';
  projectionId: string;
  leaf?: AtlasLeafNode;
}

interface TooltipState {
  x: number;
  y: number;
  title: string;
  lines: string[];
}

function layoutStrip(
  items: Array<{ id: string; weight: number }>,
  bounds: Rect,
  horizontal: boolean
): Map<string, Rect> {
  const result = new Map<string, Rect>();
  const total = items.reduce((acc, it) => acc + Math.max(1, it.weight), 0);
  if (total <= 0 || bounds.width <= 0 || bounds.height <= 0) return result;

  let cursor = horizontal ? bounds.x : bounds.y;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const ratio = Math.max(1, item.weight) / total;
    const isLast = i === items.length - 1;
    if (horizontal) {
      const w = isLast ? bounds.x + bounds.width - cursor : bounds.width * ratio;
      result.set(item.id, { x: cursor, y: bounds.y, width: Math.max(0, w), height: bounds.height });
      cursor += w;
    } else {
      const h = isLast ? bounds.y + bounds.height - cursor : bounds.height * ratio;
      result.set(item.id, { x: bounds.x, y: cursor, width: bounds.width, height: Math.max(0, h) });
      cursor += h;
    }
  }
  return result;
}

interface MemoryAtlasCanvasProps {
  projections: AtlasProjection[];
  onInspectNode?: (projectionName: string, leaf: AtlasLeafNode | null) => void;
}

export const MemoryAtlasCanvas: React.FC<MemoryAtlasCanvasProps> = ({
  projections,
  onInspectNode
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitRegionsRef = useRef<HitRegion[]>([]);
  const [focusedProjectionId, setFocusedProjectionId] = useState<string | null>(null);
  const [selectedLeaf, setSelectedLeaf] = useState<AtlasLeafNode | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const activeProjection = useMemo(
    () => projections.find((p) => p.id === focusedProjectionId) || null,
    [projections, focusedProjectionId]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 760;
    const height = 340;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#01070a';
    ctx.fillRect(0, 0, width, height);

    const regions: HitRegion[] = [];
    const pad = 10;
    const rootBounds: Rect = { x: pad, y: pad, width: width - pad * 2, height: height - pad * 2 };

    if (!activeProjection) {
      const projItems = projections.map((p) => ({
        id: p.id,
        weight: Math.max(10, p.children.reduce((s, c) => s + Math.max(1, c.weight), 0))
      }));
      const projRects = layoutStrip(projItems, rootBounds, width >= 540);

      for (const proj of projections) {
        const box = projRects.get(proj.id);
        if (!box || box.width < 12 || box.height < 12) continue;

        const inset: Rect = {
          x: box.x + 4,
          y: box.y + 4,
          width: Math.max(0, box.width - 8),
          height: Math.max(0, box.height - 8)
        };

        ctx.fillStyle = '#041016';
        ctx.fillRect(inset.x, inset.y, inset.width, inset.height);
        ctx.strokeStyle = proj.accent;
        ctx.lineWidth = 1.25;
        ctx.strokeRect(inset.x, inset.y, inset.width, inset.height);

        ctx.fillStyle = '#f3dfb5';
        ctx.font = '600 12px monospace';
        ctx.fillText(proj.name, inset.x + 10, inset.y + 20, Math.max(20, inset.width - 20));
        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 10px monospace';
        ctx.fillText(proj.summary, inset.x + 10, inset.y + 36, Math.max(20, inset.width - 20));

        regions.push({ rect: inset, kind: 'projection', projectionId: proj.id });

        const childArea: Rect = {
          x: inset.x + 8,
          y: inset.y + 46,
          width: Math.max(0, inset.width - 16),
          height: Math.max(0, inset.height - 54)
        };
        const childRects = layoutStrip(
          proj.children.map((c) => ({ id: c.id, weight: c.weight })),
          childArea,
          childArea.width > childArea.height
        );

        for (const leaf of proj.children) {
          const lb = childRects.get(leaf.id);
          if (!lb || lb.width < 10 || lb.height < 10) continue;
          const cell: Rect = {
            x: lb.x + 2,
            y: lb.y + 2,
            width: Math.max(0, lb.width - 4),
            height: Math.max(0, lb.height - 4)
          };
          ctx.fillStyle = leaf.color;
          ctx.globalAlpha = 0.24;
          ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = leaf.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(cell.x, cell.y, cell.width, cell.height);

          if (cell.width > 54 && cell.height > 26) {
            ctx.fillStyle = '#e2e8f0';
            ctx.font = '600 10px monospace';
            ctx.fillText(leaf.label, cell.x + 6, cell.y + 15, cell.width - 12);
            if (cell.height > 38) {
              ctx.fillStyle = '#94a3b8';
              ctx.font = '400 10px monospace';
              ctx.fillText(leaf.metricText, cell.x + 6, cell.y + 29, cell.width - 12);
            }
          }
          regions.push({ rect: cell, kind: 'leaf', projectionId: proj.id, leaf });
        }
      }
    } else {
      const leafRects = layoutStrip(
        activeProjection.children.map((c) => ({ id: c.id, weight: c.weight })),
        rootBounds,
        true
      );
      for (const leaf of activeProjection.children) {
        const lb = leafRects.get(leaf.id);
        if (!lb || lb.width < 8 || lb.height < 8) continue;
        const cell: Rect = {
          x: lb.x + 4,
          y: lb.y + 4,
          width: Math.max(0, lb.width - 8),
          height: Math.max(0, lb.height - 8)
        };
        const isSelected = selectedLeaf?.id === leaf.id;
        ctx.fillStyle = leaf.color;
        ctx.globalAlpha = isSelected ? 0.36 : 0.22;
        ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = isSelected ? '#f2bd62' : leaf.color;
        ctx.lineWidth = isSelected ? 2 : 1.2;
        ctx.strokeRect(cell.x, cell.y, cell.width, cell.height);

        if (cell.width > 42 && cell.height > 32) {
          ctx.fillStyle = '#fef3c7';
          ctx.font = '600 12px monospace';
          ctx.fillText(leaf.label, cell.x + 10, cell.y + 22, cell.width - 20);
          ctx.fillStyle = '#a5f3fc';
          ctx.font = '500 11px monospace';
          ctx.fillText(leaf.metricText, cell.x + 10, cell.y + 40, cell.width - 20);
          leaf.detailLines.slice(0, 3).forEach((line, idx) => {
            if (cell.height > 62 + idx * 16) {
              ctx.fillStyle = '#cbd5e1';
              ctx.font = '400 10px monospace';
              ctx.fillText(line, cell.x + 10, cell.y + 60 + idx * 16, cell.width - 20);
            }
          });
        }
        regions.push({ rect: cell, kind: 'leaf', projectionId: activeProjection.id, leaf });
      }
    }

    hitRegionsRef.current = regions;
  }, [activeProjection, projections, selectedLeaf?.id]);

  const hitTest = (clientX: number, clientY: number): HitRegion | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const matches = hitRegionsRef.current.filter(
      (r) => x >= r.rect.x && x <= r.rect.x + r.rect.width && y >= r.rect.y && y <= r.rect.y + r.rect.height
    );
    return matches.find((m) => m.kind === 'leaf') || matches[0] || null;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    if (!hit || !canvas) {
      setTooltip(null);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const proj = projections.find((p) => p.id === hit.projectionId);
    if (hit.leaf) {
      setTooltip({
        x: Math.min(rect.width - 220, Math.max(8, e.clientX - rect.left + 12)),
        y: Math.min(rect.height - 90, Math.max(8, e.clientY - rect.top + 12)),
        title: hit.leaf.label,
        lines: [hit.leaf.metricText, ...hit.leaf.detailLines.slice(0, 2)]
      });
    } else if (proj) {
      setTooltip({
        x: Math.min(rect.width - 220, Math.max(8, e.clientX - rect.left + 12)),
        y: Math.min(rect.height - 90, Math.max(8, e.clientY - rect.top + 12)),
        title: proj.name,
        lines: [proj.summary, 'Click to drill into segments']
      });
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;
    const proj = projections.find((p) => p.id === hit.projectionId);
    if (!activeProjection) {
      setFocusedProjectionId(hit.projectionId);
      setSelectedLeaf(hit.leaf || null);
      onInspectNode?.(proj?.name || hit.projectionId, hit.leaf || null);
    } else if (hit.leaf) {
      setSelectedLeaf(hit.leaf);
      onInspectNode?.(activeProjection.name, hit.leaf);
    }
  };

  return (
    <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-mono">
          <Layers className="w-3.5 h-3.5 text-cyan-300" />
          <span className="text-amber-200 font-semibold">ACN Memory &amp; Strata Atlas</span>
          <span aria-hidden="true" className="text-slate-500">/</span>
          <button
            type="button"
            onClick={() => {
              setFocusedProjectionId(null);
              setSelectedLeaf(null);
            }}
            className="text-cyan-300 hover:text-cyan-100 underline-offset-2 hover:underline cursor-pointer"
          >
            Root
          </button>
          {activeProjection && (
            <>
              <span aria-hidden="true" className="text-slate-500">/</span>
              <span className="text-emerald-200">{activeProjection.name}</span>
            </>
          )}
        </div>

        {activeProjection && (
          <button
            type="button"
            onClick={() => {
              setFocusedProjectionId(null);
              setSelectedLeaf(null);
            }}
            className="px-2.5 py-1 min-h-[30px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-[11px] font-mono text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-3 h-3" />
            <span>Back to Root</span>
          </button>
        )}
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setTooltip(null)}
          onClick={handleClick}
          className="w-full h-[340px] block border border-cyan-500/20 bg-[#01070a] cursor-crosshair"
        />
        {tooltip && (
          <div
            className="pointer-events-none absolute z-20 w-[210px] border border-cyan-400/50 bg-[#020b10]/95 p-2.5 text-[11px] font-mono space-y-0.5"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <div className="text-amber-200 font-semibold truncate">{tooltip.title}</div>
            {tooltip.lines.map((line, i) => (
              <div key={i} className="text-slate-300 truncate">
                {line}
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedLeaf && (
        <div className="border border-cyan-500/20 bg-[#01070a] p-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div>
            <span className="text-amber-200 font-semibold">{selectedLeaf.label}</span>
            <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
            <span className="text-cyan-200">{selectedLeaf.metricText}</span>
          </div>
          <div className="text-[11px] text-slate-400">{selectedLeaf.detailLines.join(' · ')}</div>
        </div>
      )}
    </div>
  );
};
