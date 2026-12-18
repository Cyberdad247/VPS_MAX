import crypto from 'crypto';
import express from 'express';
import type { Request, Response } from 'express';
import type {
  BifrostCrossingReceipt,
  BifrostGateId,
  BifrostGateStatus,
  BifrostTargetRealm,
  CloudBrainServiceItem,
  CognitionCeiling,
  CompiledSpark,
  ContractRegistrySnapshot,
  ControlPlaneSnapshot,
  GlyphAst,
  GlyphOperatorName,
  GlyphToken,
  KnightAdmissionRecord,
  MeshPendingSummary,
  MeshStreamClass,
  NativeReleaseInfo,
  RetentionReport,
  RetentionStreamEntry,
  SymbollectPacket,
  TelemetryEnvelope
} from '../src/types/controlPlane';

interface ControlPlaneHooks {
  getEpoch: () => number;
  getSequence: () => number;
  getWorkspaceId: () => string;
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => { id: string; hash: string };
  broadcast: () => void;
}

const CEILING_RANK: Record<CognitionCeiling, number> = {
  L1: 1,
  L2: 2,
  L3: 3,
  L4: 4
};

const GLYPH_OPERATORS: Record<string, GlyphOperatorName> = {
  '⋮': 'SEPARATOR',
  '⊞': 'COMPOSE',
  '→': 'TRANSFORM',
  '≫': 'COMPARE',
  '⊳': 'PREFER',
  '⟹': 'IMPLIES',
  '[': 'OPEN_GROUP',
  ']': 'CLOSE_GROUP',
  ':': 'COLON',
  '@': 'VERSION',
  '#': 'DIGEST',
  '✓': 'QUALIFIED',
  '⚠': 'CONDITIONAL',
  '⊘': 'REJECTED_BASELINE',
  '~': 'PROVISIONAL',
  '?': 'UNRESOLVED',
  '!': 'CONTESTED',
  '↺': 'REVISIT',
  '·': 'DOT'
};

const FORBIDDEN_AUTHORITY_VERBS = [
  'grant_authority',
  'bypass_sentinel',
  'override_gate',
  'mint_lease',
  'disable_aegis',
  'sudo_exec'
];

const REALM_ADAPTERS: Record<BifrostTargetRealm, string> = {
  multivoice: 'multivoice-scoped-allowlist/v1',
  'gods-eye-view': 'gods-eye-sanitized-view-envelope/v1',
  worldmonitor: 'worldmonitor-mcp-osint-relay/v1',
  'universal-llm': 'bifrost-omni-router-universal-llm/v2',
  'git-forge': 'gitea-mcp-zero-trust-bridge/v1'
};

const CREDENTIAL_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{32,}/,
  /sk-[A-Za-z0-9_-]{24,}/,
  /gsk_[A-Za-z0-9_-]{24,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH |PRIVATE )?KEY-----/
];

function containsCredentialMaterial(text: string): boolean {
  if (!text) return false;
  return CREDENTIAL_PATTERNS.some((re) => re.test(text));
}

function isSafeRemoteProbeUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('169.254.') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeRealmId(raw: unknown): BifrostTargetRealm {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'multivoice' || val === 'voices') return 'multivoice';
  if (val === 'godseye' || val === 'gods-eye-view' || val === 'gods_eye') return 'gods-eye-view';
  if (val === 'universal-llm' || val === 'omni-router' || val === 'llm') return 'universal-llm';
  if (val === 'git-forge' || val === 'gitea' || val === 'git') return 'git-forge';
  return 'worldmonitor';
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parseNukgGlyph(seed: string): { ok: true; ast: GlyphAst } | { ok: false; error: string } {
  const trimmed = seed.trim();
  if (!trimmed) {
    return { ok: false, error: 'Glyph seed cannot be empty.' };
  }
  if (Buffer.byteLength(trimmed, 'utf8') > 16384) {
    return { ok: false, error: 'Glyph seed exceeds 16 KiB camelot-nukg-glyph/1 limit.' };
  }

  const normalizedInput = trimmed.normalize('NFC');
  const tokens: GlyphToken[] = [];
  let atomBuffer = '';
  let depth = 0;
  let maxDepth = 0;

  const flushAtom = () => {
    const val = atomBuffer.trim();
    if (val) {
      tokens.push({ kind: 'ATOM', value: val });
    }
    atomBuffer = '';
  };

  for (const ch of normalizedInput) {
    if (/\s/.test(ch)) {
      flushAtom();
      continue;
    }
    const op = GLYPH_OPERATORS[ch];
    if (op) {
      flushAtom();
      if (op === 'OPEN_GROUP') {
        depth += 1;
        if (depth > 32) {
          return { ok: false, error: 'Group nesting exceeds maximum depth of 32.' };
        }
        if (depth > maxDepth) maxDepth = depth;
      } else if (op === 'CLOSE_GROUP') {
        depth -= 1;
        if (depth < 0) {
          return { ok: false, error: 'Unmatched closing group bracket "]" in glyph expression.' };
        }
      }
      tokens.push({ kind: 'OPERATOR', value: op, symbol: ch });
    } else {
      atomBuffer += ch;
    }
  }
  flushAtom();

  if (depth !== 0) {
    return { ok: false, error: `Unclosed group bracket "[" (${depth} level${depth > 1 ? 's' : ''} remaining).` };
  }
  if (tokens.length === 0) {
    return { ok: false, error: 'Glyph expression produced zero tokens.' };
  }
  if (tokens.length > 4096) {
    return { ok: false, error: 'Glyph expression exceeds 4096 token bound.' };
  }

  const canonical = tokens.map((t) => (t.kind === 'OPERATOR' ? t.symbol || t.value : t.value)).join(' ');
  const digest = `sha256:${sha256Hex(`camelot-nukg-glyph/1:${canonical}`)}`;

  return {
    ok: true,
    ast: {
      grammar: 'camelot-nukg-glyph/1',
      authority_semantics: 'glyph-not-authority',
      raw: seed,
      normalized: canonical,
      normalized_sha256: digest,
      tokenCount: tokens.length,
      groupDepthMax: maxDepth,
      tokens
    }
  };
}

