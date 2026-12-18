import type { WorldTreeChapterId } from '../../types/forgeTypes';
import type { DrawerMode } from '../dualsync/DualSyncDrawers';
import type { StratumModalType } from '../dualsync/DualSyncStage';

export const WORLD_TREE_CONTROL_CENTER_IMG =
  '/assets/aistudio/world-tree-control-center_e74b7536.jpg';

export type HubRealmId = 'throne' | 'brains' | 'mempalace' | 'bifrost';

export type HubHandoffTarget =
  | { kind: 'chapter'; chapterId: WorldTreeChapterId }
  | { kind: 'modal'; modal: StratumModalType | 'diagnostics' }
  | { kind: 'drawer'; drawer: Exclude<DrawerMode, null> };

export interface HubEndpointNode {
  label: string;
  uri: string;
  description: string;
  target: HubHandoffTarget;
}

export interface HubRealm {
  id: HubRealmId;
  chapterId: Exclude<WorldTreeChapterId, 'hero' | 'nexus'>;
  index: string;
  name: string;
  system: string;
  summary: string;
  color: string;
  latencyMs: number;
  imagePosition: string;
  nodes: HubEndpointNode[];
  defaultTarget: HubHandoffTarget;
}

export interface NexusServiceRoute {
  id: string;
  name: string;
  uri: string;
  baseLatencyMs: number;
  status: 'active' | 'standby';
  realmId: HubRealmId;
  summary: string;
  target: HubHandoffTarget;
}

export const HUB_REALMS: HubRealm[] = [
  {
    id: 'throne',
    chapterId: 'apex',
    index: 'I',
    name: 'The Throne Room',
    system: 'HERMES DASHBOARD · APEX SKILLS',
    summary:
      'The sovereign command chamber. Convene the Council of Mages, inspect missions, run progressive SKILL.md modules, and coordinate every service from one operational council.',
    color: '#f2bd62',
    latencyMs: 8,
    imagePosition: 'center 24%',
    defaultTarget: { kind: 'chapter', chapterId: 'apex' },
    nodes: [
      {
        label: 'Council',
        uri: 'throne://council',
        description: 'Open the live Knights & Council of Mages roster drawer.',
        target: { kind: 'drawer', drawer: 'knights' }
      },
      {
        label: 'Missions',
        uri: 'throne://missions',
        description: 'Jump to Stratum 01 Apex Skills & Deep Research console.',
        target: { kind: 'chapter', chapterId: 'apex' }
      },
      {
        label: 'Agents',
        uri: 'throne://agents',
        description: 'Inspect the Memcastle Redis 8.2.1 palace & persona enclave.',
        target: { kind: 'modal', modal: 'memcastle' }
      },
      {
        label: 'Telemetry',
        uri: 'throne://telemetry',
        description: 'Open full host System Diagnostics & 8GB Scarcity telemetry.',
        target: { kind: 'modal', modal: 'diagnostics' }
      }
    ]
  },
  {
    id: 'brains',
    chapterId: 'brains',
    index: 'II',
    name: 'The Twin Brains',
    system: 'OPEN-NOTEBOOK + GEMINI NOTEBOOKLM',
    summary:
      'Local reasoning and cloud synthesis share one cognitive bus. Move from private research to grounded multimodal intelligence without breaking context.',
    color: '#50e6ff',
    latencyMs: 12,
    imagePosition: 'center 38%',
    defaultTarget: { kind: 'chapter', chapterId: 'brains' },
    nodes: [
      {
        label: 'Open Notebook',
        uri: 'brains://open-notebook',
        description: 'Focus the self-hosted Open-Notebook synthesis & document studio.',
        target: { kind: 'chapter', chapterId: 'brains' }
      },
      {
        label: 'NotebookLM',
        uri: 'brains://notebooklm',
        description: 'Open the Twin Brains Neural Synapse inspector modal.',
        target: { kind: 'modal', modal: 'twin_brains' }
      },
      {
        label: 'Context Sync',
        uri: 'brains://context-sync',
        description: 'Open the live Mesh & Twin Brains routing drawer.',
        target: { kind: 'drawer', drawer: 'mesh' }
      },
      {
        label: 'Research',
        uri: 'brains://research',
        description: 'Navigate to grounded Google Search & Deep Research workspace.',
        target: { kind: 'chapter', chapterId: 'apex' }
      }
    ]
  },
  {
    id: 'mempalace',
    chapterId: 'ouroboros',
    index: 'III',
    name: 'Mempalace',
    system: 'VFS ICM FILE STORAGE · HERMES MEMORY',
    summary:
      'A navigable memory substrate for files, embeddings, agent artifacts, and reflected context. Every root resolves to a real path across MEMORY.md and Firestore.',
    color: '#42f0c1',
    latencyMs: 4,
    imagePosition: 'center 74%',
    defaultTarget: { kind: 'chapter', chapterId: 'ouroboros' },
    nodes: [
      {
        label: '/vfs/mempalace',
        uri: 'mempalace://vfs-mempalace',
        description: 'Inspect the Memcastle VFS memory vault and slab allocations.',
        target: { kind: 'modal', modal: 'memcastle' }
      },
      {
        label: 'ICM Index',
        uri: 'mempalace://icm-index',
        description: 'Focus the Hermes bounded memory & Council Persona chapter.',
        target: { kind: 'chapter', chapterId: 'ouroboros' }
      },
      {
        label: 'Refractions',
        uri: 'mempalace://refractions',
        description: 'Open the Open Viking VFS Refractions deep inspector.',
        target: { kind: 'modal', modal: 'viking' }
      },
      {
        label: 'File Explorer',
        uri: 'mempalace://file-explorer',
        description: 'Inspect Ouroboros 1.58-bit ternary recurrent state records.',
        target: { kind: 'modal', modal: 'ouroboros' }
      }
    ]
  },
  {
    id: 'bifrost',
    chapterId: 'rivers',
    index: 'IV',
    name: 'The Bifrost Bridge',
    system: 'OMNI-ROUTER FABRIC · HYPERFRAMES ROOTS',
    summary:
      'Intent enters once and exits through the best path. Ouroboros governs Omni-router, 9Router, BitRouter, and Atlas inference alongside deterministic 30fps creative synthesis.',
    color: '#ba83ff',
    latencyMs: 12,
    imagePosition: 'center 58%',
    defaultTarget: { kind: 'chapter', chapterId: 'rivers' },
    nodes: [
      {
        label: 'Omni-router',
        uri: 'bifrost://omni-router',
        description: 'Open the Heimdall 5-Gate Bifrost zero-trust gateway & Universal LLM router.',
        target: { kind: 'drawer', drawer: 'bifrost' }
      },
      {
        label: '9Router',
        uri: 'bifrost://9router',
        description: 'Inspect distributed mesh channels and peer failover routes.',
        target: { kind: 'drawer', drawer: 'mesh' }
      },
      {
        label: 'BitRouter',
        uri: 'bifrost://bitrouter',
        description: 'Open the 1.58-bit ternary Ouroboros inference loop modal.',
        target: { kind: 'modal', modal: 'ouroboros' }
      },
      {
        label: 'Atlas Inference',
        uri: 'bifrost://atlas-inference',
        description: 'Focus Stratum 04 Roots HyperFrames, Omni Video & Genie 4 foundry.',
        target: { kind: 'chapter', chapterId: 'rivers' }
      }
    ]
  }
];

