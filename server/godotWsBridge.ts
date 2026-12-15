import express, { type Request, type Response } from 'express';
import type { Server as HttpServer } from 'http';
import crypto from 'crypto';
import { WebSocketServer, type WebSocket } from 'ws';

export type GodotBridgeEventType =
  | 'hello'
  | 'stratum:focus'
  | 'world:pulse'
  | 'hermes:reply'
  | 'notebook:sync'
  | 'godot:telemetry'
  | 'godot:command';

const ALLOWED_EVENT_TYPES = new Set<string>([
  'hello',
  'ping',
  'stratum:focus',
  'world:pulse',
  'hermes:reply',
  'notebook:sync',
  'godot:telemetry',
  'godot:command'
]);

const MAX_MESSAGE_BYTES = 16 * 1024;
const MAX_EVENTS = 40;

export interface GodotClientInfo {
  clientId: string;
  kind: 'web' | 'godot';
  label: string;
  connectedAt: string;
  lastSeenAt: string;
}

export interface GodotBridgeEvent {
  id: string;
  type: GodotBridgeEventType;
  source: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface GodotTelemetryState {
  fps: number | null;
  scene: string | null;
  nodeCount: number | null;
  position: [number, number, number] | null;
  updatedAt: string | null;
}

export interface GodotBridgeSnapshot {
  wsPath: string;
  tokenRequiredForExternal: boolean;
  activeStratum: string;
  clients: GodotClientInfo[];
  godotClientCount: number;
  webClientCount: number;
  telemetry: GodotTelemetryState;
  events: GodotBridgeEvent[];
}

interface GodotBridgeDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
}

