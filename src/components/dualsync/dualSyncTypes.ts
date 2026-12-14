export type VisualPresetId = 'bioluminescent' | 'bolder' | 'quieter';

export interface DualSyncTweaks {
  auraIntensity: number; // 0.25 - 1.5
  tempoMultiplier: number; // 0.5 - 2.0 (1.0 = canonical RAM-linked cadence)
  tiltSensitivity: number; // 0.0 - 1.5
  shaderTrailEnabled: boolean;
  trailDecay: number; // 0.84 - 0.96
  isometricAnatomyVisible: boolean;
  audioEnabled: boolean;
  audioVolume: number; // 0.0 - 1.0
  visualPreset: VisualPresetId;
}

export const DEFAULT_DUAL_SYNC_TWEAKS: DualSyncTweaks = {
  auraIntensity: 1.0,
  tempoMultiplier: 1.0,
  tiltSensitivity: 1.0,
  shaderTrailEnabled: true,
  trailDecay: 0.91,
  isometricAnatomyVisible: true,
  audioEnabled: true,
  audioVolume: 0.65,
  visualPreset: 'bioluminescent'
};

export const TWEAK_PRESETS: Record<VisualPresetId, Partial<DualSyncTweaks>> = {
  bioluminescent: {
    auraIntensity: 1.0,
    tempoMultiplier: 1.0,
    tiltSensitivity: 1.0,
    shaderTrailEnabled: true,
    trailDecay: 0.91,
    isometricAnatomyVisible: true,
    visualPreset: 'bioluminescent'
  },
  bolder: {
    auraIntensity: 1.4,
    tempoMultiplier: 0.85,
    tiltSensitivity: 1.35,
    shaderTrailEnabled: true,
    trailDecay: 0.95,
    isometricAnatomyVisible: true,
    visualPreset: 'bolder'
  },
  quieter: {
    auraIntensity: 0.45,
    tempoMultiplier: 1.25,
    tiltSensitivity: 0.4,
    shaderTrailEnabled: false,
    trailDecay: 0.86,
    isometricAnatomyVisible: false,
    visualPreset: 'quieter'
  }
};

export type AuditSeverity = 'P0' | 'P1' | 'P2' | 'P3';

export interface AuditCheckResult {
  id: string;
  severity: AuditSeverity;
  title: string;
  status: 'PASS' | 'WARN';
  metric: string;
  detail: string;
}

export interface GameRewardEvent {
  id: string;
  label: string;
  xpDelta: number;
  timestamp: number;
}