export const NEXUS_ROUTES: NexusServiceRoute[] = [
  {
    id: 'hermes',
    name: 'HERMES VPS',
    uri: 'http://162.35.107.134/api',
    baseLatencyMs: 8,
    status: 'active',
    realmId: 'mempalace',
    summary: 'Live Ubuntu 26.04 NousResearch HermesAgent OpenAI-compatible proxy bridged into Ouroboros, Open-Notebook, and NotebookLM.',
    target: { kind: 'chapter', chapterId: 'ouroboros' }
  },
  {
    id: 'notebooklm-mcp',
    name: 'NOTEBOOKLM MCP',
    uri: 'mcp://notebooklm/jsonrpc',
    baseLatencyMs: 11,
    status: 'active',
    realmId: 'brains',
    summary: 'Google Tenant notebooklm-py & notebooklm-mcp-cli JSON-RPC 2.0 server, CLI workbench, and Studio WAV synthesizer.',
    target: { kind: 'chapter', chapterId: 'brains' }
  },
  {
    id: 'open-notebook',
    name: 'OPEN NOTEBOOK',
    uri: 'brain://local/reason',
    baseLatencyMs: 12,
    status: 'active',
    realmId: 'brains',
    summary: 'Self-hosted SurrealDB knowledge canvas with grounded Hermes VPS synthesis and document pipelines.',
    target: { kind: 'chapter', chapterId: 'brains' }
  },
  {
    id: 'godot-bridge',
    name: 'GODOT BRIDGE',
    uri: 'ws:///ws/godot',
    baseLatencyMs: 4,
    status: 'active',
    realmId: 'throne',
    summary: 'Server-authoritative real-time WebSocket bridge linking Cyberdad247/godot spatial clients to the World Tree control plane.',
    target: { kind: 'chapter', chapterId: 'nexus' }
  },
  {
    id: 'multivoice',
    name: 'MULTIVOICE',
    uri: 'voice://arthur/router',
    baseLatencyMs: 16,
    status: 'active',
    realmId: 'bifrost',
    summary: 'Arthur MultiVoice Router orchestrating Gemini 3.8 TTS, dual-host podcasts, 3.5 Transcribe STT, and 4 Live voice.',
    target: { kind: 'chapter', chapterId: 'nexus' }
  },
  {
    id: 'atlas',
    name: 'ATLAS',
    uri: 'infer://atlas/select',
    baseLatencyMs: 18,
    status: 'standby',
    realmId: 'bifrost',
    summary: 'Omni-router inference selector governing Bifrost gates, HyperFrames, Omni Video, and Genie 4.',
    target: { kind: 'chapter', chapterId: 'rivers' }
  },
  {
    id: 'gitea-forge',
    name: 'GIT FORGE MCP',
    uri: 'bifrost://git-forge',
    baseLatencyMs: 9,
    status: 'active',
    realmId: 'bifrost',
    summary: 'Self-hosted Gitea REST & MCP server proxy with branch protection, Payload secret scan, and Shadow Subspace R5 mirror governance.',
    target: { kind: 'chapter', chapterId: 'nexus' }
  }
];

export function getHubRealmByChapter(
  chapterId: Exclude<WorldTreeChapterId, 'hero' | 'nexus'>
): HubRealm {
  return HUB_REALMS.find((r) => r.chapterId === chapterId) || HUB_REALMS[0];
}

export function getHubRealmById(realmId: HubRealmId): HubRealm {
  return HUB_REALMS.find((r) => r.id === realmId) || HUB_REALMS[0];
}