export function createGodotWsBridge(deps: GodotBridgeDeps) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const socketRegistry = new Map<WebSocket, GodotClientInfo>();
  const events: GodotBridgeEvent[] = [];

  let activeStratum = 'ouroboros';
  let telemetry: GodotTelemetryState = {
    fps: null,
    scene: null,
    nodeCount: null,
    position: null,
    updatedAt: null
  };

  function buildSnapshot(): GodotBridgeSnapshot {
    const clients = Array.from(socketRegistry.values());
    return {
      wsPath: '/ws/godot',
      tokenRequiredForExternal: Boolean(process.env.GODOT_BRIDGE_TOKEN?.trim()),
      activeStratum,
      clients,
      godotClientCount: clients.filter((c) => c.kind === 'godot').length,
      webClientCount: clients.filter((c) => c.kind === 'web').length,
      telemetry,
      events: [...events]
    };
  }

  function broadcastPacket(packet: Record<string, unknown>) {
    const encoded = JSON.stringify(packet);
    for (const ws of socketRegistry.keys()) {
      if (ws.readyState === ws.OPEN) {
        try {
          ws.send(encoded);
        } catch {
          // Socket will clean up on close
        }
      }
    }
  }

  function emitEvent(
    type: GodotBridgeEventType,
    source: string,
    payload: Record<string, unknown> = {}
  ): GodotBridgeEvent {
    const evt: GodotBridgeEvent = {
      id: `gdt-${crypto.randomBytes(6).toString('hex')}`,
      type,
      source: source.slice(0, 64),
      payload,
      timestamp: new Date().toISOString()
    };

    if (type === 'stratum:focus' && typeof payload.stratum === 'string') {
      activeStratum = payload.stratum.slice(0, 32);
    }

    if (type === 'godot:telemetry') {
      const pos = Array.isArray(payload.position) && payload.position.length >= 3
        ? ([
            Number(payload.position[0]) || 0,
            Number(payload.position[1]) || 0,
            Number(payload.position[2]) || 0
          ] as [number, number, number])
        : telemetry.position;
      telemetry = {
        fps: Number.isFinite(Number(payload.fps)) ? Number(payload.fps) : telemetry.fps,
        scene: typeof payload.scene === 'string' ? payload.scene.slice(0, 80) : telemetry.scene,
        nodeCount: Number.isFinite(Number(payload.nodeCount))
          ? Number(payload.nodeCount)
          : telemetry.nodeCount,
        position: pos,
        updatedAt: evt.timestamp
      };
    }

    events.push(evt);
    if (events.length > MAX_EVENTS) {
      events.shift();
    }

    broadcastPacket({ type: 'event', event: evt, snapshot: buildSnapshot() });
    return evt;
  }

  function attach(httpServer: HttpServer) {
    httpServer.on('upgrade', (request, socket, head) => {
      const urlObj = new URL(request.url || '/', 'http://localhost');
      if (urlObj.pathname !== '/ws/godot') return;

      const kindParam = urlObj.searchParams.get('kind') === 'godot' ? 'godot' : 'web';
      const requiredToken = process.env.GODOT_BRIDGE_TOKEN?.trim();

      // Require bearer/query token for external Godot clients when configured
      if (requiredToken && kindParam === 'godot') {
        const authHeader = String(request.headers.authorization || '');
        const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const queryToken = urlObj.searchParams.get('token') || '';
        const provided = headerToken || queryToken;
        const expectedHash = crypto.createHash('sha256').update(requiredToken).digest();
        const providedHash = crypto.createHash('sha256').update(provided).digest();
        if (!provided || !crypto.timingSafeEqual(expectedHash, providedHash)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    });

    wss.on('connection', (ws: WebSocket, request) => {
      const urlObj = new URL(request.url || '/', 'http://localhost');
      const kind: 'web' | 'godot' = urlObj.searchParams.get('kind') === 'godot' ? 'godot' : 'web';
      const label = (urlObj.searchParams.get('label') || (kind === 'godot' ? 'Godot 4 Spatial Client' : 'World Tree Cockpit')).slice(0, 48);
      const now = new Date().toISOString();

      const clientInfo: GodotClientInfo = {
        clientId: `${kind}-${crypto.randomBytes(4).toString('hex')}`,
        kind,
        label,
        connectedAt: now,
        lastSeenAt: now
      };

      socketRegistry.set(ws, clientInfo);

      if (kind === 'godot') {
        deps.appendProvenance('GODOT_WS_BRIDGE', `Connected external client ${clientInfo.label} (${clientInfo.clientId})`, 'success', 'ATTESTED');
      }

      // Send authoritative initial state immediately
      ws.send(
        JSON.stringify({
          type: 'init',
          clientId: clientInfo.clientId,
          snapshot: buildSnapshot()
        })
      );

      broadcastPacket({ type: 'presence', snapshot: buildSnapshot() });

      ws.on('message', (raw) => {
        if (Buffer.byteLength(raw.toString()) > MAX_MESSAGE_BYTES) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        } catch {
          return;
        }

        const info = socketRegistry.get(ws);
        if (info) {
          info.lastSeenAt = new Date().toISOString();
        }

        const msgType = String(msg.type || '');
        if (!ALLOWED_EVENT_TYPES.has(msgType)) return;

        if (msgType === 'ping') {
          if (ws.readyState === ws.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
          }
          return;
        }

        const payload =
          msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
            ? (msg.payload as Record<string, unknown>)
            : {};

        if (msgType === 'hello' && typeof payload.label === 'string' && info) {
          info.label = payload.label.slice(0, 48);
          broadcastPacket({ type: 'presence', snapshot: buildSnapshot() });
          return;
        }

        emitEvent(msgType as GodotBridgeEventType, info?.label || clientInfo.clientId, payload);
      });

      const handleDisconnect = () => {
        const removed = socketRegistry.get(ws);
        socketRegistry.delete(ws);
        if (removed?.kind === 'godot') {
          deps.appendProvenance('GODOT_WS_BRIDGE', `Disconnected Godot client ${removed.label}`, 'info', 'ATTESTED');
        }
        broadcastPacket({ type: 'presence', snapshot: buildSnapshot() });
      };

      ws.on('close', handleDisconnect);
      ws.on('error', handleDisconnect);
    });
  }

  const router = express.Router();

  router.get('/api/godot/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildSnapshot());
  });

  router.post('/api/godot/emit', (req: Request, res: Response) => {
    const rawType = String(req.body?.type || '');
    if (!ALLOWED_EVENT_TYPES.has(rawType) || rawType === 'ping') {
      res.status(400).json({ ok: false, error: 'Unsupported Godot bridge event type.' });
      return;
    }
    const payload =
      req.body?.payload && typeof req.body.payload === 'object' && !Array.isArray(req.body.payload)
        ? (req.body.payload as Record<string, unknown>)
        : {};
    const source = String(req.body?.source || 'World Tree Nexus').slice(0, 48);

    const event = emitEvent(rawType as GodotBridgeEventType, source, payload);
    res.json({ ok: true, event, snapshot: buildSnapshot() });
  });

  return {
    attach,
    router,
    emitEvent,
    getSnapshot: buildSnapshot
  };
}
