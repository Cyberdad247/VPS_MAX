import React, { useState } from 'react';
import { Eye, Layers, Move3d } from 'lucide-react';
import { WorldTreeVisual } from '../WorldTreeVisual';
import { ThreeWorldTreeScene } from '../ThreeWorldTreeScene';
import { audioEngine } from '../../utils/audioEngine';
import { WorldTreeSvgAura } from './WorldTreeSvgAura';
import type { DualSyncTweaks } from './dualSyncTypes';

export type StratumId = 'apex' | 'brains' | 'ouroboros' | 'rivers';
export type StratumModalType = 'memcastle' | 'twin_brains' | 'ouroboros' | 'viking';

export interface DualSyncStratum {
  id: StratumId;
  shortLabel: string;
  name: string;
  subTitle: string;
  anatomyTag: string;
  altitude: string;
  datumYPercent: number;
  rotX: number;
  rotY: number;
  panYPercent: number;
  zoomScale: number;
  modal: StratumModalType;
}

export const DUAL_SYNC_STRATA: DualSyncStratum[] = [
  {
    id: 'apex',
    shortLabel: 'Apex',
    name: 'Apex Memcastle & Spires',
    subTitle: '/vfs/mempalace/* · Zero-Trust Gateways',
    anatomyTag: 'Crown · Redis 8.2.1 Palace',
    altitude: '+4500m',
    datumYPercent: 18,
    rotX: 11,
    rotY: -7,
    panYPercent: 10,
    zoomScale: 1.08,
    modal: 'memcastle'
  },
  {
    id: 'brains',
    shortLabel: 'Canopy',
    name: 'Cognitive Canopy & Twin Brains',
    subTitle: 'Open-Notebook · NotebookLM Sink',
    anatomyTag: 'Canopy · Dual Neural Synapses',
    altitude: '+2800m',
    datumYPercent: 40,
    rotX: 15,
    rotY: -11,
    panYPercent: -14,
    zoomScale: 1.14,
    modal: 'twin_brains'
  },
  {
    id: 'ouroboros',
    shortLabel: 'Ouroboros',
    name: 'Axis Trunk & Ouroboros SSM',
    subTitle: '1.58-Bit Ternary Recurrent Loop',
    anatomyTag: 'Xylem · Ternary Core Spine',
    altitude: '+1200m',
    datumYPercent: 60,
    rotX: 18,
    rotY: 9,
    panYPercent: -36,
    zoomScale: 1.18,
    modal: 'ouroboros'
  },
  {
    id: 'rivers',
    shortLabel: 'Roots',
    name: 'Ancient Roots & Emerald Rivers',
    subTitle: '/vfs/refractions/* · Viking DMA Ring',
    anatomyTag: 'Rhizome · Zero-Copy DMA',
    altitude: '+0000m',
    datumYPercent: 82,
    rotX: 9,
    rotY: 4,
    panYPercent: -58,
    zoomScale: 1.1,
    modal: 'viking'
  }
];

interface DualSyncStageProps {
  activeStratum: DualSyncStratum;
  onSelectStratum: (id: StratumId) => void;
  onOpenStratumModal: (modal: StratumModalType) => void;
  onJumpToChapter?: (id: StratumId) => void;
  breatheModeActive: boolean;
  breatheDurationCss: string;
  breatheGlowColor: string;
  ramPercent: number;
  energyPulseTrigger: number;
  mobilePane: '2d' | '3d';
  tweaks: DualSyncTweaks;
}

