import type { SdfRendererHandle } from './webgpuSdfEngine';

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

export const FALLBACK_TIMELINE: TimelineDocument = {
  hud_enabled: true,
  duration_sec: 6.0,
  beats: [
    { id: 0, start: 0.0, cam_pos: [0.0, 0.2, -3.6], accent: [0.18, 0.78, 0.68], freq: 110.0 },
    { id: 1, start: 2.0, cam_pos: [0.7, 0.45, -3.1], accent: [0.95, 0.68, 0.24], freq: 146.83 },
    { id: 2, start: 4.0, cam_pos: [-0.6, -0.15, -3.3], accent: [0.16, 0.72, 0.96], freq: 164.81 }
  ]
};

export interface McpToolCallPayload {
  name: 'get_timeline' | 'update_beat' | 'add_beat' | 'toggle_hud' | 'set_uniform' | 'reset_timeline';
  arguments: Record<string, unknown>;
}

export async function fetchTimelineFromServer(): Promise<TimelineDocument> {
  try {
    const res = await fetch('/api/mcp/timeline', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as TimelineDocument;
  } catch {
    return structuredClone(FALLBACK_TIMELINE);
  }
}

export async function callMcpToolOnServer(
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ result: unknown; timeline: TimelineDocument }> {
  const res = await fetch('/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, arguments: args })
  });
  const payload = (await res.json()) as {
    ok: boolean;
    result?: unknown;
    timeline?: TimelineDocument;
    error?: string;
  };
  if (!res.ok || !payload.ok) {
    throw new Error(payload.error || `MCP tool ${name} failed`);
  }
  const timeline = payload.timeline || (await fetchTimelineFromServer());
  return { result: payload.result, timeline };
}

interface WebMcpToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args?: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
}

export function registerStudioWebMcpTools(
  executor: (name: string, args?: Record<string, unknown>) => Promise<unknown>
): 'native' | 'window' {
  const tools: WebMcpToolSpec[] = [
    {
      name: 'get_timeline',
      description: 'Return current WebGPU 3D game & video timeline beats, camera positions, and HUD state.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => ({
        content: [{ type: 'text', text: JSON.stringify(await executor('get_timeline', {})) }]
      })
    },
    {
      name: 'update_beat',
      description: 'Update a beat camera position, RGB accent color (0-1), or synth frequency.',
      inputSchema: {
        type: 'object',
        properties: {
          beat_id: { type: 'number' },
          cam_pos: { type: 'array', items: { type: 'number' } },
          accent: { type: 'array', items: { type: 'number' } },
          freq: { type: 'number' }
        },
        required: ['beat_id']
      },
      execute: async (args) => ({
        content: [{ type: 'text', text: JSON.stringify(await executor('update_beat', args || {})) }]
      })
    },
    {
      name: 'add_beat',
      description: 'Append a new beat to the timeline.',
      inputSchema: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          cam_pos: { type: 'array', items: { type: 'number' } },
          accent: { type: 'array', items: { type: 'number' } },
          freq: { type: 'number' }
        },
        required: ['start', 'cam_pos', 'accent']
      },
      execute: async (args) => ({
        content: [{ type: 'text', text: JSON.stringify(await executor('add_beat', args || {})) }]
      })
    },
    {
      name: 'toggle_hud',
      description: 'Enable or disable the procedural WGSL 3x5 bitmask HUD overlay.',
      inputSchema: {
        type: 'object',
        properties: { enabled: { type: 'boolean' } },
        required: ['enabled']
      },
      execute: async (args) => ({
        content: [{ type: 'text', text: JSON.stringify(await executor('toggle_hud', args || {})) }]
      })
    },
    {
      name: 'set_uniform',
      description: 'Update global timeline settings such as duration_sec or hud_enabled.',
      inputSchema: {
        type: 'object',
        properties: {
          duration_sec: { type: 'number' },
          hud_enabled: { type: 'boolean' }
        }
      },
      execute: async (args) => ({
        content: [{ type: 'text', text: JSON.stringify(await executor('set_uniform', args || {})) }]
      })
    }
  ];

  const nav = navigator as unknown as {
    modelContext?: { registerTool?: (t: WebMcpToolSpec) => void };
  };

  if (typeof window !== 'undefined') {
    (window as unknown as { __webmcp?: Record<string, WebMcpToolSpec['execute']> }).__webmcp =
      Object.fromEntries(tools.map((t) => [t.name, t.execute]));
  }

  if (nav.modelContext?.registerTool) {
    tools.forEach((t) => {
      try {
        nav.modelContext?.registerTool?.(t);
      } catch {
        // Ignore duplicate tool registration on HMR/remount
      }
    });
    return 'native';
  }
  return 'window';
}

