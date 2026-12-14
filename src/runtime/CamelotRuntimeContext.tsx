import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import type { CloudBrainSnapshot, KnightStance } from '../types/cloudBrain';
import { webMcpManager } from './WebMcpRegistry';

export type TaskState =
  | 'PROPOSED'
  | 'POLICY_PENDING'
  | 'APPROVAL_PENDING'
  | 'LEASED'
  | 'VFS_PREFLIGHT'
  | 'QUEUED'
  | 'RUNNING'
  | 'VERIFYING'
  | 'RESOLVED'
  | 'RECEIPTED'
  | 'DENIED'
  | 'FAILED'
  | 'REVOKED'
  | 'QUARANTINED';

export interface RuntimeTaskSnapshot {
  missionId: string;
  taskId: string;
  state: TaskState;
  authorityEpoch: number;
  updatedAt: string;
  lastEventId: string;
  lastSequence: number;
  receiptId?: string | null;
}

export interface RuntimeWorkspaceSnapshot {
  tenantId: string;
  workspaceId: string;
  authorityEpoch: number;
  generatedAt: string;
  lastSequence: number;
  tasks: RuntimeTaskSnapshot[];
}

export interface RuntimeWorkspaceEvent {
  schemaVersion: 'workspace-event/1';
  id: string;
  type: string;
  occurredAt: string;
  tenantId: string;
  workspaceId: string;
  cartridgeId: string;
  missionId: string;
  traceId: string;
  sequence: number;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  visibility: 'user' | 'operator' | 'audit';
  payload: unknown;
  provenance: {
    source: string;
    nodeId?: string;
    policyDecisionId?: string;
    capabilityLeaseId?: string;
    receiptId?: string;
  };
  integrity: {
    payloadHash: string;
    signerPublicKey?: string;
    signature?: string;
  };
}

export interface LiveProcessRow {
  pid: number;
  name: string;
  cpu: number;
  ramMB: number;
  cgroup: string;
  status: string;
}

export interface CommandResult {
  success: boolean;
  command: string;
  reclaimedMB: number;
  message: string;
  timestamp: string;
}

export interface DispatchResult {
  success: boolean;
  assignedTo: string;
  task: string;
  xpEarned: number;
  receiptHash: string;
  droppedArtifact: {
    id: string;
    name: string;
    rarity: string;
    bonusRamMB: number;
  } | null;
}

export type RuntimeConnectionState = 'unconfigured' | 'connecting' | 'live' | 'degraded';

interface CamelotRuntimeValue {
  connectionState: RuntimeConnectionState;
  tenantId: string;
  workspaceId: string;
  cloudBrain: CloudBrainSnapshot | null;
  processes: LiveProcessRow[];
  snapshot: RuntimeWorkspaceSnapshot | null;
  recentEvents: RuntimeWorkspaceEvent[];
  lastError: string | null;
  lastBanner: string | null;
  refresh: () => Promise<void>;
  dispatchTask: (knightId: string, taskName: string) => Promise<DispatchResult | null>;
  setKnightStance: (knightId: string, stance: KnightStance) => Promise<void>;
  rebalanceTwinBrains: (localPercent: number) => Promise<void>;
  executeCommand: (command: string, serviceId?: string) => Promise<CommandResult | null>;
  claimLoot: (artifactId: string) => Promise<void>;
}

const CamelotRuntimeContext = createContext<CamelotRuntimeValue | null>(null);

function mapCloudBrainToLegacySnapshot(cb: CloudBrainSnapshot | null): RuntimeWorkspaceSnapshot | null {
  if (!cb) return null;
  return {
    tenantId: 'sovereign-vps',
    workspaceId: cb.host.hostname,
    authorityEpoch: cb.authorityEpoch,
    generatedAt: cb.timestamp,
    lastSequence: cb.sequence,
    tasks: cb.quests.map((q) => ({
      missionId: q.id,
      taskId: q.title,
      state: q.status === 'COMPLETED' ? 'RECEIPTED' : q.status === 'VERIFYING' ? 'VERIFYING' : 'RUNNING',
      authorityEpoch: cb.authorityEpoch,
      updatedAt: cb.timestamp,
      lastEventId: cb.provenance.at(-1)?.id || 'wal-0',
      lastSequence: cb.sequence,
      receiptId: cb.provenance.at(-1)?.hash || null
    }))
  };
}

