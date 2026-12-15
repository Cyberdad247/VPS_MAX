import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TIMELINE_PATH = path.join(ROOT_DIR, 'script', 'timeline.json');

export interface TimelineBeat {
  id: number;
  start: number;
  cam_pos: [number, number, number];
  accent: [number, number, number];
  freq: number;
}

export interface TimelineDocument {
  hud_enabled: boolean;
  duration_sec: number;
  beats: TimelineBeat[];
}

const DEFAULT_TIMELINE: TimelineDocument = {
  hud_enabled: true,
  duration_sec: 6.0,
  beats: [
    { id: 0, start: 0.0, cam_pos: [0.0, 0.2, -3.6], accent: [0.18, 0.78, 0.68], freq: 110.0 },
    { id: 1, start: 2.0, cam_pos: [0.7, 0.45, -3.1], accent: [0.95, 0.68, 0.24], freq: 146.83 },
    { id: 2, start: 4.0, cam_pos: [-0.6, -0.15, -3.3], accent: [0.16, 0.72, 0.96], freq: 164.81 }
  ]
};

export const MCP_VIDEO_TOOLS = [
  {
    name: 'get_timeline',
    description: 'Read the current pure-code WebGPU 3D game & video timeline, beats, camera positions, and HUD state.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'update_beat',
    description: 'Update a beat camera position, RGB accent color (0-1), or synth frequency.',
    inputSchema: {
      type: 'object',
      properties: {
        beat_id: { type: 'integer' },
        cam_pos: { type: 'array', items: { type: 'number' } },
        accent: { type: 'array', items: { type: 'number' } },
        freq: { type: 'number' }
      },
      required: ['beat_id']
    }
  },
  {
    name: 'add_beat',
    description: 'Append a new beat to the deterministic WebGPU timeline.',
    inputSchema: {
      type: 'object',
      properties: {
        start: { type: 'number' },
        cam_pos: { type: 'array', items: { type: 'number' } },
        accent: { type: 'array', items: { type: 'number' } },
        freq: { type: 'number' }
      },
      required: ['start', 'cam_pos', 'accent']
    }
  },
  {
    name: 'toggle_hud',
    description: 'Enable or disable the procedural WGSL 3x5 bitmask HUD overlay.',
    inputSchema: {
      type: 'object',
      properties: { enabled: { type: 'boolean' } },
      required: ['enabled']
    }
  },
  {
    name: 'set_uniform',
    description: 'Update global studio timeline settings such as duration_sec or hud_enabled.',
    inputSchema: {
      type: 'object',
      properties: {
        duration_sec: { type: 'number' },
        hud_enabled: { type: 'boolean' }
      }
    }
  }
];

function sanitizeVec3(val: unknown, fallback: [number, number, number], clamp01 = false): [number, number, number] {
  if (!Array.isArray(val) || val.length < 3) return fallback;
  return [0, 1, 2].map((idx) => {
    const n = Number(val[idx]);
    if (!Number.isFinite(n)) return fallback[idx];
    return clamp01 ? Math.max(0, Math.min(1, n)) : Math.max(-12, Math.min(12, n));
  }) as [number, number, number];
}

function loadTimeline(): TimelineDocument {
  try {
    if (fs.existsSync(TIMELINE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TIMELINE_PATH, 'utf-8')) as Partial<TimelineDocument>;
      if (Array.isArray(parsed.beats) && parsed.beats.length > 0) {
        return {
          hud_enabled: parsed.hud_enabled !== false,
          duration_sec: Math.max(2, Math.min(30, Number(parsed.duration_sec) || 6.0)),
          beats: parsed.beats.map((b, i) => ({
            id: Number.isFinite(Number(b.id)) ? Number(b.id) : i,
            start: Math.max(0, Number(b.start) || 0),
            cam_pos: sanitizeVec3(b.cam_pos, [0, 0.2, -3.6]),
            accent: sanitizeVec3(b.accent, [0.18, 0.78, 0.68], true),
            freq: Math.max(55, Math.min(1760, Number(b.freq) || 110))
          }))
        };
      }
    }
  } catch {
    // Fallback to defaults if file unreadable
  }
  return structuredClone(DEFAULT_TIMELINE);
}

function saveTimeline(tl: TimelineDocument): void {
  try {
    const dir = path.dirname(TIMELINE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(TIMELINE_PATH, JSON.stringify(tl, null, 2) + '\n', 'utf-8');
  } catch (err) {
    console.warn('[MCP_TIMELINE] Unable to persist script/timeline.json:', err);
  }
}

interface McpTimelineRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
}