const COLOR_KEYWORDS: Record<string, [number, number, number]> = {
  cyan: [0.12, 0.88, 0.96],
  emerald: [0.16, 0.88, 0.58],
  green: [0.18, 0.86, 0.45],
  gold: [0.96, 0.76, 0.24],
  amber: [0.96, 0.64, 0.18],
  crimson: [0.95, 0.22, 0.34],
  red: [0.95, 0.24, 0.26],
  rose: [0.95, 0.35, 0.55],
  blue: [0.2, 0.56, 0.98],
  violet: [0.68, 0.38, 0.96],
  purple: [0.64, 0.34, 0.95],
  white: [0.92, 0.96, 1.0]
};

export function parseInstantDirectorPrompt(
  prompt: string,
  timeline: TimelineDocument
): McpToolCallPayload | null {
  const lower = prompt.toLowerCase();

  // Direct JSON pass-through
  const trimmed = prompt.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as McpToolCallPayload;
      if (parsed.name) return parsed;
    } catch {
      // Fall through to natural language parser
    }
  }

  if (lower.includes('reset')) {
    return { name: 'reset_timeline', arguments: {} };
  }

  if (lower.includes('hud')) {
    const enabled = lower.includes('off') || lower.includes('hide') || lower.includes('disable')
      ? false
      : lower.includes('on') || lower.includes('show') || lower.includes('enable')
        ? true
        : !timeline.hud_enabled;
    return { name: 'toggle_hud', arguments: { enabled } };
  }

  const durMatch = lower.match(/duration\s*(?:to|=)?\s*(\d+(?:\.\d+)?)/);
  if (durMatch) {
    return { name: 'set_uniform', arguments: { duration_sec: parseFloat(durMatch[1]) } };
  }

  // Extract explicit [r, g, b] array if provided
  const vecMatch = prompt.match(/\[\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\]/);
  const explicitVec: [number, number, number] | undefined = vecMatch
    ? [parseFloat(vecMatch[1]), parseFloat(vecMatch[2]), parseFloat(vecMatch[3])]
    : undefined;

  let keywordColor: [number, number, number] | undefined;
  for (const [key, rgb] of Object.entries(COLOR_KEYWORDS)) {
    if (lower.includes(key)) {
      keywordColor = rgb;
      break;
    }
  }

  const freqMatch = lower.match(/(\d{2,4}(?:\.\d+)?)\s*hz/);
  const freqVal = freqMatch ? parseFloat(freqMatch[1]) : undefined;

  if (lower.includes('add beat') || lower.includes('new beat')) {
    const startMatch = lower.match(/(?:at|@)\s*(\d+(?:\.\d+)?)/);
    const start = startMatch ? parseFloat(startMatch[1]) : Math.max(0.5, timeline.duration_sec - 1.2);
    return {
      name: 'add_beat',
      arguments: {
        start,
        cam_pos: [0.35, 0.3, -3.2],
        accent: explicitVec || keywordColor || [0.16, 0.88, 0.72],
        freq: freqVal || 196.0
      }
    };
  }

  // Default to updating a beat
  const beatMatch = lower.match(/beat\s*#?(\d+)/);
  const beatId = beatMatch ? parseInt(beatMatch[1], 10) : timeline.beats[0]?.id ?? 0;
  const targetBeat = timeline.beats.find((b) => b.id === beatId) || timeline.beats[0];
  if (!targetBeat) return null;

  const args: Record<string, unknown> = { beat_id: targetBeat.id };
  if (lower.includes('cam') || lower.includes('closer') || lower.includes('farther') || lower.includes('zoom')) {
    if (explicitVec && !lower.includes('accent') && !lower.includes('color')) {
      args.cam_pos = explicitVec;
    } else if (lower.includes('closer') || lower.includes('zoom in')) {
      args.cam_pos = [targetBeat.cam_pos[0], targetBeat.cam_pos[1], Math.min(-2.1, targetBeat.cam_pos[2] + 0.65)];
    } else if (lower.includes('farther') || lower.includes('zoom out')) {
      args.cam_pos = [targetBeat.cam_pos[0], targetBeat.cam_pos[1], Math.max(-5.2, targetBeat.cam_pos[2] - 0.65)];
    }
  }

  if (keywordColor) {
    args.accent = keywordColor;
  } else if (explicitVec && !args.cam_pos) {
    args.accent = explicitVec;
  }

  if (freqVal) {
    args.freq = freqVal;
  }

  if (Object.keys(args).length === 1) {
    // Provide a visible kinetic camera + emerald shift if prompt was vague
    args.accent = [0.14, 0.9, 0.82];
  }

  return { name: 'update_beat', arguments: args };
}

