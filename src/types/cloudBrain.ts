import type { ControlPlaneSnapshot } from './controlPlane';

export type KnightStance = 'AUTONOMOUS' | 'DEFENSIVE' | 'OVERCLOCK';

export type StratumLayerId =
  | 'L7_ETHEREAL'
  | 'L6_GOVERNANCE'
  | 'L5_AGENTIC'
  | 'L4_SEMANTIC'
  | 'L3_NEURAL'
  | 'L2_KINETIC'
  | 'L1_SUBSTRATE';

export interface PersonaKnight {
  id: string;
  name: string;
  title: string;
  layer: StratumLayerId;
  role: string;
  stance: KnightStance;
  status: 'ACTIVE' | 'IDLE' | 'OVERCLOCKED' | 'VERIFYING';
  level: number;
  xp: number;
  nextLevelXp: number;
  vramMB: number;
  assignedTasks: number;
  tasksCompleted: number;
  accentColor: string;
  glyph: string;
  quip: string;
  lastActive: string;
}

export interface LootArtifact {
  id: string;
  name: string;
  rarity: 'COMMON' | 'RARE' | 'MYTHIC' | 'SOVEREIGN';
  stratum: string;
  effect: string;
  bonusRamMB: number;
  claimed: boolean;
  droppedAt: string;
  droppedBy: string;
}

export interface AutonomousQuest {
  id: string;
  title: string;
  description: string;
  assignedKnightId: string;
  layer: StratumLayerId;
  status: 'ACTIVE' | 'COMPLETED' | 'VERIFYING';
  progress: number;
  rewardXp: number;
  hoursSaved: number;
}

export interface ProvenanceEntry {
  id: string;
  sequence: number;
  timestamp: string;
  actor: string;
  action: string;
  level: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command';
  hash: string;
  z3Status: 'PROVED' | 'ATTESTED' | 'PENDING';
}

export interface CloudBrainTopology {
  localSharePercent: number;
  cloudSharePercent: number;
  localLatencyUs: number;
  cloudContextTokens: number;
  bifrostThroughputMBs: number;
  kyberEncryption: 'KYBER-768 + mTLS';
  toonCompressionRatio: number;
  leechLatticeCoords: number;
  ternaryMatrix: number[][];
  ternaryState: -1 | 0 | 1;
  redisMemcastleUsedMB: number;
  redisMemcastleKeys: number;
  vfsTiers: {
    l0IndexCards: number;
    l1SemanticAsts: number;
    l2BlockPayloads: number;
    driftPercent: number;
  };
  sevenStageStation: number;
  hoursSavedTotal: number;
  sovereignTier: string;
  totalXp: number;
}

export interface CloudBrainSnapshot {
  authorityEpoch: number;
  sequence: number;
  timestamp: string;
  host: {
    hostname: string;
    ip: string;
    cpuUsagePercent: number;
    ramUsedMB: number;
    ramCapMB: number;
    ramHardLimitMB: number;
    storageUsedPercent: number;
    uptimeSeconds: number;
  };
  topology: CloudBrainTopology;
  knights: PersonaKnight[];
  quests: AutonomousQuest[];
  loot: LootArtifact[];
  provenance: ProvenanceEntry[];
  controlPlane?: ControlPlaneSnapshot;
}
