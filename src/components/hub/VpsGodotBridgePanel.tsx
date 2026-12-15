import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Radio,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Wifi
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';
import type { HermesVpsStatusPayload } from '../forge/HermesVpsGatewayPanel';

interface GodotClientInfo {
  clientId: string;
  kind: 'web' | 'godot';
  label: string;
  connectedAt: string;
  lastSeenAt: string;
}

interface GodotBridgeEvent {
  id: string;
  type: string;
  source: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

interface GodotTelemetryState {
  fps: number | null;
  scene: string | null;
  nodeCount: number | null;
  position: [number, number, number] | null;
  updatedAt: string | null;
}

interface GodotBridgeSnapshot {
  wsPath: string;
  tokenRequiredForExternal: boolean;
  activeStratum: string;
  clients: GodotClientInfo[];
  godotClientCount: number;
  webClientCount: number;
  telemetry: GodotTelemetryState;
  events: GodotBridgeEvent[];
}

interface VpsGodotBridgePanelProps {
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const STRATA_OPTIONS = [
  { id: 'apex', label: '01 · Apex Citadel' },
  { id: 'brains', label: '02 · Cognitive Canopy' },
  { id: 'ouroboros', label: '03 · Ouroboros Trunk' },
  { id: 'rivers', label: '04 · HyperFrames Roots' },
  { id: 'nexus', label: '05 · The Nexus' }
];

export const VpsGodotBridgePanel: React.FC<VpsGodotBridgePanelProps> = ({ onTriggerReward }) => {
  // Hermes VPS state
  const [vpsStatus, setVpsStatus] = useState<HermesVpsStatusPayload | null>(null);
  const [isProbingVps, setIsProbingVps] = useState(false);

  // Godot WebSocket Bridge state
  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [snapshot, setSnapshot] = useState<GodotBridgeSnapshot | null>(null);
  const [events, setEvents] = useState<GodotBridgeEvent[]>([]);
  const [selectedStratum, setSelectedStratum] = useState('ouroboros');
  const [showGdScript, setShowGdScript] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  const mergeEvents = useCallback((incoming: GodotBridgeEvent[]) => {
    setEvents((prev) => {
      const merged = [...prev];
      for (const evt of incoming) {
        if (!evt?.id || seenEventIdsRef.current.has(evt.id)) continue;
        seenEventIdsRef.current.add(evt.id);
        merged.push(evt);
      }
      return merged.slice(-24);
    });
  }, []);

  const probeVps = useCallback(async () => {
    setIsProbingVps(true);
    try {
      const res = await fetch('/api/hermes/status', { cache: 'no-store' });
      const data = (await res.json()) as HermesVpsStatusPayload;
      setVpsStatus(data);
    } catch {
      setVpsStatus(null);
    } finally {
      setIsProbingVps(false);
    }
  }, []);

  useEffect(() => {
    void probeVps();
  }, [probeVps]);

  // Real WebSocket connection to /ws/godot with bounded backoff reconnect
  useEffect(() => {
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    // Initial HTTP snapshot fetch so state renders immediately even while WS handshakes
    void fetch('/api/godot/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap: GodotBridgeSnapshot | null) => {
        if (!active || !snap) return;
        setSnapshot(snap);
        setSelectedStratum(snap.activeStratum || 'ouroboros');
        if (Array.isArray(snap.events)) mergeEvents(snap.events);
      })
      .catch(() => {
        // WS will synchronize state once open
      });

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/godot?kind=web&label=Nexus+Cockpit`;
      setWsState(attempt === 0 ? 'connecting' : 'reconnecting');

      const socket = new WebSocket(url);
      wsRef.current = socket;

      socket.onopen = () => {
        if (!active) return;
        attempt = 0;
        setWsState('connected');
      };

      socket.onmessage = (ev) => {
        if (!active) return;
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            snapshot?: GodotBridgeSnapshot;
            event?: GodotBridgeEvent;
          };
          if (msg.snapshot) {
            setSnapshot(msg.snapshot);
            if (msg.snapshot.activeStratum) setSelectedStratum(msg.snapshot.activeStratum);
            if (Array.isArray(msg.snapshot.events)) mergeEvents(msg.snapshot.events);
          }
          if (msg.event) {
            mergeEvents([msg.event]);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (!active) return;
        setWsState('reconnecting');
        const delayMs = Math.min(8000, 1000 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(connect, delayMs);
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [mergeEvents]);

  const dispatchBridgeEvent = async (type: string, payload: Record<string, unknown>, rewardLabel: string) => {
    audioEngine.playClick();
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload }));
      onTriggerReward(rewardLabel, 25);
      return;
    }

    try {
      const res = await fetch('/api/godot/emit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, source: 'Nexus Cockpit', payload })
      });
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot as GodotBridgeSnapshot);
        if (data.event) mergeEvents([data.event as GodotBridgeEvent]);
        onTriggerReward(rewardLabel, 25);
      }
    } catch {
      // Handled by reconnect state
    }
  };

  const wsPublicUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'wss://<your-app-host>/ws/godot?kind=godot';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/godot?kind=godot&label=Godot4-WorldTree`;
  }, []);