export function CamelotRuntimeProvider({ children }: PropsWithChildren) {
  const [connectionState, setConnectionState] = useState<RuntimeConnectionState>('connecting');
  const [cloudBrain, setCloudBrain] = useState<CloudBrainSnapshot | null>(null);
  const [processes, setProcesses] = useState<LiveProcessRow[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastBanner, setLastBanner] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  const showBanner = useCallback((msg: string) => {
    setLastBanner(msg);
    setTimeout(() => {
      setLastBanner((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const applySnapshot = useCallback((next: CloudBrainSnapshot) => {
    setCloudBrain(next);
    webMcpManager.syncKnights(next.knights);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [stateRes, diagRes] = await Promise.all([
        fetch('/api/cloud-brain/state', { headers: { Accept: 'application/json' }, cache: 'no-store' }),
        fetch('/api/vps/diagnostics', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      ]);

      if (!stateRes.ok) {
        throw new Error(`Cloud Brain state failed (${stateRes.status})`);
      }
      const next = (await stateRes.json()) as CloudBrainSnapshot;
      applySnapshot(next);

      if (diagRes.ok) {
        const diag = await diagRes.json();
        if (Array.isArray(diag.processes)) {
          setProcesses(diag.processes);
        }
      }
      setLastError(null);
    } catch (error) {
      setConnectionState('degraded');
      setLastError(error instanceof Error ? error.message : String(error));
    }
  }, [applySnapshot]);

  const dispatchTask = useCallback(
    async (knightId: string, taskName: string): Promise<DispatchResult | null> => {
      try {
        const res = await fetch('/api/cloud-brain/dispatch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ knightId, taskName })
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data.snapshot) applySnapshot(data.snapshot as CloudBrainSnapshot);
        const dropNote = data.droppedArtifact
          ? ` | LOOT DROP: ${data.droppedArtifact.name} (${data.droppedArtifact.rarity})`
          : '';
        showBanner(`${data.assignedTo}: '${data.task}' (+${data.xpEarned} XP)${dropNote}`);
        return data as DispatchResult;
      } catch (err) {
        setLastError(err instanceof Error ? err.message : String(err));
        return null;
      }
    },
    [applySnapshot, showBanner]
  );

  const setKnightStance = useCallback(
    async (knightId: string, stance: KnightStance) => {
      try {
        const res = await fetch('/api/cloud-brain/knight/stance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ knightId, stance })
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.snapshot) applySnapshot(data.snapshot as CloudBrainSnapshot);
        showBanner(`${data.knight?.name || knightId} shifted to ${stance} stance`);
      } catch (err) {
        setLastError(err instanceof Error ? err.message : String(err));
      }
    },
    [applySnapshot, showBanner]
  );

  const rebalanceTwinBrains = useCallback(
    async (localPercent: number) => {
      try {
        const res = await fetch('/api/cloud-brain/rebalance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ localSharePercent: localPercent })
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.snapshot) applySnapshot(data.snapshot as CloudBrainSnapshot);
        showBanner(`Twin Brains rebalanced: ${localPercent}% Local <-> ${100 - localPercent}% Cloud`);
      } catch (err) {
        setLastError(err instanceof Error ? err.message : String(err));
      }
    },
    [applySnapshot, showBanner]
  );

  const executeCommand = useCallback(
    async (command: string, serviceId?: string): Promise<CommandResult | null> => {
      try {
        const res = await fetch('/api/vps/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ command, serviceId })
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data.snapshot) applySnapshot(data.snapshot as CloudBrainSnapshot);
        showBanner(data.message);
        return data as CommandResult;
      } catch (err) {
        setLastError(err instanceof Error ? err.message : String(err));
        return null;
      }
    },
    [applySnapshot, showBanner]
  );

  const claimLoot = useCallback(
    async (artifactId: string) => {
      try {
        const res = await fetch('/api/cloud-brain/loot/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ artifactId })
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.snapshot) applySnapshot(data.snapshot as CloudBrainSnapshot);
        if (data.artifact) {
          showBanner(`Artifact Claimed: ${data.artifact.name} (-${data.artifact.bonusRamMB} MB RAM, +150 XP)`);
        }
      } catch (err) {
        setLastError(err instanceof Error ? err.message : String(err));
      }
    },
    [applySnapshot, showBanner]
  );

  // Register WebMCP bridge and connect SSE stream
  useEffect(() => {
    webMcpManager.init();
    webMcpManager.setBridge({
      dispatch: (knightId, taskName) => {
        void dispatchTask(knightId, taskName);
      },
      reflux: () => {
        void executeCommand('reflux-memory');
      }
    });

    let disposed = false;
    setConnectionState('connecting');

    const connect = async () => {
      await refresh();
      if (disposed) return;

      const source = new EventSource('/api/cloud-brain/stream');
      sourceRef.current = source;

      source.onopen = () => {
        if (!disposed) {
          setConnectionState('live');
          setLastError(null);
        }
      };

      source.addEventListener('cloud-brain-sync', (rawEvent) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse((rawEvent as MessageEvent).data) as CloudBrainSnapshot;
          applySnapshot(parsed);
          setConnectionState('live');
        } catch {
          // ignore malformed heartbeat frame
        }
      });

      source.onerror = () => {
        if (!disposed) {
          setConnectionState('degraded');
        }
      };
    };

    void connect();

    // Periodic process matrix refresh every 4s
    const diagTimer = setInterval(() => {
      void fetch('/api/vps/diagnostics', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.processes && !disposed) {
            setProcesses(d.processes);
          }
        })
        .catch(() => {
          // handled gracefully by SSE status
        });
    }, 4000);

    return () => {
      disposed = true;
      clearInterval(diagTimer);
      sourceRef.current?.close();
      sourceRef.current = null;
    };
  }, [applySnapshot, dispatchTask, executeCommand, refresh]);

  const snapshot = useMemo(() => mapCloudBrainToLegacySnapshot(cloudBrain), [cloudBrain]);
  const recentEvents = useMemo<RuntimeWorkspaceEvent[]>(
    () =>
      (cloudBrain?.provenance || []).map((p) => ({
        schemaVersion: 'workspace-event/1',
        id: p.id,
        type: p.action,
        occurredAt: p.timestamp,
        tenantId: 'sovereign-vps',
        workspaceId: cloudBrain?.host.hostname || 'vps3573819',
        cartridgeId: p.actor,
        missionId: p.id,
        traceId: p.hash,
        sequence: p.sequence,
        classification: 'internal',
        visibility: 'operator',
        payload: p,
        provenance: { source: p.actor, receiptId: p.hash },
        integrity: { payloadHash: p.hash }
      })),
    [cloudBrain]
  );

  const value = useMemo<CamelotRuntimeValue>(
    () => ({
      connectionState,
      tenantId: 'sovereign-vps',
      workspaceId: cloudBrain?.host.hostname || 'vps3573819',
      cloudBrain,
      processes,
      snapshot,
      recentEvents,
      lastError,
      lastBanner,
      refresh,
      dispatchTask,
      setKnightStance,
      rebalanceTwinBrains,
      executeCommand,
      claimLoot
    }),
    [
      connectionState,
      cloudBrain,
      processes,
      snapshot,
      recentEvents,
      lastError,
      lastBanner,
      refresh,
      dispatchTask,
      setKnightStance,
      rebalanceTwinBrains,
      executeCommand,
      claimLoot
    ]
  );

  return <CamelotRuntimeContext.Provider value={value}>{children}</CamelotRuntimeContext.Provider>;
}

export function useCamelotRuntime(): CamelotRuntimeValue {
  const context = useContext(CamelotRuntimeContext);
  if (!context) {
    throw new Error('useCamelotRuntime must be used inside CamelotRuntimeProvider');
  }
  return context;
}
