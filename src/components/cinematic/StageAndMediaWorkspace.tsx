import React, { useEffect, useState } from 'react';
import { Eye, Film, Gamepad2, Zap } from 'lucide-react';
import sceneRootsImg from '../../assets/images/scene_roots_viking_1797282292494.jpg';
import type { ForgeStateSnapshot, HyperFrameScene } from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import {
  DUAL_SYNC_STRATA,
  DualSyncStage,
  type DualSyncStratum,
  type StratumId,
  type StratumModalType
} from '../dualsync/DualSyncStage';
import type { DualSyncTweaks } from '../dualsync/dualSyncTypes';
import { ParallaxStratumBanner } from '../forge/ParallaxStratumBanner';
import { RootsHyperFramesChapter } from '../forge/RootsHyperFramesChapter';
import { MagnitudeInspectorPanel } from '../media/MagnitudeInspectorPanel';
import type { RealmLaunchRequest } from './WorldTreeCinematicHub';

interface StageAndMediaWorkspaceProps {
  requestedTab?: 'webgpu' | 'foundry' | 'magnitude';
  compactHeader?: boolean;
  onFocusMode?: () => void;
  onNavigateRealm?: (req: RealmLaunchRequest) => void;
  activeStratum: DualSyncStratum;
  onSelectStratum: (id: StratumId) => void;
  onOpenStratumModal: (modal: StratumModalType) => void;
  onJumpToChapter: (id: StratumId) => void;
  onPulseSsm: () => void;
  breatheModeActive: boolean;
  breatheDurationCss: string;
  breatheGlowColor: string;
  ramPercent: number;
  energyPulseTrigger: number;
  tweaks: DualSyncTweaks;
  scenes: HyperFrameScene[];
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

export const StageAndMediaWorkspace: React.FC<StageAndMediaWorkspaceProps> = ({
  requestedTab,
  compactHeader = false,
  onFocusMode,
  onNavigateRealm,
  activeStratum,
  onSelectStratum,
  onOpenStratumModal,
  onJumpToChapter,
  onPulseSsm,
  breatheModeActive,
  breatheDurationCss,
  breatheGlowColor,
  ramPercent,
  energyPulseTrigger,
  tweaks,
  scenes,
  onStateUpdated,
  onTriggerReward
}) => {
  const [stageTab, setStageTab] = useState<'webgpu' | 'foundry' | 'magnitude'>(requestedTab || 'webgpu');

  useEffect(() => {
    if (requestedTab) setStageTab(requestedTab);
  }, [requestedTab]);

  const tabBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setStageTab('webgpu');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          stageTab === 'webgpu'
            ? 'bg-purple-400 text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-purple-200'
        }`}
      >
        <Gamepad2 className="w-3.5 h-3.5" />
        <span>WebGPU 3D Stage</span>
      </button>
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setStageTab('foundry');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          stageTab === 'foundry'
            ? 'bg-emerald-400 text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-emerald-200'
        }`}
      >
        <Film className="w-3.5 h-3.5" />
        <span>HyperFrames &amp; FFmpeg</span>
      </button>
      <button
        type="button"
        onClick={() => {
          audioEngine.playClick();
          setStageTab('magnitude');
        }}
        className={`px-3.5 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
          stageTab === 'magnitude'
            ? 'bg-[#f2bd62] text-[#01070a] font-semibold'
            : 'text-slate-300 hover:text-amber-200'
        }`}
      >
        <Eye className="w-3.5 h-3.5" />
        <span>Magnitude QA</span>
      </button>
    </div>
  );

  return (
    <section
      id={compactHeader ? undefined : 'stratum-stage'}
      data-stratum={compactHeader ? undefined : 'stage'}
      aria-labelledby="heading-stage"
      className={
        compactHeader
          ? 'relative w-full bg-[#01070a] py-6 sm:py-8'
          : 'relative w-full bg-[#020a0e]/92 border-b border-cyan-500/20 py-14 lg:py-18'
      }
    >
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {compactHeader ? (
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-cyan-500/20">
            <div className="space-y-1">
              <div className="text-xs font-mono text-purple-300">
                Browser-Native WebGPU SDF · WebMCP · WebCodecs &amp; HyperFrames Foundry
              </div>
              <h1 id="heading-stage" className="font-heraldic text-2xl sm:text-3xl text-[#f3dfb5] leading-tight">
                3D Stage &amp; Media Forge
              </h1>
            </div>
            {tabBar}
          </div>
        ) : (
          <ParallaxStratumBanner
            headingId="heading-stage"
            imageSrc={sceneRootsImg}
            imageAlt="Open Viking VFS roots with bioluminescent cyan data rivers and 3D spatial conduits"
            elevation="Elevation +0000m"
            stratumName="Spatial Roots · WebGPU & Creative Foundry"
            repoTag="WGSL SDF · WebMCP · WebCodecs H.264 · HyperFrames · Genie 4"
            title="03. 3D Stage & Generative Media Forge"
            description="Play and direct the browser-native WebGPU/WebGL2 3D SDF stage with live WebMCP cues and H.264 export, or switch directly into 30fps HyperFrames motion, Editable SVG, Omni 1.2 video, and Genie 4 playable worlds."
            accentClass="text-cyan-300"
            actions={tabBar}
            onFocusMode={onFocusMode}
          />
        )}

        {stageTab === 'webgpu' ? (
          <div className="space-y-4">
            {/* Streamlined Stratum Camera Focus Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#041016] border border-cyan-500/20 p-1 overflow-x-auto no-scrollbar">
                {DUAL_SYNC_STRATA.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playStratumGlide(idx);
                      onSelectStratum(s.id);
                    }}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-mono whitespace-nowrap cursor-pointer ${
                      activeStratum.id === s.id
                        ? 'bg-amber-400/20 text-amber-200 font-semibold'
                        : 'text-slate-400 hover:text-cyan-100'
                    }`}
                  >
                    {s.shortLabel}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onPulseSsm}
                className="px-3.5 py-1.5 min-h-[36px] border border-cyan-400/50 bg-[#041820] hover:bg-cyan-400 text-cyan-200 hover:text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Pulse SSM</span>
              </button>
            </div>

            <DualSyncStage
              activeStratum={activeStratum}
              onSelectStratum={onSelectStratum}
              onOpenStratumModal={onOpenStratumModal}
              onJumpToChapter={onJumpToChapter}
              breatheModeActive={breatheModeActive}
              breatheDurationCss={breatheDurationCss}
              breatheGlowColor={breatheGlowColor}
              ramPercent={ramPercent}
              energyPulseTrigger={energyPulseTrigger}
              tweaks={tweaks}
              onTriggerReward={onTriggerReward}
            />
          </div>
        ) : stageTab === 'foundry' ? (
          <RootsHyperFramesChapter
            compactHeader
            scenes={scenes}
            ramPercent={ramPercent}
            onStateUpdated={onStateUpdated}
            onTriggerReward={onTriggerReward}
          />
        ) : (
          <MagnitudeInspectorPanel
            onNavigateRealm={onNavigateRealm || (() => undefined)}
            onTriggerReward={onTriggerReward}
          />
        )}
      </div>
    </section>
  );
};
