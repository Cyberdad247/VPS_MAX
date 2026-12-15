import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  ExternalLink,
  Radio,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2
} from 'lucide-react';
import type { ForgeStateSnapshot } from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';

export interface HermesVpsStatusPayload {
  reachable: boolean;
  baseUrl: string;
  dashboardUrl: string;
  tlsActive: boolean;
  authConfigured: boolean;
  latencyMs: number;
  httpStatus: number;
  models: string[];
  defaultModel: string;
  checkedAt: string;
  guidance: string;
  errorDetail: string | null;
}

interface HermesChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  latencyMs?: number;
  timestamp: string;
}

interface HermesVpsGatewayPanelProps {
  memoryMd: string;
  userMd: string;
  activeNotebookId?: string;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const PROMPT_PRESETS = [
  'Audit our Ubuntu 26.04 VPS + HermesAgent services and suggest a low-RAM memory budget.',
  'Draft a synchronization protocol linking Open-Notebook, Gemini NotebookLM, and Hermes MEMORY.md.',
  'Emit a concise operational summary for the Camelot World Tree Godot 4 spatial cockpit.'
];

export const HermesVpsGatewayPanel: React.FC<HermesVpsGatewayPanelProps> = ({
  memoryMd,
  userMd,
  activeNotebookId,
  onStateUpdated,
  onTriggerReward
}) => {
  const [status, setStatus] = useState<HermesVpsStatusPayload | null>(null);
  const [isProbing, setIsProbing] = useState(false);
  const [providerId, setProviderId] = useState<string>('hermes');
  const [universalProviders, setUniversalProviders] = useState<
    Array<{ id: string; label: string; configured: boolean; defaultModel: string; models: string[] }>
  >([]);
  const [selectedModel, setSelectedModel] = useState('hermes-agent');
  const [injectMemory, setInjectMemory] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [turns, setTurns] = useState<HermesChatTurn[]>([]);
  const [handoffState, setHandoffState] = useState<Record<string, string>>({});

  const probeGateway = useCallback(async () => {
    setIsProbing(true);
    try {
      const res = await fetch('/api/hermes/status', { cache: 'no-store' });
      const data = (await res.json()) as HermesVpsStatusPayload;
      setStatus(data);
      if (data.defaultModel) {
        setSelectedModel((prev) =>
          prev === 'hermes-agent' || data.models.includes(prev) ? data.defaultModel : prev
        );
      }
    } catch {
      setStatus({
        reachable: false,
        baseUrl: 'http://162.35.107.134/api',
        dashboardUrl: 'http://162.35.107.134/',
        tlsActive: false,
        authConfigured: false,
        latencyMs: 0,
        httpStatus: 0,
        models: [],
        defaultModel: 'hermes-agent',
        checkedAt: new Date().toISOString(),
        guidance: 'Could not reach the local Express proxy at /api/hermes/status.',
        errorDetail: 'Proxy unreachable'
      });
    } finally {
      setIsProbing(false);
    }
  }, []);

  useEffect(() => {
    void probeGateway();
    void fetch('/api/llm/providers', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && Array.isArray(d.providers)) {
          setUniversalProviders(d.providers);
        }
      })
      .catch(() => null);
  }, [probeGateway]);

  const handleSendPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isSending) return;

    audioEngine.playClick();
    setChatError(null);
    setIsSending(true);

    const userTurn: HermesChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString()
    };

    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setPrompt('');

    const memoryContext = injectMemory
      ? `--- MEMORY.md ---\n${memoryMd.slice(0, 2200)}\n\n--- USER.md ---\n${userMd.slice(0, 1400)}`
      : '';

    try {
      if (providerId === 'hermes') {
        const res = await fetch('/api/hermes/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: selectedModel.trim() || status?.defaultModel || 'hermes-agent',
            memoryContext,
            messages: nextHistory.slice(-12).map((t) => ({ role: t.role, content: t.content }))
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setChatError(
            data.error ||
              'HermesAgent VPS did not return a completion. Check server Secrets and Bifrost gates.'
          );
          return;
        }

        const assistantTurn: HermesChatTurn = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: String(data.reply || ''),
          model: String(data.model || selectedModel),
          latencyMs: Number(data.latencyMs || 0),
          timestamp: new Date().toISOString()
        };
        setTurns((prev) => [...prev, assistantTurn]);
        onTriggerReward(`Live HermesAgent VPS completion (${assistantTurn.model})`, 55);
      } else {
        const started = Date.now();
        const res = await fetch('/api/llm/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerId,
            modelId: providerId === 'auto' ? '' : selectedModel.trim(),
            mageName: 'Ouroboros Studio · Universal Bridge',
            layerFocus: 'L2 Kinetic & Omni-Router',
            memoryContext,
            message: trimmed,
            history: turns.slice(-10).map((t) => ({
              role: t.role === 'assistant' ? 'model' : 'user',
              content: t.content
            }))
          })
        });
        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({}));
          setChatError(err.error || `Universal LLM request failed (HTTP ${res.status}).`);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        let evName = 'message';
        let replyText = '';
        let usedModel = selectedModel;
        let latencyMs = 0;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (!line) {
              evName = 'message';
              continue;
            }
            if (line.startsWith('event:')) {
              evName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const pStr = line.slice(5).trim();
              if (!pStr) continue;
              try {
                const p = JSON.parse(pStr) as {
                  text?: string;
                  error?: string;
                  providerId?: string;
                  modelId?: string;
                  elapsedMs?: number;
                };
                if (evName === 'delta' && p.text) {
                  replyText += p.text;
                  if (p.providerId) usedModel = `${p.providerId}:${p.modelId || ''}`;
                } else if (evName === 'done') {
                  usedModel = `${p.providerId || providerId}:${p.modelId || ''}`;
                  latencyMs = p.elapsedMs || Date.now() - started;
                } else if (evName === 'error') {
                  setChatError(p.error || 'Universal LLM stream error');
                  return;
                }
              } catch {
                // ignore comments
              }
            }
          }
        }

        if (!replyText.trim()) {
          setChatError('Universal LLM returned no completion tokens.');
          return;
        }
        const assistantTurn: HermesChatTurn = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: replyText,
          model: usedModel,
          latencyMs: latencyMs || Date.now() - started,
          timestamp: new Date().toISOString()
        };
        setTurns((prev) => [...prev, assistantTurn]);
        onTriggerReward(`Universal LLM completion (${usedModel})`, 55);
      }
    } catch {
      setChatError('Network error while contacting Bifrost LLM proxy.');
    } finally {
      setIsSending(false);
    }
  };

  const markHandoff = (key: string, label: string) => {
    setHandoffState((prev) => ({ ...prev, [key]: label }));
    setTimeout(() => {
      setHandoffState((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 2600);
  };

  const handleSendToOpenNotebook = async (turn: HermesChatTurn) => {
    if (!activeNotebookId) {
      setChatError('No active Open-Notebook workspace is loaded.');
      return;
    }
    audioEngine.playClick();
    const key = `${turn.id}:open-notebook`;
    try {
      const res = await fetch('/api/forge/notebook/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebookId: activeNotebookId,
          title: `Hermes VPS · ${turn.model || 'hermes-agent'}`,
          type: 'markdown',
          content: turn.content
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Could not save reply into Open-Notebook.');
        return;
      }
      if (data.state) onStateUpdated(data.state);
      markHandoff(key, 'Saved to Open-Notebook');
      onTriggerReward('Bridged Hermes VPS output into Open-Notebook', 40);
    } catch {
      setChatError('Network error while saving to Open-Notebook.');
    }
  };

  const handleSendToNotebookLm = async (turn: HermesChatTurn) => {
    audioEngine.playClick();
    const key = `${turn.id}:notebooklm`;
    try {
      const res = await fetch('/api/notebooklm/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Hermes VPS · ${turn.model || 'hermes-agent'}`,
          kind: 'markdown',
          content: turn.content
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Could not ingest reply into Gemini NotebookLM.');
        return;
      }
      markHandoff(key, 'Synced to NotebookLM');
      onTriggerReward('Bridged Hermes VPS output into Gemini NotebookLM', 40);
    } catch {
      setChatError('Network error while ingesting into NotebookLM.');
    }
  };

  const handleBroadcastToGodot = async (turn: HermesChatTurn) => {
    audioEngine.playClick();
    const key = `${turn.id}:godot`;
    try {
      const res = await fetch('/api/godot/emit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'hermes:reply',
          source: 'Ouroboros Hermes VPS',
          payload: {
            model: turn.model || selectedModel,
            latencyMs: turn.latencyMs || 0,
            preview: turn.content.slice(0, 220)
          }
        })
      });
      if (res.ok) {
        markHandoff(key, 'Sent to Godot Bridge');
        onTriggerReward('Broadcast Hermes VPS reply to Godot WebSocket bridge', 30);
      }
    } catch {
      setChatError('Network error broadcasting to /api/godot/emit.');
    }
  };

  const statusTone = !status
    ? 'text-slate-300 border-cyan-500/25'
    : status.reachable && status.httpStatus !== 401 && status.httpStatus !== 403
      ? 'text-emerald-300 border-emerald-500/40'
      : status.reachable
        ? 'text-amber-300 border-amber-400/40'
        : 'text-rose-300 border-rose-500/40';

  const statusText = !status
    ? 'PROBING GATEWAY'
    : status.reachable && (status.httpStatus === 401 || status.httpStatus === 403)
      ? 'ONLINE · AUTH REQUIRED'
      : status.reachable
        ? status.tlsActive
          ? 'ONLINE · TLS VERIFIED'
          : 'ONLINE · HTTP ONLY'
        : 'OFFLINE / UNREACHABLE';

  const activeProviderMeta = universalProviders.find((p) => p.id === providerId);
  const availableModels = Array.from(
    new Set(
      [
        selectedModel,
        ...(providerId === 'hermes' ? [status?.defaultModel || 'hermes-agent', ...(status?.models || [])] : []),
        ...(activeProviderMeta?.models || [])
      ].filter(Boolean)
    )
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT: LIVE VPS STATUS, MODEL & CONTEXT CONFIG */}
      <div className="lg:col-span-4 space-y-5">
        <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
              <Server className="w-4 h-4 shrink-0" />
              <span>Ubuntu 26.04 · HermesAgent VPS</span>
            </div>
            <button
              type="button"
              disabled={isProbing}
              onClick={() => {
                audioEngine.playClick();
                void probeGateway();
              }}
              className="px-2.5 py-1.5 min-h-[34px] border border-cyan-500/30 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-cyan-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
              <span>{isProbing ? 'Probing...' : 'Test Gateway'}</span>
            </button>
          </div>

          <div className={`px-3 py-2 bg-[#01070a] border text-xs font-mono flex items-center justify-between gap-2 ${statusTone}`}>
            <span className="font-semibold">{statusText}</span>
            <span className="tabular-nums text-slate-300">{status ? `${status.latencyMs} ms` : '—'}</span>
          </div>

          <dl className="divide-y divide-cyan-500/15 text-xs font-mono">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">API Gateway</dt>
              <dd className="text-cyan-200 truncate">{status?.baseUrl || 'http://162.35.107.134/api'}</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Server Bearer Key</dt>
              <dd className={status?.authConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                {status?.authConfigured ? 'Configured (Env)' : 'Not Set in Secrets'}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Transport</dt>
              <dd className={status?.tlsActive ? 'text-emerald-300' : 'text-amber-300'}>
                {status?.tlsActive ? 'HTTPS / TLS' : 'HTTP (Pending DNS TLS)'}
              </dd>
            </div>
          </dl>

          {status && (
            <p className="text-xs text-slate-300 leading-relaxed bg-[#01070a] border border-cyan-500/15 p-3">
              {status.guidance}
            </p>
          )}

          {status && (!status.authConfigured || !status.tlsActive) && (
            <div className="p-3 bg-amber-950/25 border border-amber-400/35 text-xs text-amber-100 space-y-1.5">
              <div className="flex items-center gap-1.5 font-mono text-amber-300">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Server-Side Secret Setup</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Keep keys out of the browser. Copy your bearer token from{' '}
                <code className="font-mono text-amber-200">/root/hermesagent-credentials.txt</code> into server{' '}
                <code className="font-mono text-cyan-200">HERMES_API_BEARER_KEY</code>, and select an LLM provider via{' '}
                <code className="font-mono text-cyan-200">docker exec -it hermes hermes model</code>.
              </p>
            </div>
          )}

          <a
            href={status?.dashboardUrl || 'http://162.35.107.134/'}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full px-3.5 py-2.5 min-h-[38px] border border-cyan-500/30 bg-[#01070a] hover:border-cyan-300 text-xs font-mono text-cyan-100 flex items-center justify-between gap-2 transition-colors"
          >
            <span>Open Hermes VPS Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          </a>
        </div>

        {/* MODEL, UNIVERSAL PROVIDER & MEMORY INJECTION */}
        <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
          <div className="text-xs font-mono text-cyan-300">Universal Provider &amp; Context</div>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">Bifrost LLM Provider</span>
            <select
              value={providerId}
              onChange={(e) => {
                const next = e.target.value;
                setProviderId(next);
                const meta = universalProviders.find((p) => p.id === next);
                if (next === 'auto') setSelectedModel('omni-router');
                else if (meta?.defaultModel) setSelectedModel(meta.defaultModel);
              }}
              className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-100 focus:outline-none focus:border-cyan-400"
            >
              <option value="hermes">HermesAgent VPS (Direct /v1)</option>
              <option value="auto">Bifrost Omni-Router (Auto Failover)</option>
              {universalProviders
                .filter((p) => p.id !== 'hermes')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} {p.configured ? '●' : '(Set Secret)'}
                  </option>
                ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">Discovered Models</span>
            <select
              value={availableModels.includes(selectedModel) ? selectedModel : ''}
              onChange={(e) => {
                if (e.target.value) setSelectedModel(e.target.value);
              }}
              className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-100 focus:outline-none focus:border-cyan-400"
            >
              {availableModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">Model ID Override</span>
            <input
              type="text"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              placeholder="hermes-agent"
              className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-50 focus:outline-none focus:border-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3 bg-[#01070a] border border-cyan-500/20 cursor-pointer">
            <span className="text-xs font-mono text-cyan-100">Inject MEMORY.md &amp; USER.md</span>
            <input
              type="checkbox"
              checked={injectMemory}
              onChange={(e) => setInjectMemory(e.target.checked)}
              className="accent-emerald-400"
            />
          </label>
        </div>
      </div>

      {/* RIGHT: LIVE HERMES CHAT + NOTEBOOK / GODOT HANDOFF */}
      <div className="lg:col-span-8 border border-cyan-500/20 bg-[#041016] flex flex-col min-h-[540px]">
        <div className="px-5 py-3.5 border-b border-cyan-500/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span>Live HermesAgent Console · OpenAI-Compatible Proxy</span>
          </div>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setTurns([]);
                setChatError(null);
              }}
              className="px-2.5 py-1 text-[11px] font-mono text-slate-400 hover:text-rose-300 border border-cyan-500/20 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear Thread</span>
            </button>
          )}
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[460px]">
          {turns.length === 0 ? (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Send a live directive to your Ubuntu 26.04 HermesAgent gateway. Every assistant response can be saved
                directly into <strong className="text-emerald-200">Open-Notebook</strong>, ingested into{' '}
                <strong className="text-cyan-200">Gemini NotebookLM</strong>, or emitted to your{' '}
                <strong className="text-purple-200">Godot 4 WebSocket bridge</strong>.
              </p>
              <div className="grid grid-cols-1 gap-2">
                {PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPrompt(preset)}
                    className="text-left px-3.5 py-2.5 bg-[#01070a] border border-cyan-500/20 hover:border-cyan-400 text-xs text-slate-200 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`p-4 border space-y-3 ${
                  turn.role === 'user'
                    ? 'bg-[#01070a] border-cyan-500/25 ml-6'
                    : 'bg-[#03131b] border-emerald-500/35 mr-2'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <span className={turn.role === 'user' ? 'text-cyan-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                    {turn.role === 'user' ? 'SOVEREIGN OPERATOR' : `HERMES VPS · ${turn.model || selectedModel}`}
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    {turn.latencyMs ? `${turn.latencyMs} ms` : new Date(turn.timestamp).toLocaleTimeString()}
                  </span>
                </div>

                <pre className="text-xs sm:text-sm text-slate-100 whitespace-pre-wrap font-sans leading-relaxed">
                  {turn.content}
                </pre>

                {turn.role === 'assistant' && (
                  <div className="pt-2 border-t border-cyan-500/15 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSendToOpenNotebook(turn)}
                      className="px-3 py-1.5 min-h-[34px] border border-emerald-500/40 bg-[#01070a] hover:bg-emerald-500/15 text-emerald-200 text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {handoffState[`${turn.id}:open-notebook`] ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <BookMarked className="w-3.5 h-3.5" />
                      )}
                      <span>{handoffState[`${turn.id}:open-notebook`] || 'Send to Open-Notebook'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSendToNotebookLm(turn)}
                      className="px-3 py-1.5 min-h-[34px] border border-cyan-500/40 bg-[#01070a] hover:bg-cyan-500/15 text-cyan-200 text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {handoffState[`${turn.id}:notebooklm`] ? (
                        <Check className="w-3.5 h-3.5 text-cyan-300" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{handoffState[`${turn.id}:notebooklm`] || 'Send to NotebookLM'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleBroadcastToGodot(turn)}
                      className="px-3 py-1.5 min-h-[34px] border border-purple-400/40 bg-[#01070a] hover:bg-purple-500/15 text-purple-200 text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {handoffState[`${turn.id}:godot`] ? (
                        <Check className="w-3.5 h-3.5 text-purple-300" />
                      ) : (
                        <Radio className="w-3.5 h-3.5" />
                      )}
                      <span>{handoffState[`${turn.id}:godot`] || 'Broadcast to Godot'}</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSendPrompt} className="p-4 border-t border-cyan-500/15 bg-[#020b10] space-y-3">
          {chatError && (
            <div className="p-3 bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{chatError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Send prompt to HermesAgent VPS (e.g., summarize memory constraints or draft a notebook brief)..."
              className="flex-1 px-3.5 py-2.5 min-h-[42px] bg-[#01070a] border border-cyan-500/25 text-xs sm:text-sm text-cyan-50 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={isSending || !prompt.trim()}
              className="px-5 py-2.5 min-h-[42px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Calling VPS...' : 'Send to Hermes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
