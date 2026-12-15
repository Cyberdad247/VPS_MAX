import React, { useState } from 'react';
import {
  Film,
  Gamepad2,
  HardDrive,
  Layers,
  Scissors,
  Video
} from 'lucide-react';
import sceneRootsImg from '../../assets/images/scene_roots_viking_1797282292494.jpg';
import type {
  ForgeStateSnapshot,
  HyperFrameScene
} from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import {
  EditableSvgStudio,
  GenieWorldPortal,
  OmniVideoAnimator
} from '../multimodal/RootsCreativeFoundry';
import { FfmpegSkillWorkbench } from '../media/FfmpegSkillWorkbench';
import { HyperFramesNleStudio } from '../media/hyperframes/HyperFramesNleStudio';
import { ParallaxStratumBanner } from './ParallaxStratumBanner';

interface RootsHyperFramesChapterProps {
  scenes: HyperFrameScene[];
  ramPercent: number;
  compactHeader?: boolean;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const VFS_CHANNELS = [
  { path: '/vfs/mempalace/', hex: '0x7F3A9C00', rate: '428 MB/s', role: 'Vector Nodes · Lady Mnemosyne', latency: '0.73 ms' },
  { path: '/vfs/refractions/', hex: '0x7F3A9D40', rate: '312 MB/s', role: 'Persona Templates · Lady Alexandria', latency: '0.96 ms' },
  { path: '/.agent/queue/', hex: '0x7F3A9E80', rate: '198 MB/s', role: 'Symbollect Handoff Ring', latency: '1.01 ms' }
];

export const RootsHyperFramesChapter: React.FC<RootsHyperFramesChapterProps> = ({
  scenes,
  ramPercent,
  compactHeader = false,
  onStateUpdated,
  onTriggerReward
}) => {
  const [foundryMode, setFoundryMode] = useState<'hyperframes' | 'ffmpeg' | 'svg' | 'video' | 'genie'>(
    'hyperframes'
  );
  const [activeVfsPath, setActiveVfsPath] = useState<string>(VFS_CHANNELS[0].path);
  const [ffmpegSeedArtifactId, setFfmpegSeedArtifactId] = useState<string | null>(null);

  const selectedVfs = VFS_CHANNELS.find((c) => c.path === activeVfsPath) || VFS_CHANNELS[0];

  const modeBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      {[
        { id: 'hyperframes' as const, label: 'HyperFrames 30fps', icon: Film },
        { id: 'ffmpeg' as const, label: 'FFmpeg Skill', icon: Scissors },
        { id: 'svg' as const, label: 'Editable SVG Layers', icon: Layers },
        { id: 'video' as const, label: 'Omni 1.2 Video', icon: Video },
        { id: 'genie' as const, label: 'Genie 4 World', icon: Gamepad2 }
      ].map((mode) => {
        const Icon = mode.icon;
        const active = foundryMode === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setFoundryMode(mode.id);
            }}
            className={`px-3 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-emerald-500 text-[#01070a] font-semibold'
                : 'text-slate-300 hover:text-emerald-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{mode.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      id="chapter-rivers"
      data-chapter="rivers"
      aria-labelledby="heading-rivers"
      className={
        compactHeader
          ? 'relative w-full'
          : 'relative w-full bg-[#020a0e] border-b border-cyan-500/20 py-16 lg:py-20'
      }
    >
      <div className={compactHeader ? 'space-y-6' : 'max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8'}>
        {compactHeader ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-cyan-300">
              Open Viking VFS · 30fps HyperFrames, Editable SVG, Omni 1.2 Video &amp; Genie 4
            </div>
            {modeBar}
          </div>
        ) : (
          <ParallaxStratumBanner
            headingId="heading-rivers"
            imageSrc={sceneRootsImg}
            imageAlt="Open Viking VFS roots with bioluminescent cyan data rivers and longships"
            elevation="Elevation +0000m"
            stratumName="Ancient Roots · Open Viking VFS Rivers"
            repoTag="hyperframes · Editable SVG · Omni 1.2 Video · Genie 4 Worlds"
            title="04. Open Viking VFS & Generative Creative Foundry"
            description="Explore bare-metal VFS root channels and switch seamlessly between deterministic 30fps HyperFrames motion, editable SVG layers, Omni 1.2 image-to-video, and Genie 4 real-time playable worlds."
            accentClass="text-cyan-300"
            actions={modeBar}
          />
        )}

        {/* Open Viking VFS Root Mount Bar */}
        <div className="border border-cyan-500/20 bg-[#041016] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-amber-300 flex items-center gap-1.5 mr-1">
              <HardDrive className="w-3.5 h-3.5 text-cyan-300" />
              <span>VFS Mounts</span>
            </span>
            {VFS_CHANNELS.map((ch) => (
              <button
                key={ch.path}
                type="button"
                onClick={() => setActiveVfsPath(ch.path)}
                className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                  activeVfsPath === ch.path
                    ? 'border-cyan-400 bg-[#081d27] text-cyan-100 font-semibold'
                    : 'border-cyan-500/15 bg-[#01070a] text-slate-400 hover:text-cyan-100'
                }`}
              >
                {ch.path}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-300 tabular-nums">
            <span className="text-cyan-300">{selectedVfs.hex}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedVfs.role}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300">{selectedVfs.rate}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedVfs.latency}</span>
          </div>
        </div>

        {/* ==================== MODE 1: HYPERFRAMES NLE STUDIO ==================== */}
        {foundryMode === 'hyperframes' && (
          <HyperFramesNleStudio
            scenes={scenes}
            ramPercent={ramPercent}
            onStateUpdated={onStateUpdated}
            onTriggerReward={onTriggerReward}
            onSendToFfmpeg={(artifactId) => {
              setFfmpegSeedArtifactId(artifactId);
              setFoundryMode('ffmpeg');
            }}
          />
        )}

        {/* ==================== MODE 2: FFMPEG SKILL PIPELINE ==================== */}
        {foundryMode === 'ffmpeg' && (
          <FfmpegSkillWorkbench
            initialArtifactId={ffmpegSeedArtifactId}
            onTriggerReward={onTriggerReward}
          />
        )}

        {/* ==================== MODE 3: EDITABLE SVG LAYERS STUDIO ==================== */}
        {foundryMode === 'svg' && <EditableSvgStudio onTriggerReward={onTriggerReward} />}

        {/* ==================== MODE 4: OMNI 1.2 IMAGE-TO-VIDEO ANIMATOR ==================== */}
        {foundryMode === 'video' && <OmniVideoAnimator onTriggerReward={onTriggerReward} />}

        {/* ==================== MODE 5: GENIE 4 PLAYABLE WORLDS PORTAL ==================== */}
        {foundryMode === 'genie' && <GenieWorldPortal onTriggerReward={onTriggerReward} />}
      </div>
    </section>
  );
};