  const gdScriptSnippet = useMemo(
    () => `# Godot 4.x WebSocketPeer bridge for Camelot World Tree (/ws/godot)
extends Node

@export var bridge_url := "${wsPublicUrl}"
@export var bridge_token := "" # Optional: matches server GODOT_BRIDGE_TOKEN

var _ws := WebSocketPeer.new()
var _telemetry_timer := 0.0

func _ready() -> void:
\tvar url := bridge_url
\tif bridge_token != "":
\t\turl += "&token=" + bridge_token.uri_encode()
\t_ws.connect_to_url(url)

func _process(delta: float) -> void:
\t_ws.poll()
\tif _ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
\t\treturn

\twhile _ws.get_available_packet_count() > 0:
\t\tvar raw := _ws.get_packet().get_string_from_utf8()
\t\tvar msg = JSON.parse_string(raw)
\t\tif typeof(msg) == TYPE_DICTIONARY and msg.get("type") == "event":
\t\t\t_on_world_tree_event(msg.get("event", {}))

\t_telemetry_timer += delta
\tif _telemetry_timer >= 2.0:
\t\t_telemetry_timer = 0.0
\t\t_send_event("godot:telemetry", {
\t\t\t"fps": Engine.get_frames_per_second(),
\t\t\t"scene": get_tree().current_scene.name if get_tree().current_scene else "WorldTree",
\t\t\t"nodeCount": get_tree().get_node_count(),
\t\t\t"position": [0.0, 1.4, -3.6]
\t\t})

func _send_event(event_type: String, payload: Dictionary) -> void:
\t_ws.send_text(JSON.stringify({ "type": event_type, "payload": payload }))

func _on_world_tree_event(evt: Dictionary) -> void:
\tprint("World Tree Event: ", evt.get("type"), " -> ", evt.get("payload"))`,
    [wsPublicUrl]
  );