export const DualSyncStage: React.FC<DualSyncStageProps> = ({
  activeStratum,
  onSelectStratum,
  onOpenStratumModal,
  onJumpToChapter,
  breatheModeActive,
  breatheDurationCss,
  breatheGlowColor,
  ramPercent,
  energyPulseTrigger,
  mobilePane,
  tweaks
}) => {
  const [mouseTilt, setMouseTilt] = useState({ x: 0, y: 0 });
  const [imageError, setImageError] = useState(false);

  const finalRotX = activeStratum.rotX + mouseTilt.y;
  const finalRotY = activeStratum.rotY + mouseTilt.x;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tweaks.tiltSensitivity <= 0.01) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width - 0.5;
    const yRatio = (e.clientY - rect.top) / rect.height - 0.5;
    setMouseTilt({
      x: xRatio * 10 * tweaks.tiltSensitivity,
      y: -yRatio * 8 * tweaks.tiltSensitivity
    });
  };

  const handleMouseLeave = () => {
    setMouseTilt({ x: 0, y: 0 });
  };

  const handleZoneTrigger = (stratumId: StratumId, modal: StratumModalType) => {
    audioEngine.playClick();
    onSelectStratum(stratumId);
    if (onJumpToChapter) {
      onJumpToChapter(stratumId);
    } else {
      onOpenStratumModal(modal);
    }
  };

  return (
    <div className="relative w-full h-[640px] sm:h-[700px] lg:h-[760px] grid grid-cols-1 lg:grid-cols-2 items-stretch bg-[#03090B] border-y border-emerald-500/20">
      {/* LEFT PANE: 2D LIVING ISOMETRIC BLUEPRINT & ANATOMY */}
      <section
        aria-label="2D Blueprint Schematic"
        className={`relative h-full overflow-hidden bg-[#03090B] lg:border-r border-emerald-500/20 flex flex-col ${
          mobilePane === '2d' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Subtle Isometric Botanical Coordinate Grid */}
        {tweaks.isometricAnatomyVisible && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(rgba(16, 185, 129, 0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(34, 211, 238, 0.12) 1px, transparent 1px)',
              backgroundSize: '36px 36px'
            }}
          />
        )}

        {/* Pulsating SVG Aura synced to live RAM utilization tempo */}
        <WorldTreeSvgAura
          ramPercent={ramPercent}
          breatheModeActive={breatheModeActive}
          breatheDurationCss={breatheDurationCss}
          activeStratumId={activeStratum.id}
          variant="blueprint"
          intensity={tweaks.auraIntensity}
        />

        {/* Quiet Top Plane Metadata */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-3 pb-1 text-[11px] font-mono text-slate-400 tabular-nums pointer-events-none">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-emerald-50 font-medium truncate">2.0D Isometric Blueprint</span>
            <span className="text-emerald-900">·</span>
            <span className="text-cyan-300 truncate">{activeStratum.shortLabel}</span>
          </div>
          <span className="text-emerald-400/80 shrink-0">{activeStratum.altitude}</span>
        </div>

        {/* Isometric Technical Anatomy Elevation Rails */}
        {tweaks.isometricAnatomyVisible && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-12 left-3 z-20 hidden sm:flex flex-col justify-between py-4 font-mono text-[10px] tabular-nums"
          >
            {DUAL_SYNC_STRATA.map((s) => {
              const isCurrent = s.id === activeStratum.id;
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-2 transition-all duration-200 ease-out ${
                    isCurrent ? 'text-emerald-300 translate-x-1' : 'text-slate-500'
                  }`}
                >
                  <span
                    className={`h-px transition-all duration-200 ease-out ${
                      isCurrent ? 'w-5 bg-cyan-400' : 'w-2.5 bg-emerald-900'
                    }`}
                  />
                  <span>{s.altitude}</span>
                  {isCurrent && (
                    <span className="text-cyan-300/90 hidden xl:inline">· {s.anatomyTag}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Interactive 2D Vector Schematic */}
        <div className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-3 py-1 overflow-y-auto">
          <div className="w-full max-w-[680px]">
            <WorldTreeVisual
              onOpenMemcastle={() => handleZoneTrigger('apex', 'memcastle')}
              onOpenTwinBrains={() => handleZoneTrigger('brains', 'twin_brains')}
              onOpenOuroboros={() => handleZoneTrigger('ouroboros', 'ouroboros')}
              onOpenViking={() => handleZoneTrigger('rivers', 'viking')}
              onOpenGraphify={() => handleZoneTrigger('brains', 'twin_brains')}
            />
          </div>
        </div>
      </section>

      {/* RIGHT PANE: 3D SPATIAL WORLD TREE CHAMBER (SINGLE WEBGL CENTERPIECE) */}
      <section
        aria-label="3D Spatial World Tree Chamber"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={`relative h-full overflow-hidden bg-[#050E11] flex flex-col ${
          mobilePane === '3d' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Quiet Top Plane Metadata */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-3 pb-1 text-[11px] font-mono text-slate-400 tabular-nums pointer-events-none">
          <div className="flex items-center gap-2 min-w-0">
            <Move3d className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="text-emerald-50 font-medium truncate">3.0D Spatial Chamber</span>
            <span className="text-emerald-900">·</span>
            <span className="text-emerald-300 truncate">{activeStratum.name}</span>
          </div>
          <span className="text-slate-400 shrink-0 hidden sm:inline">
            Pitch {finalRotX.toFixed(1)}° · Yaw {finalRotY.toFixed(1)}°
          </span>
        </div>

        {/* Stereoscopic Perspective Frame */}
        <div
          className="relative flex-1 min-h-0 w-full flex items-center justify-center p-3 sm:p-4"
          style={{ perspective: '1400px' }}
        >
          <div
            className="relative w-full h-full border border-emerald-500/20 overflow-hidden bg-[#030A0C] shadow-[0_20px_60px_rgba(0,0,0,0.65)] transition-transform duration-200 ease-out"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${finalRotX}deg) rotateY(${finalRotY}deg) translateZ(12px)`
            }}
          >
            {/* RAM-Linked Bio-luminescent CSS Backdrop Aura */}
            <div
              className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ease-out ${
                breatheModeActive ? 'world-tree-aura-active' : 'opacity-20'
              }`}
              style={{
                background: `radial-gradient(ellipse at 50% 50%, ${breatheGlowColor} 0%, rgba(6, 78, 59, 0.28) 52%, transparent 80%)`
              }}
            />

            {/* Master World Tree Visual with RAM-Synced CSS Breathing */}
            <div
              className="absolute inset-0 pointer-events-none transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                transform: `translateY(${activeStratum.panYPercent}%) scale(${activeStratum.zoomScale})`,
                transformStyle: 'preserve-3d'
              }}
            >
              <div className={`w-full h-full ${breatheModeActive ? 'world-tree-breathe-active' : ''}`}>
                {!imageError ? (
                  <img
                    src="/assets/aistudio/world-tree-control-center_e74b7536.jpg"
                    onError={() => {
                      setImageError(true);
                    }}
                    alt="Camelot-OS Sovereign World Tree 3D Chamber"
                    className="w-full h-auto min-h-[145%] object-cover object-center pointer-events-none brightness-105 contrast-110 select-none"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-b from-[#062426] via-[#041215] to-[#030A0C] flex items-center justify-center">
                    <div className="text-center font-mono space-y-1">
                      <div className="text-sm font-semibold text-emerald-300">Sovereign World Tree Axis</div>
                      <div className="text-xs text-slate-400">{activeStratum.name}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Pulsating SVG Aura Layered Over the Breathing World Tree */}
            <WorldTreeSvgAura
              ramPercent={ramPercent}
              breatheModeActive={breatheModeActive}
              breatheDurationCss={breatheDurationCss}
              activeStratumId={activeStratum.id}
              variant="spatial"
              intensity={tweaks.auraIntensity}
            />

            {/* Single Unified WebGL Scene: Bioluminescent Spores + GLSL Cursor Trail + Shockwave VFX */}
            <ThreeWorldTreeScene
              energyPulseTrigger={energyPulseTrigger}
              shaderTrailEnabled={tweaks.shaderTrailEnabled}
              trailDecay={tweaks.trailDecay}
              vfxIntensity={tweaks.auraIntensity}
              tiltSensitivity={tweaks.tiltSensitivity}
            />

            {/* Measured Bottom Scrim + Focused Stratum Action */}
            <div className="absolute inset-x-0 bottom-0 z-20 p-4 bg-gradient-to-t from-[#03090B]/92 via-[#03090B]/55 to-transparent flex items-end justify-between gap-3 pointer-events-none">
              <div className="min-w-0 font-mono">
                <div className="text-xs sm:text-sm font-semibold text-emerald-50 truncate">
                  {activeStratum.name}
                </div>
                <div className="text-[11px] text-slate-300 tabular-nums truncate">
                  {activeStratum.subTitle} · Cycle {breatheDurationCss} · RAM {ramPercent}%
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleZoneTrigger(activeStratum.id, activeStratum.modal)}
                className="pointer-events-auto px-3.5 py-2 min-h-[40px] border border-emerald-400/70 bg-[#051418]/85 hover:bg-emerald-500 text-emerald-200 hover:text-[#03090B] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Inspect Stratum</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
