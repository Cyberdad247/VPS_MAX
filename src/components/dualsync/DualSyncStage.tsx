import React from 'react';
import type { DualSyncTweaks } from './dualSyncTypes';
import { WorldTree3DGameStage } from '../game/WorldTree3DGameStage';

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
  tweaks: DualSyncTweaks;
  onTriggerReward?: (label: string, xpDelta: number) => void;
}

export const DualSyncStage: React.FC<DualSyncStageProps> = ({
  activeStratum,
  onSelectStratum,
  onOpenStratumModal,
  onJumpToChapter,
  ramPercent,
  energyPulseTrigger,
  tweaks,
  onTriggerReward
}) => {
  return (
    <WorldTree3DGameStage
      activeStratum={activeStratum}
      onSelectStratum={onSelectStratum}
      onOpenStratumModal={onOpenStratumModal}
      onJumpToChapter={onJumpToChapter}
      ramPercent={ramPercent}
      energyPulseTrigger={energyPulseTrigger}
      tweaks={tweaks}
      onTriggerReward={onTriggerReward}
    />
  );
};