  const handleCopyGdScript = () => {
    void navigator.clipboard?.writeText(gdScriptSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  const telemetry = snapshot?.telemetry;
  const recentEvents = [...events].reverse().slice(0, 8);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT: UBUNTU 26.04 + HERMESAGENT VPS OPERATIONS */}
      <div className="lg:col-span-5 border border-[#164753] bg-[#041016] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#164753] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-xs text-amber-300">
              <Server className="w-4 h-4 shrink-0" />
              <span>HERMESAGENT VPS OPERATIONS</span>
            </div>
            <p className="text-xs text-slate-400">Ubuntu 26.04 · NousResearch OpenAI-Compatible Gateway</p>
          </div>
          <button
            type="button"
            disabled={isProbingVps}
            onClick={() => {
              audioEngine.playClick();
              void probeVps();
            }}
            className="px-3 py-1.5 min-h-[36px] border border-cyan-500/30 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-cyan-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProbingVps ? 'animate-spin' : ''}`} />
            <span>{isProbingVps ? 'Testing...' : 'Test Gateway'}</span>
          </button>
        </div>

        <dl className="divide-y divide-[#102e35] text-xs font-mono">
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-slate-400">GATEWAY STATE</dt>
            <dd
              className={
                !vpsStatus
                  ? 'text-slate-300'
                  : vpsStatus.reachable && vpsStatus.httpStatus !== 401 && vpsStatus.httpStatus !== 403
                    ? 'text-emerald-300 font-semibold'
                    : vpsStatus.reachable
                      ? 'text-amber-300 font-semibold'
                      : 'text-rose-300 font-semibold'
              }
            >
              {!vpsStatus
                ? 'PROBING'
                : vpsStatus.reachable && (vpsStatus.httpStatus === 401 || vpsStatus.httpStatus === 403)
                  ? 'ONLINE · AUTH REQUIRED'
                  : vpsStatus.reachable
                    ? 'ONLINE'
                    : 'OFFLINE'}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-slate-400">API ENDPOINT</dt>
            <dd className="text-cyan-200 truncate">{vpsStatus?.baseUrl || 'http://162.35.107.134/api'}</dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-slate-400">LATENCY</dt>
            <dd className="text-cyan-100 tabular-nums">{vpsStatus ? `${vpsStatus.latencyMs} ms` : '—'}</dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-slate-400">TRANSPORT</dt>
            <dd className={vpsStatus?.tlsActive ? 'text-emerald-300' : 'text-amber-300'}>
              {vpsStatus?.tlsActive ? 'TLS / HTTPS ACTIVE' : 'HTTP (POINT DNS FOR TLS)'}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-slate-400">BEARER SECRET</dt>
            <dd className={vpsStatus?.authConfigured ? 'text-emerald-300' : 'text-amber-300'}>
              {vpsStatus?.authConfigured ? 'LOADED SERVER-SIDE' : 'SET HERMES_API_BEARER_KEY'}
            </dd>
          </div>
        </dl>

        {vpsStatus && vpsStatus.models.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-slate-400">DISCOVERED MODELS</div>
            <div className="flex flex-wrap gap-1.5">
              {vpsStatus.models.slice(0, 6).map((modelId) => (
                <span
                  key={modelId}
                  className="px-2 py-1 bg-[#01070a] border border-cyan-500/25 text-[11px] font-mono text-cyan-200"
                >
                  {modelId}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="p-3.5 bg-[#01070a] border border-cyan-500/20 space-y-2 text-xs text-slate-300">
          <div className="flex items-center gap-1.5 font-mono text-emerald-300 text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>PRODUCTION HARDENING CHECKLIST</span>
          </div>
          <ul className="space-y-1.5 leading-relaxed">
            <li>
              1. Store the bearer key from <code className="font-mono text-amber-200">/root/hermesagent-credentials.txt</code> in server Secret <code className="font-mono text-cyan-200">HERMES_API_BEARER_KEY</code>.
            </li>
            <li>
              2. Attach an LLM provider on VPS via <code className="font-mono text-cyan-200">docker exec -it hermes hermes model</code>.
            </li>
            <li>
              3. Point your domain DNS to <code className="font-mono text-cyan-200">162.35.107.134</code> for Let’s Encrypt TLS, then update <code className="font-mono text-cyan-200">HERMES_API_BASE_URL</code> to <code className="font-mono text-emerald-300">https://</code>.
            </li>
          </ul>
        </div>

        <a
          href={vpsStatus?.dashboardUrl || 'http://162.35.107.134/'}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full px-4 py-2.5 min-h-[40px] border border-amber-400/45 bg-[#01070a] hover:bg-amber-400/10 text-xs font-mono text-amber-200 flex items-center justify-between gap-2 transition-colors"
        >
          <span>OPEN HERMES VPS DASHBOARD</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
      </div>

      {/* RIGHT: LIVE GODOT 4 WEBSOCKET BRIDGE (/ws/godot) */}
      <div className="lg:col-span-7 border border-[#164753] bg-[#041016] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#164753] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-xs text-purple-300">
              <Radio className="w-4 h-4 shrink-0" />
              <span>GODOT 4 REAL-TIME WEBSOCKET BRIDGE</span>
            </div>
            <p className="text-xs text-slate-400">
              Bidirectional spatial sync for <code className="font-mono text-cyan-300">Cyberdad247/godot</code> alongside the native WebGPU 3D stage.
            </p>
          </div>
          <div
            className={`px-2.5 py-1.5 border text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              wsState === 'connected'
                ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-300'
                : 'border-amber-400/40 bg-amber-950/30 text-amber-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{wsState === 'connected' ? 'BRIDGE CONNECTED' : 'RECONNECTING'}</span>
          </div>
        </div>

        {/* Live Telemetry & Presence Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
          <div className="p-3 bg-[#01070a] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400">GODOT CLIENTS</div>
            <div className="text-lg font-semibold text-purple-200 mt-0.5">
              {snapshot?.godotClientCount ?? 0}
            </div>
          </div>
          <div className="p-3 bg-[#01070a] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400">WEB COCKPITS</div>
            <div className="text-lg font-semibold text-cyan-200 mt-0.5">
              {snapshot?.webClientCount ?? 1}
            </div>
          </div>
          <div className="p-3 bg-[#01070a] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400">GODOT FPS</div>
            <div className="text-lg font-semibold text-emerald-300 mt-0.5">
              {telemetry?.fps != null ? `${telemetry.fps}` : '—'}
            </div>
          </div>
          <div className="p-3 bg-[#01070a] border border-cyan-500/20">
            <div className="text-[10px] text-slate-400">ACTIVE STRATUM</div>
            <div className="text-sm font-semibold text-amber-200 mt-1 truncate uppercase">
              {snapshot?.activeStratum || selectedStratum}
            </div>
          </div>
        </div>

        {/* Godot Telemetry Metadata Line */}
        <div className="px-3.5 py-2.5 bg-[#01070a] border border-cyan-500/15 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 tabular-nums">
          <span>
            Scene: <strong className="text-cyan-200">{telemetry?.scene || 'Awaiting Godot 4 client'}</strong>
          </span>
          <span>
            Nodes: <strong className="text-cyan-200">{telemetry?.nodeCount ?? '—'}</strong>
          </span>
          <span>
            Pos:{' '}
            <strong className="text-cyan-200">
              {telemetry?.position
                ? `${telemetry.position[0].toFixed(1)}, ${telemetry.position[1].toFixed(1)}, ${telemetry.position[2].toFixed(1)}`
                : '—'}
            </strong>
          </span>
        </div>

        {/* Interactive Bridge Command Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Target World Tree Stratum"
            value={selectedStratum}
            onChange={(e) => setSelectedStratum(e.target.value)}
            className="px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-100 focus:outline-none focus:border-cyan-400"
          >
            {STRATA_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              void dispatchBridgeEvent(
                'stratum:focus',
                { stratum: selectedStratum },
                `Synced Godot bridge focus to ${selectedStratum}`
              )
            }
            className="px-3.5 py-2 min-h-[38px] bg-cyan-400 hover:bg-cyan-300 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Sync Stratum</span>
          </button>

          <button
            type="button"
            onClick={() =>
              void dispatchBridgeEvent(
                'world:pulse',
                { intensity: 1.0, stratum: selectedStratum, origin: 'Nexus Cockpit' },
                'Emitted World Tree pulse to Godot 4 bridge'
              )
            }
            className="px-3.5 py-2 min-h-[38px] border border-purple-400/50 bg-[#01070a] hover:bg-purple-500/15 text-purple-200 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Send World Pulse</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setShowGdScript((v) => !v);
            }}
            className="ml-auto px-3 py-2 min-h-[38px] border border-cyan-500/30 bg-[#01070a] hover:border-cyan-300 text-cyan-200 text-xs font-mono flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{showGdScript ? 'Hide GDScript' : 'Godot 4 GDScript'}</span>
          </button>
        </div>

        {/* Collapsible Godot 4 GDScript Snippet */}
        {showGdScript && (
          <div className="border border-purple-400/35 bg-[#01070a]">
            <div className="px-4 py-2.5 border-b border-purple-400/20 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-purple-200">
                world_tree_bridge.gd · Attach to Autoload in Godot 4
              </span>
              <button
                type="button"
                onClick={handleCopyGdScript}
                className="px-2.5 py-1 border border-cyan-500/30 bg-[#041016] hover:border-cyan-300 text-[11px] font-mono text-cyan-200 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedSnippet ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy GDScript</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-[11px] font-mono text-cyan-100 overflow-x-auto max-h-[260px] leading-relaxed">
              {gdScriptSnippet}
            </pre>
          </div>
        )}

        {/* Real-Time Bridge Event Stream */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>LIVE BRIDGE EVENT STREAM (/ws/godot)</span>
            <span className="tabular-nums">{events.length} Events</span>
          </div>
          <div className="border border-cyan-500/20 bg-[#01070a] divide-y divide-cyan-500/10 max-h-[200px] overflow-y-auto">
            {recentEvents.length === 0 ? (
              <div className="p-4 text-xs text-slate-400 font-mono">
                Bridge ready. Emit a stratum cue, run a Hermes VPS query, or connect your Godot 4 client to stream live events.
              </div>
            ) : (
              recentEvents.map((evt) => (
                <div key={evt.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-purple-300 font-semibold shrink-0">{evt.type}</span>
                    <span className="text-slate-400 truncate">
                      {evt.source} · {JSON.stringify(evt.payload).slice(0, 88)}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