export interface MinimalWebLlmEngine {
  chat: {
    completions: {
      create: (opts: {
        messages: Array<{ role: string; content: string }>;
        temperature?: number;
      }) => Promise<{ choices: Array<{ message: { content: string } }> }>;
    };
  };
}

export async function loadLocalWebLlmEngine(
  onProgress: (text: string) => void
): Promise<MinimalWebLlmEngine> {
  const url = 'https://esm.run/@mlc-ai/web-llm';
  const webllm = (await import(/* @vite-ignore */ url)) as {
    CreateMLCEngine: (
      modelId: string,
      opts: { initProgressCallback?: (p: { text?: string }) => void }
    ) => Promise<MinimalWebLlmEngine>;
  };
  return webllm.CreateMLCEngine('Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC', {
    initProgressCallback: (p) => {
      if (p?.text) onProgress(p.text);
    }
  });
}

export async function exportZeroCopyH264(
  canvas: HTMLCanvasElement,
  renderer: SdfRendererHandle,
  timeline: TimelineDocument,
  renderAtTime: (t: number) => void,
  onProgress: (status: string) => void
): Promise<{ sizeKB: number; filename: string }> {
  const VideoEncoderCtor = (window as unknown as {
    VideoEncoder?: new (init: {
      output: (chunk: { byteLength: number; copyTo: (dst: Uint8Array) => void }) => void;
      error: (err: unknown) => void;
    }) => {
      configure: (cfg: Record<string, unknown>) => void;
      encode: (frame: unknown, opts?: { keyFrame?: boolean }) => void;
      flush: () => Promise<void>;
      close?: () => void;
    };
  }).VideoEncoder;

  const VideoFrameCtor = (window as unknown as {
    VideoFrame?: new (src: HTMLCanvasElement, init: { timestamp: number }) => { close: () => void };
  }).VideoFrame;

  if (!VideoEncoderCtor || !VideoFrameCtor) {
    throw new Error('WebCodecs VideoEncoder is not available in this browser.');
  }

  const fps = 60;
  // Ensure even dimensions for H.264 avc1.42001f compatibility
  const width = canvas.width - (canvas.width % 2);
  const height = canvas.height - (canvas.height % 2);
  const chunks: Uint8Array[] = [];

  const encoder = new VideoEncoderCtor({
    output: (chunk) => {
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      chunks.push(buf);
    },
    error: (err) => {
      console.error('[WebCodecs] Encode error:', err);
    }
  });

  encoder.configure({
    codec: 'avc1.42001f',
    width,
    height,
    bitrate: 4_000_000,
    framerate: fps
  });

  const totalFrames = Math.max(60, Math.round(fps * timeline.duration_sec));
  for (let i = 0; i < totalFrames; i++) {
    renderAtTime(i / fps);
    await renderer.waitForGpu();
    const frame = new VideoFrameCtor(canvas, {
      timestamp: Math.round((i * 1_000_000) / fps)
    });
    encoder.encode(frame, { keyFrame: i % fps === 0 });
    frame.close();
    if (i % 24 === 0 || i === totalFrames - 1) {
      onProgress(`Encoding ${i + 1}/${totalFrames} frames (H.264)...`);
    }
  }

  await encoder.flush();
  encoder.close?.();

  const blob = new Blob(chunks as BlobPart[], { type: 'video/h264' });
  const filename = 'camelot-webgpu-sdf.h264';
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { sizeKB: blob.size / 1024, filename };
}
