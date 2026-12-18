export type KnightRiskTier = 'T1' | 'T2' | 'T3' | 'T4';
export type CognitionCeiling = 'L1' | 'L2' | 'L3' | 'L4';

export interface ContractSetInfo {
  id: 'vps-runtime-root' | 'legacy-schema-pack' | 'v3-persona-mirror';
  glob: string;
  status: 'binding-runtime' | 'grandfathered' | 'reforge-candidate';
  schemaCount: number;
  sha256: string;
}

export interface ContractRegistrySnapshot {
  registryVersion: 'camelot-contract-registry/1';
  baseline: string;
  authoritySemantics: 'contract-registry-not-authority';
  lockFile: string;
  sourceLockAlgorithm: 'git-blob-sha1';
  releaseDigestAlgorithm: 'sha256';
  releaseDigest: string;
  requiredFeatures: string[];
  silentWireCompatibility: boolean;
  verifiedAt: string;
  sets: ContractSetInfo[];
}

export interface KnightAdmissionRecord {
  knightId: string;
  personaId: string;
  canonicalName: string;
  packageId: string;
  soulRef: string;
  tenantScope: string;
  workspaceScope: string;
  maxRiskTier: KnightRiskTier;
  maxCognitionCeiling: CognitionCeiling;
  allowedRunes: string[];
  allowedPills: string[];
  signerKeyId: string;
  revoked: boolean;
  revokedReason?: string | null;
  admittedAt: string;
}

export interface CompiledSpark {
  schema_version: 'camelot-spark/1';
  object_id: string;
  tenant_id: string;
  workspace_id: string;
  issuer_id: string;
  issued_at: string;
  not_before: string;
  expires_at: string;
  lifecycle: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'SUPERSEDED';
  derived_from: string[];
  persona_id: string;
  soul_ref: string;
  quest_ref: string;
  task_ref: string;
  context_sources: string[];
  token_budget: number;
  allowed_runes: string[];
  allowed_pills: string[];
  cognition_ceiling: CognitionCeiling;
  authority_semantics: 'spark-not-authority';
  integrity: {
    canonicalization: 'camelot-c14n-json/1';
    digest_algorithm: 'sha256';
    digest: string;
    signature_algorithm: 'ed25519';
    signature_domain: string;
    signer_key_id: string;
    signature: string;
  };
}

export type GlyphOperatorName =
  | 'SEPARATOR'
  | 'COMPOSE'
  | 'TRANSFORM'
  | 'COMPARE'
  | 'PREFER'
  | 'IMPLIES'
  | 'OPEN_GROUP'
  | 'CLOSE_GROUP'
  | 'COLON'
  | 'VERSION'
  | 'DIGEST'
  | 'QUALIFIED'
  | 'CONDITIONAL'
  | 'REJECTED_BASELINE'
  | 'PROVISIONAL'
  | 'UNRESOLVED'
  | 'CONTESTED'
  | 'REVISIT'
  | 'DOT';

export interface GlyphToken {
  kind: 'ATOM' | 'OPERATOR';
  value: string;
  symbol?: string;
}

export interface GlyphAst {
  grammar: 'camelot-nukg-glyph/1';
  authority_semantics: 'glyph-not-authority';
  raw: string;
  normalized: string;
  normalized_sha256: string;
  tokenCount: number;
  groupDepthMax: number;
  tokens: GlyphToken[];
}

export interface CloudBrainServiceItem {
  id: string;
  name: string;
  version: string;
  role: string;
  endpoint: string;
  status: 'HEALTHY' | 'DEGRADED' | 'RESTARTING';
  latencyMs: number;
  memoryMB: number;
  lastCheckedAt: string;
}

export type MeshStreamClass = 'live' | 'retry' | 'evidence';

export interface SymbollectPacket {
  entryId: string;
  queue: string;
  fromKnight: string;
  toKnight: string;
  verb: string;
  payloadSummary: string;
  codec: 'symbollect/1';
  compressedBytes: number;
  rawBytes: number;
  acked: boolean;
  quarantined: boolean;
  quarantineReason?: string;
  createdAt: string;
}

export interface MeshPendingSummary {
  queue: string;
  stream: string;
  streamClass: MeshStreamClass;
  maxLenTarget: number;
  group: 'mesh-brokers';
  group_exists: boolean;
  pending_count: number;
  oldest_entry_id: string | null;
  oldest_age_seconds: number;
  oldest_idle_seconds: number;
  oldest_delivery_attempts: number;
  per_consumer: Record<string, number>;
  stream_length: number;
  recent_packets: SymbollectPacket[];
}

export interface RetentionStreamEntry {
  stream: string;
  streamClass: MeshStreamClass;
  beforeLength: number;
  afterLength: number;
  maxLenTarget: number;
  exportedCount: number;
  trimmedCount: number;
  pelGuardedCount: number;
}

export interface RetentionReport {
  dryRun: boolean;
  executedAt: string;
  failClosedStatus: 'PASS' | 'BLOCKED';
  totalExported: number;
  totalTrimmed: number;
  pelGuardedSkipped: number;
  entries: RetentionStreamEntry[];
}

export type BifrostGateId = 'identity' | 'integrity' | 'intent' | 'payload' | 'access';
export type BifrostTargetRealm = 'multivoice' | 'gods-eye-view' | 'worldmonitor' | 'universal-llm' | 'git-forge';

export interface BifrostGateStatus {
  id: BifrostGateId;
  label: string;
  verified: boolean;
  detail: string;
  checkedAt: string;
}

export interface BifrostCrossingReceipt {
  id: string;
  realm: BifrostTargetRealm;
  routeAdapter: string;
  intentSummary: string;
  verdict: 'APPROVED' | 'DENIED';
  reason: string;
  digest: string;
  timestamp: string;
  providerId?: string;
  transport?: string;
  latencyMs?: number;
}

export interface BifrostStateSnapshot {
  sealed: boolean;
  activeRealm: BifrostTargetRealm;
  hermesRouteReady: boolean;
  universalBridgeReady: boolean;
  gitForgeReady?: boolean;
  gates: BifrostGateStatus[];
  recentCrossings: BifrostCrossingReceipt[];
}

export interface TelemetryEnvelope {
  schemaVersion: 'camelot-telemetry-envelope/1';
  authoritySemantics: 'telemetry-not-authority';
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  questId: string | null;
  taskId: string | null;
  tenantId: string;
  workspaceId: string;
  personaId: string | null;
  effectId: string | null;
  leaseId: string | null;
  authorityEpoch: number;
  knowledgeEpoch: number;
  receiptId: string;
  service: string;
  serviceVersion: string;
  releaseProofId: string;
  contractRegistryDigest: string;
  observedAt: string;
  attributes: Record<string, string>;
}

export interface NativeReleaseInfo {
  releaseTag: string;
  releaseId: string;
  commit: string;
  branch: string;
  deployedFrom: string;
  tarballSha256: string;
  selfcheckStatus: 'PASS' | 'WARN';
  lastSelfcheckAt: string;
  systemdUnitsHealthy: number;
  systemdUnitsTotal: number;
}

export interface ControlPlaneSnapshot {
  contracts: ContractRegistrySnapshot;
  knightAdmissions: KnightAdmissionRecord[];
  activeSparks: CompiledSpark[];
  cloudBrainStack: CloudBrainServiceItem[];
  meshQueues: MeshPendingSummary[];
  lastRetentionReport: RetentionReport | null;
  bifrost: BifrostStateSnapshot;
  nativeRelease: NativeReleaseInfo;
  recentTelemetry: TelemetryEnvelope[];
}
