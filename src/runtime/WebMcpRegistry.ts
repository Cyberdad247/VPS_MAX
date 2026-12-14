/**
 * WebMCP Global Registry (window.__WEBMCP_REGISTRY)
 * Enables autonomous agents and UI panels to inspect Cloud Brain Knights,
 * dispatch tasks, and trigger NVMe memory reflux without DOM scraping.
 */

import type { PersonaKnight } from '../types/cloudBrain';

export interface WebMcpKnight {
  id: string;
  name: string;
  title: string;
  role: string;
  status: 'ACTIVE' | 'IDLE' | 'THROTTLED' | 'VERIFYING' | 'OVERCLOCKED';
  vramMB: number;
  assignedTasks: number;
  lastActive: string;
}

export interface WebMcpTaskResult {
  success: boolean;
  assignedTo?: string;
  task?: string;
  error?: string;
  receiptHash?: string;
  timestamp: string;
}

export interface WebMcpMemoryRefluxResult {
  status: 'COMPRESSED' | 'REFUSED';
  memoryDelta: string;
  reclaimedBytes: number;
  targetStorage: string;
  timestamp: string;
}

export interface WebMcpRegistryInterface {
  list_knights: () => WebMcpKnight[];
  inspect_knight: (knightId: string) => WebMcpKnight | undefined;
  dispatch_task: (knightId: string, taskName: string) => WebMcpTaskResult;
  reflux_memory: () => WebMcpMemoryRefluxResult;
  version: string;
}

declare global {
  interface Window {
    __WEBMCP_REGISTRY?: WebMcpRegistryInterface;
  }
}

export const INITIAL_KNIGHTS: WebMcpKnight[] = [
  {
    id: 'anya_omega',
    name: 'Anya Ω',
    title: 'The Ethereal Gate & APEE v8.0',
    role: 'Triple-QFT Purge & Zero-Leakage Shield',
    status: 'ACTIVE',
    vramMB: 42,
    assignedTasks: 6,
    lastActive: 'Just now'
  },
  {
    id: 'merlin_omega',
    name: 'Merlin Ω',
    title: 'CloudBrain DAG & Rigor Synthesizer',
    role: 'Graph-of-Thoughts & Split-Brain Router',
    status: 'ACTIVE',
    vramMB: 96,
    assignedTasks: 5,
    lastActive: '2s ago'
  },
  {
    id: 'sir_codex',
    name: 'Sir Codex',
    title: 'Zero-Copy WASI & Rust Artificer',
    role: 'Ouroboros 1.58b & WASM32 Sandbox',
    status: 'OVERCLOCKED',
    vramMB: 48,
    assignedTasks: 8,
    lastActive: 'Just now'
  },
  {
    id: 'lady_mnemosyne',
    name: 'Lady Mnemosyne Ω',
    title: 'Guardian of MemCastle & VFS',
    role: 'MemPalace Vector & viking:// Refractions',
    status: 'ACTIVE',
    vramMB: 118,
    assignedTasks: 7,
    lastActive: '1s ago'
  },
  {
    id: 'sir_boris',
    name: 'Sir Boris',
    title: 'Kinetic UI & Sentinel Guard',
    role: '3D Spatial Grid & Z3 Invariant Lock',
    status: 'VERIFYING',
    vramMB: 36,
    assignedTasks: 4,
    lastActive: '3s ago'
  }
];

interface WebMcpBridge {
  dispatch?: (knightId: string, taskName: string) => void;
  reflux?: () => void;
}

class WebMcpManager {
  private knights: WebMcpKnight[] = [...INITIAL_KNIGHTS];
  private listeners: Set<(event: string, payload: unknown) => void> = new Set();
  private bridge: WebMcpBridge = {};

  public setBridge(bridge: WebMcpBridge) {
    this.bridge = bridge;
  }

  public syncKnights(next: PersonaKnight[]) {
    if (!next.length) return;
    this.knights = next.map((k) => ({
      id: k.id,
      name: k.name,
      title: k.title,
      role: k.role,
      status: k.status,
      vramMB: k.vramMB,
      assignedTasks: k.assignedTasks,
      lastActive: k.lastActive
    }));
  }

  public subscribe(cb: (event: string, payload: unknown) => void) {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify(event: string, payload: unknown) {
    this.listeners.forEach((cb) => cb(event, payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('camelot-webmcp-event', { detail: { event, payload } }));
    }
  }

  public init() {
    if (typeof window === 'undefined') return;

    window.__WEBMCP_REGISTRY = {
      version: '2.0.0-omega-excalibur',
      list_knights: () => this.knights,
      inspect_knight: (knightId: string) => this.knights.find((k) => k.id === knightId),
      dispatch_task: (knightId: string, taskName: string) => {
        const knight = this.knights.find((k) => k.id === knightId) || this.knights[0];
        if (!knight) {
          return {
            success: false,
            error: `Knight '${knightId}' not found in active roster.`,
            timestamp: new Date().toISOString()
          };
        }

        knight.status = 'ACTIVE';
        knight.assignedTasks += 1;
        knight.lastActive = 'Just now';

        const receiptHash = `0x${Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;
        const result: WebMcpTaskResult = {
          success: true,
          assignedTo: knight.name,
          task: taskName,
          receiptHash,
          timestamp: new Date().toISOString()
        };

        this.bridge.dispatch?.(knight.id, taskName);
        this.notify('task_dispatched', { knight, taskName, receiptHash });
        return result;
      },
      reflux_memory: () => {
        const result: WebMcpMemoryRefluxResult = {
          status: 'COMPRESSED',
          memoryDelta: '-128 MiB',
          reclaimedBytes: 134217728,
          targetStorage: '/vfs/mempalace/reflux.bin',
          timestamp: new Date().toISOString()
        };

        this.knights.forEach((k) => {
          if (k.vramMB > 32) k.vramMB = Math.max(32, k.vramMB - 6);
        });

        this.bridge.reflux?.();
        this.notify('memory_refluxed', result);
        return result;
      }
    };
  }

  public getKnights(): WebMcpKnight[] {
    return this.knights;
  }
}

export const webMcpManager = new WebMcpManager();