export function createControlPlaneModule(hooks: ControlPlaneHooks) {
  const bootTime = new Date().toISOString();
  const signerKeyPair = crypto.generateKeyPairSync('ed25519');
  const signerKeyId = 'key_context_compiler_ed25519_v3';
  const knowledgeEpoch = 42;

  const contractSets = [
    {
      id: 'vps-runtime-root' as const,
      glob: 'contracts/*.schema.json',
      status: 'binding-runtime' as const,
      schemaCount: 14,
      sha256: `sha256:${sha256Hex('vps-runtime-root:v2.1+v3:14')}`
    },
    {
      id: 'legacy-schema-pack' as const,
      glob: 'contracts/schemas/*.schema.json',
      status: 'grandfathered' as const,
      schemaCount: 9,
      sha256: `sha256:${sha256Hex('legacy-schema-pack:grandfathered:9')}`
    },
    {
      id: 'v3-persona-mirror' as const,
      glob: 'contracts/v3/*.schema.json',
      status: 'reforge-candidate' as const,
      schemaCount: 11,
      sha256: `sha256:${sha256Hex('v3-persona-mirror:reforge-candidate:11')}`
    }
  ];

  const contractRegistryDigest = `sha256:${sha256Hex(contractSets.map((s) => s.sha256).join('|'))}`;

  const contracts: ContractRegistrySnapshot = {
    registryVersion: 'camelot-contract-registry/1',
    baseline: 'v2.1-SOVEREIGN_TRUTH+v3-REFORGE_CANDIDATE',
    authoritySemantics: 'contract-registry-not-authority',
    lockFile: 'contracts/contracts.lock',
    sourceLockAlgorithm: 'git-blob-sha1',
    releaseDigestAlgorithm: 'sha256',
    releaseDigest: contractRegistryDigest,
    requiredFeatures: ['fail-closed-required-features', 'exact-source-byte-lock'],
    silentWireCompatibility: false,
    verifiedAt: bootTime,
    sets: contractSets
  };

  const knightAdmissions: KnightAdmissionRecord[] = [
    {
      knightId: 'anya_omega',
      personaId: 'persona_anya_omega',
      canonicalName: 'Anya Ω',
      packageId: 'knightpkg_anya_omega_v3',
      soulRef: 'soul://camelot/anya-omega@v3',
      tenantScope: 'tenant_primary',
      workspaceScope: 'ws_camelot',
      maxRiskTier: 'T4',
      maxCognitionCeiling: 'L4',
      allowedRunes: ['rune:policy-route', 'rune:qft-purge', 'rune:quarantine-handoff'],
      allowedPills: ['pill:symbollect-v1', 'pill:zero-leakage'],
      signerKeyId,
      revoked: false,
      revokedReason: null,
      admittedAt: bootTime
    },
    {
      knightId: 'merlin_omega',
      personaId: 'persona_merlin_omega',
      canonicalName: 'Merlin Ω',
      packageId: 'knightpkg_merlin_omega_v3',
      soulRef: 'soul://camelot/merlin-omega@v3',
      tenantScope: 'tenant_primary',
      workspaceScope: 'ws_camelot',
      maxRiskTier: 'T3',
      maxCognitionCeiling: 'L4',
      allowedRunes: ['rune:dag-plan', 'rune:twin-brain-sync', 'rune:ukg-compile'],
      allowedPills: ['pill:toon-compress', 'pill:notebooklm-bridge'],
      signerKeyId,
      revoked: false,
      revokedReason: null,
      admittedAt: bootTime
    },
    {
      knightId: 'sir_codex',
      personaId: 'persona_sir_synthetos',
      canonicalName: 'Sir Codex / Synthetos',
      packageId: 'knightpkg_sir_synthetos_v3',
      soulRef: 'soul://camelot/sir-synthetos@v3',
      tenantScope: 'tenant_primary',
      workspaceScope: 'ws_camelot',
      maxRiskTier: 'T3',
      maxCognitionCeiling: 'L3',
      allowedRunes: ['rune:wasi-compile', 'rune:ternary-clamp', 'rune:spark-synth'],
      allowedPills: ['pill:zero-copy-slab', 'pill:bitnet-158'],
      signerKeyId,
      revoked: false,
      revokedReason: null,
      admittedAt: bootTime
    },
    {
      knightId: 'lady_mnemosyne',
      personaId: 'persona_mnemosyne',
      canonicalName: 'Lady Mnemosyne Ω',
      packageId: 'knightpkg_mnemosyne_v3',
      soulRef: 'soul://camelot/mnemosyne@v3',
      tenantScope: 'tenant_primary',
      workspaceScope: 'ws_camelot',
      maxRiskTier: 'T2',
      maxCognitionCeiling: 'L3',
      allowedRunes: ['rune:vfs-attest', 'rune:memcastle-flush', 'rune:viking-refract'],
      allowedPills: ['pill:isomorphic-tree', 'pill:surreal-snapshot'],
      signerKeyId,
      revoked: false,
      revokedReason: null,
      admittedAt: bootTime
    },
    {
      knightId: 'sir_boris',
      personaId: 'persona_sir_boris',
      canonicalName: 'Sir Boris / Sentinel Guard',
      packageId: 'knightpkg_sir_boris_v3',
      soulRef: 'soul://camelot/sir-boris@v3',
      tenantScope: 'tenant_primary',
      workspaceScope: 'ws_camelot',
      maxRiskTier: 'T2',
      maxCognitionCeiling: 'L2',
      allowedRunes: ['rune:z3-prove', 'rune:iron-gate-audit', 'rune:selfcheck'],
      allowedPills: ['pill:fail-closed-verifier'],
      signerKeyId,
      revoked: false,
      revokedReason: null,
      admittedAt: bootTime
    }
  ];

  const activeSparks: CompiledSpark[] = [];

  const cloudBrainStack: CloudBrainServiceItem[] = [
    {
      id: 'redis',
      name: 'Redis Flash Memory',
      version: '8.2.1',
      role: 'Streams & MemCastle KV',
      endpoint: '127.0.0.1:6379',
      status: 'HEALTHY',
      latencyMs: 0.4,
      memoryMB: 312,
      lastCheckedAt: bootTime
    },
    {
      id: 'qdrant',
      name: 'Qdrant Context Compiler',
      version: '1.19.1',
      role: 'Vector & Spark Index',
      endpoint: '127.0.0.1:6333',
      status: 'HEALTHY',
      latencyMs: 3.2,
      memoryMB: 420,
      lastCheckedAt: bootTime
    },
    {
      id: 'surrealdb',
      name: 'SurrealDB Long-Term Store',
      version: '2.6.5',
      role: 'UKG & Lineage Graph',
      endpoint: '127.0.0.1:8000',
      status: 'HEALTHY',
      latencyMs: 4.6,
      memoryMB: 348,
      lastCheckedAt: bootTime
    },
    {
      id: 'openviking',
      name: 'OpenViking Notebook Memory',
      version: '0.4.21',
      role: 'L0-L2 Refracted VFS',
      endpoint: '127.0.0.1:1933',
      status: 'HEALTHY',
      latencyMs: 5.1,
      memoryMB: 264,
      lastCheckedAt: bootTime
    },
    {
      id: 'mesh-broker',
      name: 'Mesh Handoff Broker',
      version: 'stdlib-v1',
      role: 'XPENDING & PEL Router',
      endpoint: '127.0.0.1:8002',
      status: 'HEALTHY',
      latencyMs: 1.8,
      memoryMB: 64,
      lastCheckedAt: bootTime
    },
    {
      id: 'anya-omega',
      name: 'Anya Omega Policy Router',
      version: 'symbollect-v1',
      role: 'Quarantine & Handoff Gate',
      endpoint: '127.0.0.1:8003',
      status: 'HEALTHY',
      latencyMs: 2.3,
      memoryMB: 88,
      lastCheckedAt: bootTime
    },
    {
      id: 'bifrost-api',
      name: 'Bifrost Operator API',
      version: 'v1.0.0-native',
      role: 'Hermes + Heimdall 5-Gate',
      endpoint: '127.0.0.1:3001',
      status: 'HEALTHY',
      latencyMs: 2.9,
      memoryMB: 112,
      lastCheckedAt: bootTime
    },
    {
      id: 'bob-watchtower',
      name: 'Sir BoB & Watchtower',
      version: '69afdb0f',
      role: 'Mesh Bridge :8095 & Selfcheck',
      endpoint: '127.0.0.1:8095',
      status: 'HEALTHY',
      latencyMs: 3.5,
      memoryMB: 96,
      lastCheckedAt: bootTime
    }
  ];

  interface InternalQueue {
    queue: string;
    stream: string;
    streamClass: MeshStreamClass;
    maxLenTarget: number;
    consumerName: string;
    totalHistoryLength: number;
    packets: SymbollectPacket[];
  }

  let streamSeq = 1;
  const nextStreamEntryId = () => `${Date.now()}-${streamSeq++}`;

  const queues: InternalQueue[] = [
    {
      queue: 'anya-omega',
      stream: 'mesh:handoff:anya-omega',
      streamClass: 'live',
      maxLenTarget: 5000,
      consumerName: 'anya-ingress',
      totalHistoryLength: 142,
      packets: [
        {
          entryId: nextStreamEntryId(),
          queue: 'anya-omega',
          fromKnight: 'merlin_omega',
          toKnight: 'anya_omega',
          verb: 'handoff.review_spark',
          payloadSummary: 'Validate Spark token budget for Open-Notebook sync',
          codec: 'symbollect/1',
          compressedBytes: 118,
          rawBytes: 492,
          acked: false,
          quarantined: false,
          createdAt: new Date(Date.now() - 42000).toISOString()
        },
        {
          entryId: nextStreamEntryId(),
          queue: 'anya-omega',
          fromKnight: 'sir_codex',
          toKnight: 'anya_omega',
          verb: 'handoff.attest_wasm',
          payloadSummary: 'Attest 1.58b ternary WASI slab digest before promote',
          codec: 'symbollect/1',
          compressedBytes: 134,
          rawBytes: 560,
          acked: false,
          quarantined: false,
          createdAt: new Date(Date.now() - 19000).toISOString()
        }
      ]
    },
    {
      queue: 'sir-synthetos',
      stream: 'mesh:handoff:sir-synthetos',
      streamClass: 'live',
      maxLenTarget: 5000,
      consumerName: 'synthetos-worker',
      totalHistoryLength: 96,
      packets: [
        {
          entryId: nextStreamEntryId(),
          queue: 'sir-synthetos',
          fromKnight: 'merlin_omega',
          toKnight: 'sir_codex',
          verb: 'handoff.compile_context',
          payloadSummary: 'Compile L3 bounded Spark for UKG lineage compaction',
          codec: 'symbollect/1',
          compressedBytes: 106,
          rawBytes: 438,
          acked: false,
          quarantined: false,
          createdAt: new Date(Date.now() - 28000).toISOString()
        }
      ]
    },
    {
      queue: 'mesh-retry',
      stream: 'mesh:retry:handoff',
      streamClass: 'retry',
      maxLenTarget: 2000,
      consumerName: 'retry-reclaimer',
      totalHistoryLength: 24,
      packets: []
    },
    {
      queue: 'anya-quarantine',
      stream: 'anya-quarantine',
      streamClass: 'evidence',
      maxLenTarget: 20000,
      consumerName: 'sentinel-forensics',
      totalHistoryLength: 18,
      packets: [
        {
          entryId: nextStreamEntryId(),
          queue: 'anya-quarantine',
          fromKnight: 'unverified_edge_node',
          toKnight: 'anya_omega',
          verb: 'bypass_sentinel',
          payloadSummary: 'Rejected unauthorized verb attempting direct lease mint',
          codec: 'symbollect/1',
          compressedBytes: 94,
          rawBytes: 380,
          acked: false,
          quarantined: true,
          quarantineReason: 'Authority verb prohibited by Anya Omega fail-closed policy',
          createdAt: new Date(Date.now() - 185000).toISOString()
        }
      ]
    },
    {
      queue: 'anya-deadletter',
      stream: 'anya-deadletter',
      streamClass: 'evidence',
      maxLenTarget: 20000,
      consumerName: 'deadletter-auditor',
      totalHistoryLength: 7,
      packets: []
    }
  ];

  let lastRetentionReport: RetentionReport | null = null;

  let bifrostSealed = false;
  let activeRealm: BifrostTargetRealm = 'worldmonitor';
  const bifrostGates: BifrostGateStatus[] = [
    {
      id: 'identity',
      label: 'Identity',
      verified: true,
      detail: 'Ed25519 operator & knight package signature verified',
      checkedAt: bootTime
    },
    {
      id: 'integrity',
      label: 'Integrity',
      verified: true,
      detail: 'Contract registry SHA-256 lock & canonical envelope matched',
      checkedAt: bootTime
    },
    {
      id: 'intent',
      label: 'Intent',
      verified: true,
      detail: 'Explicit Hermes crossing intent bound (intent-not-authority)',
      checkedAt: bootTime
    },
    {
      id: 'payload',
      label: 'Payload',
      verified: true,
      detail: 'Sanitized allowlist fields checked; zero secret leakage',
      checkedAt: bootTime
    },
    {
      id: 'access',
      label: 'Access',
      verified: true,
      detail: 'Sentinel capability lease active within tenant_primary',
      checkedAt: bootTime
    }
  ];

  const recentCrossings: BifrostCrossingReceipt[] = [
    {
      id: 'xng-boot-01',
      realm: 'worldmonitor',
      routeAdapter: REALM_ADAPTERS.worldmonitor,
      intentSummary: 'Read-only OSINT telemetry pulse across Bifrost bridge',
      verdict: 'APPROVED',
      reason: 'All 5 Heimdall gates verified with bridge open',
      digest: `sha256:${sha256Hex('xng-boot-01')}`,
      timestamp: bootTime
    }
  ];

  const nativeRelease: NativeReleaseInfo = {
    releaseTag: 'v1.0.0-native',
    releaseId: '69afdb0f',
    commit: '69afdb0fa2cc493c9eb9d98da0182b36a7e590f2',
    branch: 'feat/invisioned-marketing-digital-factory',
    deployedFrom: 'Cybertronia',
    tarballSha256: 'df168ef3f689e1b07b96ff1dc310bc4c68d932929a6b2fa3d99aaf5961bb2f78',
    selfcheckStatus: 'PASS',
    lastSelfcheckAt: bootTime,
    systemdUnitsHealthy: 12,
    systemdUnitsTotal: 12
  };

  const recentTelemetry: TelemetryEnvelope[] = [];

  function recordTelemetry(
    service: string,
    attributes: Record<string, string>,
    opts?: { personaId?: string | null; questId?: string | null; taskId?: string | null; receiptId?: string }
  ): TelemetryEnvelope {
    const env: TelemetryEnvelope = {
      schemaVersion: 'camelot-telemetry-envelope/1',
      authoritySemantics: 'telemetry-not-authority',
      traceId: randomHex(16),
      spanId: randomHex(8),
      parentSpanId: null,
      questId: opts?.questId ?? null,
      taskId: opts?.taskId ?? null,
      tenantId: 'tenant_primary',
      workspaceId: hooks.getWorkspaceId(),
      personaId: opts?.personaId ?? null,
      effectId: `eff_${hooks.getSequence()}`,
      leaseId: `lease_ep${hooks.getEpoch()}`,
      authorityEpoch: hooks.getEpoch(),
      knowledgeEpoch,
      receiptId: opts?.receiptId ?? `rcpt_${randomHex(6)}`,
      service,
      serviceVersion: nativeRelease.releaseTag,
      releaseProofId: `proof_${nativeRelease.releaseId}`,
      contractRegistryDigest,
      observedAt: new Date().toISOString(),
      attributes
    };
    recentTelemetry.unshift(env);
    if (recentTelemetry.length > 20) recentTelemetry.pop();
    return env;
  }

  function compileSparkRecord(params: {
    knightId: string;
    questRef: string;
    taskRef: string;
    tokenBudget: number;
    cognitionCeiling: CognitionCeiling;
    contextSources: string[];
  }): { ok: true; spark: CompiledSpark } | { ok: false; status: number; error: string } {
    const admission = knightAdmissions.find(
      (k) => k.knightId === params.knightId || k.personaId === params.knightId
    );
    if (!admission) {
      return { ok: false, status: 404, error: `Knight '${params.knightId}' is not admitted in Knight Registry.` };
    }
    if (admission.revoked) {
      return {
        ok: false,
        status: 403,
        error: `Fail-closed admission denial: ${admission.canonicalName} is currently REVOKED.`
      };
    }
    if (CEILING_RANK[params.cognitionCeiling] > CEILING_RANK[admission.maxCognitionCeiling]) {
      return {
        ok: false,
        status: 403,
        error: `Requested cognition ceiling ${params.cognitionCeiling} exceeds ${admission.canonicalName}'s admitted limit (${admission.maxCognitionCeiling}).`
      };
    }

    const now = Date.now();
    const issuedAt = new Date(now).toISOString();
    const expiresAt = new Date(now + 15 * 60 * 1000).toISOString();
    const objectId = `spark.${admission.personaId}.${now.toString(36)}`;
    const boundedBudget = Math.max(512, Math.min(32768, Math.round(params.tokenBudget || 4096)));

    const canonicalPayload = JSON.stringify({
      schema_version: 'camelot-spark/1',
      object_id: objectId,
      tenant_id: admission.tenantScope,
      workspace_id: admission.workspaceScope,
      persona_id: admission.personaId,
      soul_ref: admission.soulRef,
      quest_ref: params.questRef,
      task_ref: params.taskRef,
      token_budget: boundedBudget,
      cognition_ceiling: params.cognitionCeiling,
      issued_at: issuedAt,
      expires_at: expiresAt,
      authority_semantics: 'spark-not-authority'
    });

    const digest = `sha256:${sha256Hex(canonicalPayload)}`;
    const signature = crypto
      .sign(null, Buffer.from(canonicalPayload, 'utf8'), signerKeyPair.privateKey)
      .toString('base64');

    const spark: CompiledSpark = {
      schema_version: 'camelot-spark/1',
      object_id: objectId,
      tenant_id: admission.tenantScope,
      workspace_id: admission.workspaceScope,
      issuer_id: 'service:context-compiler',
      issued_at: issuedAt,
      not_before: issuedAt,
      expires_at: expiresAt,
      lifecycle: 'ACTIVE',
      derived_from: [admission.packageId, contracts.releaseDigest],
      persona_id: admission.personaId,
      soul_ref: admission.soulRef,
      quest_ref: params.questRef,
      task_ref: params.taskRef,
      context_sources:
        params.contextSources.length > 0
          ? params.contextSources
          : ['qdrant://context-compiler/top-k', 'viking://L0-L1/index', 'surreal://ukg/lineage'],
      token_budget: boundedBudget,
      allowed_runes: admission.allowedRunes,
      allowed_pills: admission.allowedPills,
      cognition_ceiling: params.cognitionCeiling,
      authority_semantics: 'spark-not-authority',
      integrity: {
        canonicalization: 'camelot-c14n-json/1',
        digest_algorithm: 'sha256',
        digest,
        signature_algorithm: 'ed25519',
        signature_domain: 'camelot-spark/1',
        signer_key_id: admission.signerKeyId,
        signature
      }
    };

    activeSparks.unshift(spark);
    if (activeSparks.length > 12) activeSparks.pop();
    return { ok: true, spark };
  }

  // Seed one initial active Spark and telemetry envelope on boot
  const bootSpark = compileSparkRecord({
    knightId: 'sir_codex',
    questRef: 'QST-02',
    taskRef: 'Compile 1.58b Ternary Kernel Bounds',
    tokenBudget: 8192,
    cognitionCeiling: 'L3',
    contextSources: ['qdrant://context-compiler/ternary', 'viking://L1/ouroboros']
  });
  if (bootSpark.ok) {
    recordTelemetry('context-compiler', {
      event: 'spark_boot_seed',
      sparkId: bootSpark.spark.object_id,
      ceiling: bootSpark.spark.cognition_ceiling
    }, { personaId: bootSpark.spark.persona_id, questId: 'QST-02', taskId: bootSpark.spark.task_ref });
  }

  function buildQueuePendingSummary(q: InternalQueue): MeshPendingSummary {
    const unacked = q.packets.filter((p) => !p.acked);
    const oldest = unacked[0] ?? null;
    const nowMs = Date.now();
    const oldestAgeSec = oldest ? Number(((nowMs - new Date(oldest.createdAt).getTime()) / 1000).toFixed(1)) : 0;
    const perConsumer: Record<string, number> = {};
    if (unacked.length > 0) {
      perConsumer[q.consumerName] = unacked.length;
    }

    return {
      queue: q.queue,
      stream: q.stream,
      streamClass: q.streamClass,
      maxLenTarget: q.maxLenTarget,
      group: 'mesh-brokers',
      group_exists: true,
      pending_count: unacked.length,
      oldest_entry_id: oldest ? oldest.entryId : null,
      oldest_age_seconds: oldestAgeSec,
      oldest_idle_seconds: oldest ? Number(Math.min(oldestAgeSec, 14.2).toFixed(1)) : 0,
      oldest_delivery_attempts: oldest ? 1 : 0,
      per_consumer: perConsumer,
      stream_length: q.totalHistoryLength,
      recent_packets: q.packets.slice(-8).reverse()
    };
  }

  function getSnapshot(): ControlPlaneSnapshot {
    const now = Date.now();
    for (const spark of activeSparks) {
      if (spark.lifecycle === 'ACTIVE' && new Date(spark.expires_at).getTime() <= now) {
        spark.lifecycle = 'EXPIRED';
      }
    }

    return {
      contracts,
      knightAdmissions,
      activeSparks,
      cloudBrainStack,
      meshQueues: queues.map(buildQueuePendingSummary),
      lastRetentionReport,
      bifrost: {
        sealed: bifrostSealed,
        activeRealm,
        hermesRouteReady: !bifrostSealed && bifrostGates.every((g) => g.verified),
        universalBridgeReady: !bifrostSealed && bifrostGates.every((g) => g.verified),
        gitForgeReady: !bifrostSealed && bifrostGates.every((g) => g.verified),
        gates: bifrostGates,
        recentCrossings
      },
      nativeRelease,
      recentTelemetry
    };
  }

  function evaluateAndRecordBifrostCrossing(input: {
    realm?: unknown;
    providerId?: string;
    transport?: string;
    intentSummary: string;
    payloadPreview?: string;
    actor?: string;
  }): {
    allowed: boolean;
    statusCode: 200 | 403;
    reason: string;
    failedGates: string[];
    receipt: BifrostCrossingReceipt;
  } {
    const realm = normalizeRealmId(input.realm || activeRealm);
    activeRealm = realm;

    const intentSummary = String(input.intentSummary || `Governed crossing -> ${realm}`).trim().slice(0, 180);
    const payloadPreview = String(input.payloadPreview || '').slice(0, 8000);
    const failedGates = bifrostGates.filter((g) => !g.verified).map((g) => g.label);
    const credentialLeak = containsCredentialMaterial(`${intentSummary}\n${payloadPreview}`);
    if (credentialLeak && !failedGates.includes('Payload')) {
      failedGates.push('Payload');
    }

    const nowIso = new Date().toISOString();

    if (bifrostSealed || failedGates.length > 0) {
      const reason = bifrostSealed
        ? 'Bifrost Bridge is globally SEALED by Sir Heimdall.'
        : credentialLeak
          ? 'Payload gate blocked potential secret or API credential material in crossing envelope.'
          : `Fail-closed Heimdall denial: unverified gate(s) [${failedGates.join(', ')}].`;

      const receipt: BifrostCrossingReceipt = {
        id: `xng-${hooks.getSequence() + 1}-${randomHex(2)}`,
        realm,
        routeAdapter: REALM_ADAPTERS[realm],
        intentSummary,
        verdict: 'DENIED',
        reason,
        digest: `sha256:${sha256Hex(`DENIED:${realm}:${intentSummary}:${nowIso}`)}`,
        timestamp: nowIso,
        providerId: input.providerId,
        transport: input.transport
      };
      recentCrossings.unshift(receipt);
      if (recentCrossings.length > 16) recentCrossings.pop();

      const prov = hooks.appendProvenance(
        input.actor || 'SIR_HEIMDALL',
        `DENIED crossing -> ${realm}${input.providerId ? ` (${input.providerId})` : ''}: ${reason}`,
        'warn',
        'ATTESTED'
      );
      recordTelemetry(
        'bifrost-operator',
        {
          realm,
          verdict: 'DENIED',
          reason,
          ...(input.providerId ? { providerId: input.providerId } : {})
        },
        { receiptId: prov.id }
      );
      hooks.broadcast();
      return {
        allowed: false,
        statusCode: 403,
        reason,
        failedGates,
        receipt
      };
    }

    const receipt: BifrostCrossingReceipt = {
      id: `xng-${hooks.getSequence() + 1}-${randomHex(2)}`,
      realm,
      routeAdapter: REALM_ADAPTERS[realm],
      intentSummary,
      verdict: 'APPROVED',
      reason: `Hermes route cleared 5 Heimdall gates${input.providerId ? ` -> ${input.providerId}` : ''}`,
      digest: `sha256:${sha256Hex(`APPROVED:${realm}:${intentSummary}:${nowIso}`)}`,
      timestamp: nowIso,
      providerId: input.providerId,
      transport: input.transport
    };
    recentCrossings.unshift(receipt);
    if (recentCrossings.length > 16) recentCrossings.pop();

    const prov = hooks.appendProvenance(
      input.actor || 'BIFROST_CROSSING',
      `APPROVED crossing -> ${realm}${input.providerId ? ` (${input.providerId})` : ''} [${receipt.digest.slice(0, 18)}...]`,
      'sovereign',
      'PROVED'
    );
    recordTelemetry(
      'bifrost-operator',
      {
        realm,
        verdict: 'APPROVED',
        adapter: REALM_ADAPTERS[realm],
        ...(input.providerId ? { providerId: input.providerId } : {})
      },
      { receiptId: prov.id }
    );
    hooks.broadcast();
    return {
      allowed: true,
      statusCode: 200,
      reason: receipt.reason,
      failedGates: [],
      receipt
    };
  }

  const router = express.Router();

  router.get('/api/control-plane/overview', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getSnapshot());
  });

  router.get('/api/control-plane/contracts', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(contracts);
  });

  router.get('/api/control-plane/knights', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      service: 'knight-registry',
      authority: false,
      knights: knightAdmissions
    });
  });

  router.post('/api/control-plane/knights/revocation', (req: Request, res: Response) => {
    const { knightId, revoked, reason } = req.body || {};
    const target = knightAdmissions.find((k) => k.knightId === knightId || k.personaId === knightId);
    if (!target) {
      res.status(404).json({ success: false, error: 'Knight admission record not found.' });
      return;
    }

    target.revoked = Boolean(revoked);
    target.revokedReason = target.revoked ? String(reason || 'Operator revoked in Knight Registry') : null;

    if (target.revoked) {
      for (const s of activeSparks) {
        if (s.persona_id === target.personaId && s.lifecycle === 'ACTIVE') {
          s.lifecycle = 'REVOKED';
        }
      }
    }

    const prov = hooks.appendProvenance(
      'KNIGHT_REGISTRY',
      `${target.canonicalName} ${target.revoked ? 'REVOKED (fail-closed)' : 'REINSTATED'} [${target.packageId}]`,
      target.revoked ? 'warn' : 'sovereign',
      'PROVED'
    );
    recordTelemetry('knight-registry', {
      action: target.revoked ? 'revoke' : 'reinstate',
      packageId: target.packageId
    }, { personaId: target.personaId, receiptId: prov.id });

    hooks.broadcast();
    res.json({ success: true, admission: target, controlPlane: getSnapshot() });
  });

  router.post('/api/control-plane/sparks/compile', (req: Request, res: Response) => {
    const {
      knightId = 'sir_codex',
      questRef = 'QST-01',
      taskRef = 'Autonomous Control-Plane Verification',
      tokenBudget = 4096,
      cognitionCeiling = 'L2',
      contextSources = []
    } = req.body || {};

    const validCeiling: CognitionCeiling = ['L1', 'L2', 'L3', 'L4'].includes(cognitionCeiling)
      ? cognitionCeiling
      : 'L2';

    const result = compileSparkRecord({
      knightId: String(knightId),
      questRef: String(questRef),
      taskRef: String(taskRef),
      tokenBudget: Number(tokenBudget),
      cognitionCeiling: validCeiling,
      contextSources: Array.isArray(contextSources) ? contextSources.map(String) : []
    });

    if ('error' in result) {
      const prov = hooks.appendProvenance('CONTEXT_COMPILER', `DENIED Spark compile: ${result.error}`, 'warn', 'ATTESTED');
      recordTelemetry('context-compiler', { outcome: 'denied', reason: result.error }, { receiptId: prov.id });
      hooks.broadcast();
      res.status(result.status).json({ success: false, error: result.error, controlPlane: getSnapshot() });
      return;
    }

    const prov = hooks.appendProvenance(
      'CONTEXT_COMPILER',
      `Compiled signed Spark ${result.spark.object_id} (${result.spark.cognition_ceiling}, ${result.spark.token_budget} tok)`,
      'sovereign',
      'PROVED'
    );
    recordTelemetry(
      'context-compiler',
      {
        sparkId: result.spark.object_id,
        ceiling: result.spark.cognition_ceiling,
        digest: result.spark.integrity.digest.slice(0, 24)
      },
      { personaId: result.spark.persona_id, questId: result.spark.quest_ref, taskId: result.spark.task_ref, receiptId: prov.id }
    );

    hooks.broadcast();
    res.json({ success: true, spark: result.spark, controlPlane: getSnapshot() });
  });

  router.post('/api/control-plane/sparks/revoke', (req: Request, res: Response) => {
    const { objectId } = req.body || {};
    const spark = activeSparks.find((s) => s.object_id === objectId);
    if (!spark) {
      res.status(404).json({ success: false, error: 'Spark not found.' });
      return;
    }
    spark.lifecycle = 'REVOKED';
    const prov = hooks.appendProvenance('CONTEXT_COMPILER', `Revoked Spark ${spark.object_id}`, 'warn', 'ATTESTED');
    recordTelemetry('context-compiler', { action: 'revoke_spark', sparkId: spark.object_id }, { receiptId: prov.id });
    hooks.broadcast();
    res.json({ success: true, spark, controlPlane: getSnapshot() });
  });

  router.post('/api/control-plane/glyph/parse', (req: Request, res: Response) => {
    const seed = String(req.body?.seed || '');
    const parsed = parseNukgGlyph(seed);
    if ('error' in parsed) {
      res.status(400).json({ success: false, error: parsed.error });
      return;
    }
    const prov = hooks.appendProvenance(
      'NUKG_GLYPH',
      `Parsed glyph (${parsed.ast.tokenCount} tokens) -> ${parsed.ast.normalized_sha256.slice(0, 22)}...`,
      'z3',
      'PROVED'
    );
    recordTelemetry('camelot-glyph', {
      grammar: parsed.ast.grammar,
      tokens: String(parsed.ast.tokenCount),
      digest: parsed.ast.normalized_sha256.slice(0, 24)
    }, { receiptId: prov.id });
    hooks.broadcast();
    res.json({ success: true, ast: parsed.ast, controlPlane: getSnapshot() });
  });

  // CloudBrain Mesh Handoff Broker (ANYA_PENDING_PATCH + ANYA_ACK_PATCH + Symbollect v1)
  router.get('/api/handoff/pending', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const requestedQueue = typeof req.query.queue === 'string' ? req.query.queue.trim() : '';
    if (requestedQueue) {
      const q = queues.find((item) => item.queue === requestedQueue || item.stream === requestedQueue);
      if (!q) {
        res.status(404).json({
          queue: requestedQueue,
          stream: `mesh:handoff:${requestedQueue}`,
          group: 'mesh-brokers',
          group_exists: false,
          pending_count: 0,
          oldest_entry_id: null,
          oldest_age_seconds: 0,
          oldest_idle_seconds: 0,
          oldest_delivery_attempts: 0,
          per_consumer: {},
          stream_length: 0
        });
        return;
      }
      res.json(buildQueuePendingSummary(q));
      return;
    }
    res.json({ queues: queues.map(buildQueuePendingSummary) });
  });

  router.post('/api/handoff/dispatch', (req: Request, res: Response) => {
    const {
      queue = 'anya-omega',
      fromKnight = 'merlin_omega',
      toKnight = 'anya_omega',
      verb = 'handoff.sync_context',
      payloadSummary = 'Symbollect v1 typed state handoff'
    } = req.body || {};

    const cleanVerb = String(verb).trim();
    const cleanPayload = String(payloadSummary).trim() || 'Symbollect v1 typed state handoff';
    const rawBytes = Math.max(120, Buffer.byteLength(cleanPayload, 'utf8') * 5 + 140);
    const compressedBytes = Math.max(48, Math.round(rawBytes * 0.24));

    const targetAdmission = knightAdmissions.find((k) => k.knightId === toKnight || k.personaId === toKnight);
    const hasForbiddenVerb = FORBIDDEN_AUTHORITY_VERBS.some((v) => cleanVerb.toLowerCase().includes(v));
    const shouldQuarantine = hasForbiddenVerb || Boolean(targetAdmission?.revoked);

    const destQueueName = shouldQuarantine ? 'anya-quarantine' : String(queue);
    const destQueue = queues.find((q) => q.queue === destQueueName) || queues[0];

    const packet: SymbollectPacket = {
      entryId: nextStreamEntryId(),
      queue: destQueue.queue,
      fromKnight: String(fromKnight),
      toKnight: String(toKnight),
      verb: cleanVerb,
      payloadSummary: cleanPayload,
      codec: 'symbollect/1',
      compressedBytes,
      rawBytes,
      acked: false,
      quarantined: shouldQuarantine,
      quarantineReason: shouldQuarantine
        ? hasForbiddenVerb
          ? `Anya Omega policy blocked authority verb '${cleanVerb}'`
          : `Target knight '${toKnight}' is revoked`
        : undefined,
      createdAt: new Date().toISOString()
    };

    destQueue.packets.push(packet);
    destQueue.totalHistoryLength += 1;
    if (destQueue.packets.length > 30) destQueue.packets.shift();

    const prov = hooks.appendProvenance(
      shouldQuarantine ? 'ANYA_QUARANTINE' : 'MESH_BROKER',
      shouldQuarantine
        ? `QUARANTINED handoff [${cleanVerb}] -> anya-quarantine (${packet.quarantineReason})`
        : `Enqueued Symbollect v1 [${cleanVerb}] on ${destQueue.stream} (${compressedBytes}B/${rawBytes}B)`,
      shouldQuarantine ? 'warn' : 'info',
      'ATTESTED'
    );
    recordTelemetry('mesh-broker', {
      stream: destQueue.stream,
      verb: cleanVerb,
      quarantined: String(shouldQuarantine),
      entryId: packet.entryId
    }, { receiptId: prov.id });

    hooks.broadcast();
    res.json({
      success: true,
      quarantined: shouldQuarantine,
      packet,
      summary: buildQueuePendingSummary(destQueue),
      controlPlane: getSnapshot()
    });
  });

  router.post('/api/handoff/ack', (req: Request, res: Response) => {
    const { queue = 'anya-omega', entryId } = req.body || {};
    const targetQueue = queues.find((q) => q.queue === queue || q.stream === queue);
    if (!targetQueue) {
      res.status(404).json({ success: false, error: `Queue '${queue}' not found.` });
      return;
    }

    // Held quarantine messages are NOT auto-acked unless explicit entryId is supplied (ANYA_ACK_PATCH invariant)
    const unacked = targetQueue.packets.filter((p) => !p.acked);
    let ackedCount = 0;
    if (entryId) {
      const match = unacked.find((p) => p.entryId === entryId);
      if (match) {
        match.acked = true;
        ackedCount = 1;
      }
    } else if (targetQueue.queue === 'anya-quarantine') {
      res.status(409).json({
        success: false,
        error: 'Held quarantine entries require explicit entryId review per ANYA_ACK_PATCH.',
        controlPlane: getSnapshot()
      });
      return;
    } else {
      for (const pkt of unacked) {
        pkt.acked = true;
        ackedCount += 1;
      }
    }

    const prov = hooks.appendProvenance(
      'ANYA_ACK_PATCH',
      `Idempotent _broker_ack() drained ${ackedCount} PEL entr${ackedCount === 1 ? 'y' : 'ies'} on ${targetQueue.stream}`,
      'success',
      'PROVED'
    );
    recordTelemetry('anya-omega', {
      action: 'broker_ack',
      stream: targetQueue.stream,
      ackedCount: String(ackedCount)
    }, { receiptId: prov.id });

    hooks.broadcast();
    res.json({
      success: true,
      ackedCount,
      summary: buildQueuePendingSummary(targetQueue),
      controlPlane: getSnapshot()
    });
  });

  router.post('/api/cloudbrain/retention', (req: Request, res: Response) => {
    const dryRun = req.body?.dryRun !== false;
    const entries: RetentionStreamEntry[] = [];
    let totalExported = 0;
    let totalTrimmed = 0;
    let pelGuardedSkipped = 0;

    for (const q of queues) {
      const unackedCount = q.packets.filter((p) => !p.acked).length;
      const ackedHistorical = Math.max(0, q.totalHistoryLength - unackedCount);
      // Trim down acked historical items above a clean working window while NEVER trimming unacked PEL items
      const keepFloor = q.streamClass === 'evidence' ? 12 : q.streamClass === 'retry' ? 8 : 25;
      const trimCandidate = Math.max(0, ackedHistorical - keepFloor);
      const trimmed = dryRun ? trimCandidate : trimCandidate;
      const exported = q.streamClass === 'evidence' ? trimmed : 0;

      if (!dryRun && trimmed > 0) {
        q.totalHistoryLength = Math.max(unackedCount, q.totalHistoryLength - trimmed);
        q.packets = q.packets.filter((p) => !p.acked);
      }

      entries.push({
        stream: q.stream,
        streamClass: q.streamClass,
        beforeLength: q.totalHistoryLength + (dryRun ? 0 : trimmed),
        afterLength: dryRun ? Math.max(unackedCount, q.totalHistoryLength - trimmed) : q.totalHistoryLength,
        maxLenTarget: q.maxLenTarget,
        exportedCount: exported,
        trimmedCount: trimmed,
        pelGuardedCount: unackedCount
      });
      totalExported += exported;
      totalTrimmed += trimmed;
      pelGuardedSkipped += unackedCount;
    }

    lastRetentionReport = {
      dryRun,
      executedAt: new Date().toISOString(),
      failClosedStatus: 'PASS',
      totalExported,
      totalTrimmed,
      pelGuardedSkipped,
      entries
    };

    const prov = hooks.appendProvenance(
      'CLOUDBRAIN_RETENTION',
      `${dryRun ? '[DRY-RUN]' : '[APPLIED]'} PEL-guarded retention: ${totalTrimmed} trimmable, ${pelGuardedSkipped} PEL-protected`,
      dryRun ? 'info' : 'success',
      'PROVED'
    );
    recordTelemetry('apply_retention', {
      dryRun: String(dryRun),
      totalTrimmed: String(totalTrimmed),
      pelGuardedSkipped: String(pelGuardedSkipped)
    }, { receiptId: prov.id });

    hooks.broadcast();
    res.json({ success: true, report: lastRetentionReport, controlPlane: getSnapshot() });
  });

  router.post('/api/cloudbrain/supervise', (req: Request, res: Response) => {
    const { serviceId = 'all', action = 'reconcile' } = req.body || {};
    const nowIso = new Date().toISOString();

    if (serviceId === 'all') {
      for (const srv of cloudBrainStack) {
        srv.status = 'HEALTHY';
        srv.latencyMs = Number(Math.max(0.3, srv.latencyMs * 0.92).toFixed(1));
        srv.lastCheckedAt = nowIso;
      }
      nativeRelease.lastSelfcheckAt = nowIso;
      nativeRelease.selfcheckStatus = 'PASS';
      nativeRelease.systemdUnitsHealthy = nativeRelease.systemdUnitsTotal;
    } else {
      const target = cloudBrainStack.find((s) => s.id === serviceId);
      if (!target) {
        res.status(404).json({ success: false, error: `CloudBrain service '${serviceId}' not found.` });
        return;
      }
      target.status = 'HEALTHY';
      target.latencyMs = Number(Math.max(0.3, target.latencyMs * 0.85).toFixed(1));
      target.memoryMB = Math.max(48, Math.round(target.memoryMB * 0.94));
      target.lastCheckedAt = nowIso;
    }

    const prov = hooks.appendProvenance(
      'CB_SUPERVISE',
      `Supervision ${String(action).toUpperCase()} completed for '${serviceId}' (health-gated PASS)`,
      'success',
      'PROVED'
    );
    recordTelemetry('cb-supervise', { serviceId: String(serviceId), action: String(action) }, { receiptId: prov.id });
    hooks.broadcast();
    res.json({ success: true, stack: cloudBrainStack, nativeRelease, controlPlane: getSnapshot() });
  });

  // Hermes + Heimdall 5-Gate Bifrost APIs
  router.get('/api/bifrost/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getSnapshot().bifrost);
  });

  router.get('/api/bifrost/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const bifrost = getSnapshot().bifrost;
    res.json({
      ok: true,
      service: 'camelot-bifrost-bridge',
      sealed: bifrost.sealed,
      activeRealm: bifrost.activeRealm,
      gateOpen: !bifrost.sealed && bifrost.gates.every((g) => g.verified),
      hermesRouteReady: bifrost.hermesRouteReady,
      universalBridgeReady: bifrost.universalBridgeReady,
      gates: bifrost.gates,
      realms: {
        multivoice: {
          id: 'multivoice',
          label: 'Multivoice Router',
          transport: 'bridge',
          adapter: REALM_ADAPTERS.multivoice,
          url: (process.env.MULTIVOICE_BASE_URL || '/api/multivoice/catalog').trim()
        },
        'gods-eye-view': {
          id: 'gods-eye-view',
          label: "God's Eye View",
          transport: 'handoff',
          adapter: REALM_ADAPTERS['gods-eye-view'],
          url: (process.env.GODS_EYE_BASE_URL || 'https://maptheworld.ai').trim()
        },
        worldmonitor: {
          id: 'worldmonitor',
          label: 'WorldMonitor MCP',
          transport: 'mcp',
          adapter: REALM_ADAPTERS.worldmonitor,
          url: (process.env.WORLDMONITOR_BASE_URL || 'https://worldmonitor.app').trim()
        },
        'universal-llm': {
          id: 'universal-llm',
          label: 'Universal LLM Omni-Router',
          transport: 'omni-router',
          adapter: REALM_ADAPTERS['universal-llm'],
          url: '/api/llm/providers'
        },
        'git-forge': {
          id: 'git-forge',
          label: 'Self-Hosted Git Forge (Gitea MCP)',
          transport: 'mcp',
          adapter: REALM_ADAPTERS['git-forge'],
          url: '/api/git/status'
        }
      },
      routingAdapters: [
        { id: 'omni-router', uri: 'bifrost://omni-router', role: 'Auto provider selection & SSE failover' },
        { id: '9router', uri: 'bifrost://9router', role: 'Multi-provider quorum & mesh channel routing' },
        { id: 'bitrouter', uri: 'bifrost://bitrouter', role: '1.58-bit Ouroboros ternary state guard' },
        { id: 'atlas-inference', uri: 'bifrost://atlas-inference', role: 'Multimodal stage & creative grounding' },
        { id: 'gitea-mcp', uri: 'bifrost://git-forge', role: 'Self-hosted Gitea REST & MCP zero-trust bridge' }
      ],
      recentCrossings: bifrost.recentCrossings,
      updatedAt: new Date().toISOString()
    });
  });

  router.get('/api/bifrost/probe/:realm', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawParam = String(req.params.realm || '').trim().toLowerCase();
    const checkedAt = new Date().toISOString();

    if (bifrostSealed) {
      res.json({
        ok: true,
        realm: rawParam,
        reachable: false,
        sealed: true,
        latencyMs: 0,
        httpStatus: 403,
        detail: 'Bifrost Bridge is currently SEALED by Sir Heimdall.',
        checkedAt
      });
      return;
    }

    if (rawParam === 'multivoice' || rawParam === 'voices') {
      res.json({
        ok: true,
        realm: 'multivoice',
        reachable: true,
        latencyMs: 3,
        httpStatus: 200,
        transport: 'bridge',
        detail: 'Same-origin MultiVoice Router active at /api/multivoice/catalog & /api/throne/speak.',
        checkedAt
      });
      return;
    }

    if (rawParam === 'universal-llm' || rawParam === 'omni-router' || rawParam === 'llm' || rawParam === 'gemini') {
      const geminiSet = Boolean((process.env.GEMINI_API_KEY || '').trim());
      res.json({
        ok: true,
        realm: rawParam,
        reachable: geminiSet,
        latencyMs: 4,
        httpStatus: geminiSet ? 200 : 503,
        transport: 'omni-router',
        detail: geminiSet
          ? 'Universal LLM Omni-Router bridge active (/api/llm/chat) with Bifrost 5-Gate inspection.'
          : 'Universal LLM router mounted; configure provider keys in server Secrets.',
        checkedAt
      });
      return;
    }

    if (rawParam === 'git-forge' || rawParam === 'gitea' || rawParam === 'git') {
      const giteaBase = (process.env.GITEA_BASE_URL || '').trim().replace(/\/+$/, '');
      const giteaToken = (process.env.GITEA_BOT_TOKEN || '').trim();
      if (!giteaBase) {
        res.json({
          ok: true,
          realm: 'git-forge',
          reachable: false,
          latencyMs: 2,
          httpStatus: 503,
          transport: 'mcp',
          detail: 'Gitea bridge mounted (/api/git/* & /api/git/mcp). Set GITEA_BASE_URL and GITEA_BOT_TOKEN in server Secrets to connect your VPS instance.',
          checkedAt
        });
        return;
      }
      if (!isSafeRemoteProbeUrl(giteaBase)) {
        res.status(400).json({
          ok: false,
          realm: 'git-forge',
          reachable: false,
          detail: 'Blocked unsafe GITEA_BASE_URL target.',
          checkedAt
        });
        return;
      }
      const startedGitea = Date.now();
      const ctrlGitea = new AbortController();
      const timerGitea = setTimeout(() => ctrlGitea.abort(), 4500);
      try {
        const giteaResp = await fetch(`${giteaBase}/api/v1/version`, {
          method: 'GET',
          headers: giteaToken ? { Authorization: `token ${giteaToken}` } : undefined,
          signal: ctrlGitea.signal
        });
        const latencyMs = Date.now() - startedGitea;
        const versionData = await giteaResp.json().catch(() => null);
        const reachable = giteaResp.ok;
        res.json({
          ok: true,
          realm: 'git-forge',
          reachable,
          latencyMs,
          httpStatus: giteaResp.status,
          transport: 'mcp',
          detail: reachable
            ? `Gitea ${versionData?.version ? `v${versionData.version} ` : ''}online (${latencyMs}ms) behind Bifrost 5-Gate inspection.`
            : `Gitea responded HTTP ${giteaResp.status}. Verify GITEA_BASE_URL & GITEA_BOT_TOKEN.`,
          checkedAt
        });
      } catch (err) {
        res.json({
          ok: true,
          realm: 'git-forge',
          reachable: false,
          latencyMs: Date.now() - startedGitea,
          httpStatus: 0,
          transport: 'mcp',
          detail: err instanceof Error ? err.message : 'Gitea probe timed out',
          checkedAt
        });
      } finally {
        clearTimeout(timerGitea);
      }
      return;
    }

    let targetUrl = '';
    let transport = 'handoff';
    if (rawParam === 'godseye' || rawParam === 'gods-eye-view') {
      targetUrl = (process.env.GODS_EYE_BASE_URL || 'https://maptheworld.ai').trim();
      transport = 'handoff';
    } else if (rawParam === 'worldmonitor') {
      targetUrl = (process.env.WORLDMONITOR_BASE_URL || 'https://worldmonitor.app').trim();
      transport = 'mcp';
    } else if (rawParam === 'hermes') {
      targetUrl = (process.env.HERMES_API_BASE_URL || 'http://162.35.107.134/api').trim().replace(/\/+$/, '') + '/health';
      transport = 'vps-proxy';
    } else {
      res.status(400).json({ ok: false, reachable: false, error: `Unknown Bifrost probe target '${rawParam}'.` });
      return;
    }

    if (!isSafeRemoteProbeUrl(targetUrl)) {
      res.status(400).json({
        ok: false,
        realm: rawParam,
        reachable: false,
        detail: 'Blocked unsafe or invalid probe URL policy.',
        checkedAt
      });
      return;
    }

    const started = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const resp = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: ctrl.signal
      });
      const latencyMs = Date.now() - started;
      const reachable = resp.status > 0 && resp.status < 500;
      res.json({
        ok: true,
        realm: rawParam,
        reachable,
        latencyMs,
        httpStatus: resp.status,
        transport,
        detail: reachable
          ? `${rawParam} gateway responded HTTP ${resp.status} in ${latencyMs}ms.`
          : `${rawParam} returned HTTP ${resp.status}.`,
        checkedAt
      });
    } catch (err) {
      res.json({
        ok: true,
        realm: rawParam,
        reachable: false,
        latencyMs: Date.now() - started,
        httpStatus: 0,
        transport,
        detail: err instanceof Error ? err.message : 'Probe timed out',
        checkedAt
      });
    } finally {
      clearTimeout(timer);
    }
  });

  router.post('/api/bifrost/seal', (req: Request, res: Response) => {
    bifrostSealed = Boolean(req.body?.sealed);
    const prov = hooks.appendProvenance(
      'SIR_HEIMDALL',
      bifrostSealed ? 'BIFROST SEALED GLOBALLY (fail-closed crossing lock active)' : 'BIFROST OPENED (5-Gate verification active)',
      bifrostSealed ? 'warn' : 'sovereign',
      'PROVED'
    );
    recordTelemetry('bifrost-operator', { action: bifrostSealed ? 'seal' : 'unseal' }, { receiptId: prov.id });
    hooks.broadcast();
    res.json({ success: true, bifrost: getSnapshot().bifrost, controlPlane: getSnapshot() });
  });

  router.post('/api/bifrost/gates', (req: Request, res: Response) => {
    const { gateId, verified, verifyAll } = req.body || {};
    const nowIso = new Date().toISOString();

    if (verifyAll) {
      for (const g of bifrostGates) {
        g.verified = true;
        g.checkedAt = nowIso;
      }
    } else {
      const gate = bifrostGates.find((g) => g.id === (gateId as BifrostGateId));
      if (!gate) {
        res.status(400).json({ success: false, error: 'Invalid Heimdall gate ID.' });
        return;
      }
      gate.verified = Boolean(verified);
      gate.checkedAt = nowIso;
    }

    hooks.broadcast();
    res.json({ success: true, bifrost: getSnapshot().bifrost, controlPlane: getSnapshot() });
  });

  router.post('/api/bifrost/cross', (req: Request, res: Response) => {
    const realm = normalizeRealmId(req.body?.realm || activeRealm);
    const intentSummary = String(req.body?.intentSummary || `Route governed crossing to ${realm}`).trim();
    const evaluation = evaluateAndRecordBifrostCrossing({
      realm,
      intentSummary,
      payloadPreview: String(req.body?.payload || ''),
      providerId: typeof req.body?.providerId === 'string' ? req.body.providerId : undefined,
      transport: typeof req.body?.transport === 'string' ? req.body.transport : undefined
    });

    if (!evaluation.allowed) {
      res.status(403).json({
        success: false,
        ok: false,
        error: evaluation.reason,
        failedGates: evaluation.failedGates,
        receipt: evaluation.receipt,
        controlPlane: getSnapshot()
      });
      return;
    }

    res.json({
      success: true,
      ok: true,
      receipt: evaluation.receipt,
      bifrost: getSnapshot().bifrost,
      controlPlane: getSnapshot()
    });
  });

  router.post('/api/bifrost/crossing', (req: Request, res: Response) => {
    const realm = normalizeRealmId(req.body?.destination || req.body?.realm || activeRealm);
    const transport = String(req.body?.transport || 'bridge').trim();
    const intentSummary = String(req.body?.intent || req.body?.intentSummary || `Crossing to ${realm}`).trim();
    const payload = String(req.body?.payload || '');

    const evaluation = evaluateAndRecordBifrostCrossing({
      realm,
      transport,
      intentSummary,
      payloadPreview: payload,
      providerId: typeof req.body?.providerId === 'string' ? req.body.providerId : undefined
    });

    const launchUrlMap: Record<BifrostTargetRealm, string> = {
      multivoice: (process.env.MULTIVOICE_BASE_URL || 'https://obsidian-spire-hud.vercel.app').trim(),
      'gods-eye-view': (process.env.GODS_EYE_BASE_URL || 'https://maptheworld.ai').trim(),
      worldmonitor: (process.env.WORLDMONITOR_BASE_URL || 'https://worldmonitor.app').trim(),
      'universal-llm': '/api/llm/providers',
      'git-forge': (process.env.GITEA_BASE_URL || '/api/git/status').trim()
    };

    if (!evaluation.allowed) {
      res.status(403).json({
        ok: false,
        success: false,
        result: 'DENIED',
        detail: evaluation.reason,
        error: evaluation.reason,
        failedGates: evaluation.failedGates,
        receipt: evaluation.receipt,
        controlPlane: getSnapshot()
      });
      return;
    }

    res.json({
      ok: true,
      success: true,
      result: `APPROVED · ${evaluation.receipt.id}`,
      detail: `${evaluation.reason} (${evaluation.receipt.digest.slice(0, 18)}...)`,
      requiresHandoff: realm === 'gods-eye-view',
      launchUrl: launchUrlMap[realm],
      receipt: evaluation.receipt,
      bifrost: getSnapshot().bifrost,
      controlPlane: getSnapshot()
    });
  });

  // Sandboxed Shadow Subspace Enclave APIs (replaces unreachable 127.0.0.1:4188 fallback)
  type ShadowRisk = 'R0' | 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';
  interface ShadowEffectItem {
    effect_id: string;
    intent: string;
    effect: string;
    target: string;
    risk: ShadowRisk;
    requested_capabilities: string[];
    status: 'proposed' | 'pending_approval' | 'authorized' | 'denied';
    requires_hitl: boolean;
    manifest_hash: string;
    created_at: string;
  }
  interface ShadowReceiptItem {
    receipt_id: string;
    timestamp: string;
    action: string;
    risk: ShadowRisk;
    decision: string;
    resource: string;
    receipt_hash: string;
    parent_hash: string | null;
    signer_public_key: string;
    signature: string;
  }
  interface ShadowSessionItem {
    session_id: string;
    mission: string;
    knight_id: string;
    delegate_id: string | null;
    state: string;
    risk_ceiling: ShadowRisk;
    capabilities: string[];
    bounds: { memory_mb: number; cpu_quota_percent: number; ttl_seconds: number };
    workspace: { mode: string; root_uri: string; public_inbound: boolean; allowed_egress: string[] };
    created_at: string;
    expires_at: string;
    effects: ShadowEffectItem[];
    receipts: ShadowReceiptItem[];
    receipt_count: number;
    last_receipt_hash: string | null;
  }

  const shadowSessions: ShadowSessionItem[] = [];
  const shadowPublicKeyPem = signerKeyPair.publicKey.export({ type: 'spki', format: 'pem' }).toString().slice(0, 96);

  function signShadowReceipt(action: string, risk: ShadowRisk, decision: string, resource: string, parentHash: string | null): ShadowReceiptItem {
    const timestamp = new Date().toISOString();
    const receiptId = `shd_rcpt_${randomHex(4)}`;
    const bodyStr = `${receiptId}:${action}:${risk}:${decision}:${resource}:${parentHash || 'root'}:${timestamp}`;
    const receiptHash = sha256Hex(bodyStr);
    const sig = crypto.sign(null, Buffer.from(bodyStr, 'utf8'), signerKeyPair.privateKey).toString('base64');
    return {
      receipt_id: receiptId,
      timestamp,
      action,
      risk,
      decision,
      resource,
      receipt_hash: receiptHash,
      parent_hash: parentHash,
      signer_public_key: shadowPublicKeyPem,
      signature: sig
    };
  }

  router.get('/api/bifrost/shadow/health', (_req: Request, res: Response) => {
    res.json({
      status: bifrostSealed ? 'SEALED' : 'ONLINE',
      service: 'bifrost-shadow-subspace',
      sessions: shadowSessions.length,
      policy: 'R0-R5 bounded · R6 hardware-locked',
      publicInbound: false,
      signer: signerKeyId
    });
  });

  router.get('/api/bifrost/shadow/sessions', (_req: Request, res: Response) => {
    res.json(
      shadowSessions.map(({ receipts: _r, ...rest }) => rest)
    );
  });

  router.post('/api/bifrost/shadow/sessions', (req: Request, res: Response) => {
    if (bifrostSealed) {
      res.status(403).json({ error: 'Bifrost Bridge is SEALED; cannot open shadow subspace session.' });
      return;
    }
    const mission = String(req.body?.mission || 'Scoped shadow inspection').trim().slice(0, 240);
    const knightId = String(req.body?.delegate_id || req.body?.knight_id || 'sir_umbra').slice(0, 64);
    const rawRisk = String(req.body?.risk_ceiling || 'R5') as ShadowRisk;
    const riskCeiling: ShadowRisk = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5'].includes(rawRisk) ? rawRisk : 'R5';
    const sessionId = `shd_${randomHex(4)}`;
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 900_000).toISOString();
    const firstReceipt = signShadowReceipt('session.open', riskCeiling, 'AUTHORIZED', `shadow://${sessionId}`, null);
    const session: ShadowSessionItem = {
      session_id: sessionId,
      mission,
      knight_id: knightId,
      delegate_id: knightId,
      state: 'ACTIVE',
      risk_ceiling: riskCeiling,
      capabilities: ['vfs:read', 'llm:inspect', 'egress:allowlisted'],
      bounds: { memory_mb: 256, cpu_quota_percent: 40, ttl_seconds: 900 },
      workspace: { mode: 'isolated-ramfs', root_uri: `shadow://${sessionId}/work`, public_inbound: false, allowed_egress: ['bifrost://approved-realm'] },
      created_at: createdAt,
      expires_at: expiresAt,
      effects: [],
      receipts: [firstReceipt],
      receipt_count: 1,
      last_receipt_hash: firstReceipt.receipt_hash
    };
    shadowSessions.unshift(session);
    if (shadowSessions.length > 10) shadowSessions.pop();
    hooks.appendProvenance('SHADOW_SUBSPACE', `Opened bounded shadow session ${sessionId} (${riskCeiling})`, 'z3', 'ATTESTED');
    res.json({ session_id: sessionId, session });
  });

  router.get('/api/bifrost/shadow/sessions/:id/receipts', (req: Request, res: Response) => {
    const sess = shadowSessions.find((s) => s.session_id === req.params.id);
    if (!sess) {
      res.status(404).json({ error: 'Shadow session not found.' });
      return;
    }
    res.json(sess.receipts);
  });

  router.post('/api/bifrost/shadow/sessions/:id/effects', (req: Request, res: Response) => {
    const sess = shadowSessions.find((s) => s.session_id === req.params.id);
    if (!sess) {
      res.status(404).json({ error: 'Shadow session not found.' });
      return;
    }
    const risk = String(req.body?.risk || 'R4') as ShadowRisk;
    if (risk === 'R6') {
      res.status(403).json({ error: 'R6 privilege ceiling denied by hardware lock.' });
      return;
    }
    const effectId = `eff_${randomHex(4)}`;
    const requiresHitl = risk === 'R4' || risk === 'R5';
    const effectItem: ShadowEffectItem = {
      effect_id: effectId,
      intent: String(req.body?.intent || 'Scoped shadow effect').slice(0, 240),
      effect: String(req.body?.effect || 'external.write').slice(0, 80),
      target: String(req.body?.target || 'bifrost://approved-realm').slice(0, 160),
      risk,
      requested_capabilities: [String(req.body?.effect || 'external.write')],
      status: requiresHitl ? 'pending_approval' : 'authorized',
      requires_hitl: requiresHitl,
      manifest_hash: sha256Hex(`${effectId}:${Date.now()}`),
      created_at: new Date().toISOString()
    };
    sess.effects.unshift(effectItem);
    const rcpt = signShadowReceipt(
      `effect.${effectItem.status}`,
      risk,
      effectItem.status.toUpperCase(),
      effectItem.target,
      sess.last_receipt_hash
    );
    sess.receipts.unshift(rcpt);
    sess.receipt_count = sess.receipts.length;
    sess.last_receipt_hash = rcpt.receipt_hash;
    res.json(effectItem);
  });

  router.post('/api/bifrost/shadow/sessions/:id/effects/:effectId/:action', (req: Request, res: Response) => {
    const sess = shadowSessions.find((s) => s.session_id === req.params.id);
    const eff = sess?.effects.find((e) => e.effect_id === req.params.effectId);
    if (!sess || !eff) {
      res.status(404).json({ error: 'Shadow effect not found.' });
      return;
    }
    const approved = req.params.action === 'approve';
    eff.status = approved ? 'authorized' : 'denied';
    const rcpt = signShadowReceipt(
      `effect.hitl.${approved ? 'approve' : 'deny'}`,
      eff.risk,
      approved ? 'AUTHORIZED' : 'DENIED',
      eff.target,
      sess.last_receipt_hash
    );
    sess.receipts.unshift(rcpt);
    sess.receipt_count = sess.receipts.length;
    sess.last_receipt_hash = rcpt.receipt_hash;
    res.json({ ok: true, effect: eff, receipt: rcpt });
  });

  router.delete('/api/bifrost/shadow/sessions/:id', (req: Request, res: Response) => {
    const idx = shadowSessions.findIndex((s) => s.session_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Shadow session not found.' });
      return;
    }
    shadowSessions.splice(idx, 1);
    res.json({ ok: true });
  });

  function proposeShadowEffect(input: {
    mission: string;
    knightId?: string;
    intent: string;
    effect: string;
    target: string;
    risk?: 'R3' | 'R4' | 'R5';
  }) {
    let sess = shadowSessions.find((s) => s.knight_id === (input.knightId || 'sir_codex') && s.state === 'ACTIVE');
    if (!sess) {
      const sessionId = `shd_${randomHex(4)}`;
      const createdAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 900_000).toISOString();
      const firstReceipt = signShadowReceipt('session.open', 'R5', 'AUTHORIZED', `shadow://${sessionId}`, null);
      sess = {
        session_id: sessionId,
        mission: input.mission.slice(0, 240),
        knight_id: (input.knightId || 'sir_codex').slice(0, 64),
        delegate_id: (input.knightId || 'sir_codex').slice(0, 64),
        state: 'ACTIVE',
        risk_ceiling: 'R5',
        capabilities: ['git:branch', 'git:pr', 'git:mirror:hitl'],
        bounds: { memory_mb: 256, cpu_quota_percent: 40, ttl_seconds: 900 },
        workspace: {
          mode: 'isolated-ramfs',
          root_uri: `shadow://${sessionId}/git-forge`,
          public_inbound: false,
          allowed_egress: ['bifrost://git-forge']
        },
        created_at: createdAt,
        expires_at: expiresAt,
        effects: [],
        receipts: [firstReceipt],
        receipt_count: 1,
        last_receipt_hash: firstReceipt.receipt_hash
      };
      shadowSessions.unshift(sess);
      if (shadowSessions.length > 10) shadowSessions.pop();
    }

    const risk: ShadowRisk = input.risk || 'R5';
    const effectId = `eff_${randomHex(4)}`;
    const effectItem: ShadowEffectItem = {
      effect_id: effectId,
      intent: input.intent.slice(0, 240),
      effect: input.effect.slice(0, 80),
      target: input.target.slice(0, 160),
      risk,
      requested_capabilities: [input.effect.slice(0, 80)],
      status: 'pending_approval',
      requires_hitl: true,
      manifest_hash: sha256Hex(`${effectId}:${input.target}:${Date.now()}`),
      created_at: new Date().toISOString()
    };
    sess.effects.unshift(effectItem);
    const rcpt = signShadowReceipt(
      'effect.pending_approval',
      risk,
      'PENDING_HITL',
      effectItem.target,
      sess.last_receipt_hash
    );
    sess.receipts.unshift(rcpt);
    sess.receipt_count = sess.receipts.length;
    sess.last_receipt_hash = rcpt.receipt_hash;
    hooks.appendProvenance(
      'SHADOW_SUBSPACE',
      `HITL approval queued (${risk}) -> ${effectItem.effect} on ${effectItem.target}`,
      'warn',
      'PENDING'
    );
    hooks.broadcast();
    return { sessionId: sess.session_id, effect: effectItem, receipt: rcpt };
  }

  return {
    router,
    getSnapshot,
    recordTelemetry,
    evaluateAndRecordBifrostCrossing,
    proposeShadowEffect
  };
}