export function createMcpTimelineRouter(deps: McpTimelineRouterDeps) {
  const router = express.Router();

  router.get('/api/mcp/timeline', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(loadTimeline());
  });

  router.get('/api/mcp/tools', (_req: Request, res: Response) => {
    res.json({
      protocolVersion: '2024-11-05',
      serverInfo: { name: 'camelot-webgpu-game-mcp', version: '1.0.0' },
      tools: MCP_VIDEO_TOOLS
    });
  });

  router.post('/api/mcp', (req: Request, res: Response) => {
    const name = String(req.body?.name || '');
    const args = (req.body?.arguments || {}) as Record<string, unknown>;

    try {
      const tl = loadTimeline();
      let result: unknown;

      if (name === 'get_timeline') {
        result = tl;
      } else if (name === 'update_beat') {
        const beatId = Number(args.beat_id);
        const beat = tl.beats.find((b) => b.id === beatId);
        if (!beat) {
          res.status(400).json({ ok: false, error: `Beat ${beatId} not found` });
          return;
        }
        if (args.cam_pos !== undefined) beat.cam_pos = sanitizeVec3(args.cam_pos, beat.cam_pos);
        if (args.accent !== undefined) beat.accent = sanitizeVec3(args.accent, beat.accent, true);
        if (args.freq !== undefined && Number.isFinite(Number(args.freq))) {
          beat.freq = Math.max(55, Math.min(1760, Number(args.freq)));
        }
        saveTimeline(tl);
        deps.appendProvenance('WEBMCP_STUDIO', `Updated beat #${beat.id} camera/accent via MCP`, 'command', 'ATTESTED');
        deps.broadcast();
        result = beat;
      } else if (name === 'add_beat') {
        const nextId = tl.beats.reduce((max, b) => Math.max(max, b.id), -1) + 1;
        const start = Math.max(0, Math.min(tl.duration_sec, Number(args.start) || 0));
        const beat: TimelineBeat = {
          id: nextId,
          start,
          cam_pos: sanitizeVec3(args.cam_pos, [0, 0.25, -3.4]),
          accent: sanitizeVec3(args.accent, [0.22, 0.86, 0.65], true),
          freq: Number.isFinite(Number(args.freq)) ? Math.max(55, Math.min(1760, Number(args.freq))) : 130.81
        };
        tl.beats.push(beat);
        tl.beats.sort((a, b) => a.start - b.start);
        saveTimeline(tl);
        deps.appendProvenance('WEBMCP_STUDIO', `Added beat #${beat.id} at ${beat.start.toFixed(1)}s`, 'success', 'ATTESTED');
        deps.broadcast();
        result = beat;
      } else if (name === 'toggle_hud') {
        tl.hud_enabled = Boolean(args.enabled);
        saveTimeline(tl);
        deps.appendProvenance('WEBMCP_STUDIO', `Procedural WGSL HUD ${tl.hud_enabled ? 'enabled' : 'hidden'}`, 'info', 'ATTESTED');
        deps.broadcast();
        result = { hud_enabled: tl.hud_enabled };
      } else if (name === 'set_uniform') {
        if (args.duration_sec !== undefined && Number.isFinite(Number(args.duration_sec))) {
          tl.duration_sec = Math.max(2.0, Math.min(30.0, Number(args.duration_sec)));
        }
        if (args.hud_enabled !== undefined) {
          tl.hud_enabled = Boolean(args.hud_enabled);
        }
        saveTimeline(tl);
        deps.appendProvenance('WEBMCP_STUDIO', `Updated timeline uniforms (duration=${tl.duration_sec}s)`, 'info', 'ATTESTED');
        deps.broadcast();
        result = tl;
      } else if (name === 'reset_timeline') {
        const fresh = structuredClone(DEFAULT_TIMELINE);
        saveTimeline(fresh);
        deps.appendProvenance('WEBMCP_STUDIO', 'Reset WebGPU timeline to canonical World Tree defaults', 'info', 'ATTESTED');
        deps.broadcast();
        result = fresh;
      } else {
        res.status(400).json({ ok: false, error: `Unknown MCP tool: ${name}` });
        return;
      }

      res.json({ ok: true, result, timeline: loadTimeline() });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'MCP execution failed'
      });
    }
  });

  return router;
}
