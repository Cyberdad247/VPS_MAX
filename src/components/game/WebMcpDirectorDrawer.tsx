import React, { useState } from 'react';
import {
  Bot,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Send,
  X
} from 'lucide-react';
import {
  loadLocalWebLlmEngine,
  parseInstantDirectorPrompt,
  type MinimalWebLlmEngine,
  type TimelineBeat,
  type TimelineDocument
} from './webmcpDirectorClient';

interface WebMcpDirectorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  timeline: TimelineDocument;
  webmcpMode: 'native' | 'window';
  gpuBackend: 'webgpu' | 'webgl2' | 'canvas2d';
  exportBusy: boolean;
  onExecuteMcp: (name: string, args?: Record<string, unknown>) => Promise<unknown>;
  onExportH264: () => void;
}

function rgbArrayToHex(rgb: [number, number, number]): string {
  return (
    '#' +
    rgb
      .map((c) =>
        Math.max(0, Math.min(255, Math.round(c * 255)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}

function hexToRgbArray(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.18, 0.78, 0.68];
  return [
    parseFloat((parseInt(clean.slice(0, 2), 16) / 255).toFixed(3)),
    parseFloat((parseInt(clean.slice(2, 4), 16) / 255).toFixed(3)),
    parseFloat((parseInt(clean.slice(4, 6), 16) / 255).toFixed(3))
  ];
}

export const WebMcpDirectorDrawer: React.FC<WebMcpDirectorDrawerProps> = ({
  isOpen,
  onClose,
  timeline,
  webmcpMode,
  gpuBackend,
  exportBusy,
  onExecuteMcp,
  onExportH264
}) => {
  const [prompt, setPrompt] = useState('');
  const [logs, setLogs] = useState<string[]>([
    'MCP bridge synced with script/timeline.json.',
    'Try: "Make beat 1 bright cyan", "Add beat at 5.0s gold", or "Hide HUD".'
  ]);
  const [llmEngine, setLlmEngine] = useState<MinimalWebLlmEngine | null>(null);
  const [llmLoading, setLlmLoading] = useState(false);
  const [llmStatus, setLlmStatus] = useState<string>('Instant parser active (0 MB)');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const appendLog = (line: string) => {
    setLogs((prev) => [...prev.slice(-14), line]);
  };

  const handleLoadWebLlm = async () => {
    if (llmLoading || llmEngine) return;
    setLlmLoading(true);
    appendLog('[WebLLM] Initializing Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC on GPU...');
    try {
      const engine = await loadLocalWebLlmEngine((msg) => setLlmStatus(msg));
      setLlmEngine(engine);
      setLlmStatus('Qwen2.5-Coder-1.5B Ready');
      appendLog('[WebLLM] Local 4-bit GPU director ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebLLM load failed';
      setLlmStatus('WebLLM unavailable (using instant MCP parser)');
      appendLog(`[WebLLM] ${msg}`);
    } finally {
      setLlmLoading(false);
    }
  };

  const handleRunDirectorPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || busy) return;
    setBusy(true);
    setPrompt('');
    appendLog(`You: ${text}`);

    try {
      let toolName = '';
      let toolArgs: Record<string, unknown> = {};

      if (llmEngine) {
        const sys = `You control a WebGPU SDF timeline via JSON tool calls. Current timeline: ${JSON.stringify(
          timeline
        )}. Reply ONLY with a JSON object: {"name":"update_beat"|"add_beat"|"toggle_hud"|"set_uniform","arguments":{...}}`;
        const reply = await llmEngine.chat.completions.create({
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: text }
          ],
          temperature: 0.1
        });
        const raw = reply.choices[0]?.message?.content?.trim() || '';
        appendLog(`WebLLM: ${raw}`);
        const parsed = JSON.parse(raw.replace(/```json|```/g, '').trim()) as {
          name: string;
          arguments?: Record<string, unknown>;
        };
        toolName = parsed.name;
        toolArgs = parsed.arguments || {};
      } else {
        const parsed = parseInstantDirectorPrompt(text, timeline);
        if (!parsed) {
          appendLog('[MCP] Could not parse command. Try "Make beat 1 cyan" or load WebLLM.');
          setBusy(false);
          return;
        }
        toolName = parsed.name;
        toolArgs = parsed.arguments;
      }

      const out = await onExecuteMcp(toolName, toolArgs);
      appendLog(`[MCP ${toolName}] ${JSON.stringify(out)}`);
    } catch (err) {
      appendLog(`[Error] ${err instanceof Error ? err.message : 'Failed to execute edit'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateBeatField = async (beat: TimelineBeat, patch: Partial<TimelineBeat>) => {
    try {
      await onExecuteMcp('update_beat', {
        beat_id: beat.id,
        cam_pos: patch.cam_pos ?? beat.cam_pos,
        accent: patch.accent ?? beat.accent,
        freq: patch.freq ?? beat.freq
      });
    } catch (err) {
      appendLog(`[Error] ${err instanceof Error ? err.message : 'Update failed'}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="WebMCP and WebLLM Director Studio"
      className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-[#040d12] border-l border-cyan-500/30 shadow-[-24px_0_60px_rgba(0,0,0,0.8)] flex flex-col font-mono text-xs text-slate-200"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-cyan-500/20 flex items-center justify-between gap-2 bg-[#02080c]">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-amber-200 truncate">
            WebMCP &amp; WebLLM Director
          </div>
          <div className="text-[11px] text-slate-400 truncate">
            {gpuBackend.toUpperCase()} · {webmcpMode === 'native' ? 'navigator.modelContext' : 'window.__webmcp'} · /api/mcp
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Director Studio"
          className="p-2 min-h-[36px] min-w-[36px] border border-cyan-500/25 hover:border-amber-400 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Quick Studio Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void onExecuteMcp('toggle_hud', { enabled: !timeline.hud_enabled })}
            className="px-3 py-2 min-h-[38px] border border-cyan-500/35 bg-[#061820] hover:bg-cyan-500/15 text-cyan-100 flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {timeline.hud_enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{timeline.hud_enabled ? 'Hide WGSL HUD' : 'Show WGSL HUD'}</span>
          </button>

          <button
            type="button"
            disabled={exportBusy}
            onClick={onExportH264}
            className="px-3 py-2 min-h-[38px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#02080c] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportBusy ? 'Encoding...' : 'Export H.264'}</span>
          </button>
        </div>

        {/* Local WebLLM Section */}
        <section className="space-y-2.5 pt-1 border-t border-cyan-500/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-emerald-200 font-semibold flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-cyan-400" />
              <span>Agent Command Console</span>
            </span>
            <span className="text-[10px] text-slate-400 truncate max-w-[190px]">{llmStatus}</span>
          </div>

          <button
            type="button"
            disabled={llmLoading || Boolean(llmEngine)}
            onClick={() => void handleLoadWebLlm()}
            className="w-full px-3 py-2 min-h-[38px] border border-amber-400/45 bg-[#0a161c] hover:bg-amber-400/15 disabled:opacity-60 text-amber-200 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>
              {llmEngine
                ? 'Local WebLLM Loaded (Qwen2.5-Coder-1.5B)'
                : llmLoading
                  ? 'Loading 4-Bit WebLLM to GPU...'
                  : 'Load Local WebLLM (Qwen2.5-Coder-1.5B)'}
            </span>
          </button>

          <div className="h-36 overflow-y-auto p-2.5 bg-[#02070a] border border-cyan-500/20 text-[11px] leading-relaxed text-slate-300 space-y-1">
            {logs.map((line, i) => (
              <div key={i} className="break-words">
                {line}
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleRunDirectorPrompt(e)} className="flex gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='e.g. Make beat 1 bright cyan'
              className="flex-1 min-w-0 px-3 py-2 min-h-[38px] bg-[#02070a] border border-cyan-500/30 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={busy || !prompt.trim()}
              className="px-3.5 py-2 min-h-[38px] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-45 text-[#02080c] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Run</span>
            </button>
          </form>
        </section>

        {/* Live Beat Editor */}
        <section className="space-y-3 pt-2 border-t border-cyan-500/15">
          <div className="flex items-center justify-between gap-2">
            <span className="text-emerald-200 font-semibold">
              Timeline Beats ({timeline.beats.length} · {timeline.duration_sec.toFixed(1)}s)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void onExecuteMcp('add_beat', {
                    start: Number(Math.min(timeline.duration_sec - 0.5, timeline.beats.length * 1.5).toFixed(1)),
                    cam_pos: [0.4, 0.35, -3.2],
                    accent: [0.22, 0.9, 0.72],
                    freq: 196.0
                  })
                }
                className="px-2.5 py-1.5 min-h-[32px] border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
              <button
                type="button"
                onClick={() => void onExecuteMcp('reset_timeline', {})}
                className="px-2.5 py-1.5 min-h-[32px] border border-slate-700 hover:border-amber-400 text-slate-300 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {timeline.beats.map((beat) => (
              <div
                key={beat.id}
                className="p-3 bg-[#02080c] border border-cyan-500/20 space-y-2 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-amber-200 font-semibold">
                    Beat {beat.id} · {beat.start.toFixed(1)}s
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">{Math.round(beat.freq)} Hz</span>
                    <input
                      type="color"
                      aria-label={`Beat ${beat.id} accent color`}
                      value={rgbArrayToHex(beat.accent)}
                      onChange={(e) =>
                        void handleUpdateBeatField(beat, { accent: hexToRgbArray(e.target.value) })
                      }
                      className="w-6 h-6 bg-transparent border border-cyan-500/30 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                    <label key={axis} className="space-y-0.5 block">
                      <span className="text-slate-400">Cam {axis}</span>
                      <input
                        type="number"
                        step={0.15}
                        value={beat.cam_pos[idx]}
                        onChange={(e) => {
                          const next: [number, number, number] = [
                            beat.cam_pos[0],
                            beat.cam_pos[1],
                            beat.cam_pos[2]
                          ];
                          next[idx] = parseFloat(e.target.value) || 0;
                          void handleUpdateBeatField(beat, { cam_pos: next });
                        }}
                        className="w-full px-2 py-1 bg-[#051218] border border-cyan-500/25 text-cyan-100"
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
