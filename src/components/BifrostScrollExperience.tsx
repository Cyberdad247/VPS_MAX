import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Cpu,
  ExternalLink,
  Eye,
  GitBranch,
  Globe2,
  Headphones,
  Lock,
  Network,
  RefreshCw,
  Route,
  Send,
  ShieldAlert,
  ShieldCheck,
  Unlock
} from 'lucide-react';
import { useCamelotRuntime } from '../runtime/CamelotRuntimeContext';
import type { BifrostGateId, BifrostTargetRealm } from '../types/controlPlane';

type RealmId = 'universal-llm' | 'git-forge' | 'multivoice' | 'godseye' | 'worldmonitor';
type ProbeState = 'idle' | 'probing' | 'online' | 'offline';

interface CrossingResult {
  result?: string;
  detail?: string;
  requiresHandoff?: boolean;
  launchUrl?: string;
  error?: string;
}

const GATEWAY_URL = ((import.meta as any).env?.VITE_BIFROST_URL || '').replace(/\/$/, '');

const REALMS: Record<
  RealmId,
  {
    controlRealm: BifrostTargetRealm;
    label: string;
    eyebrow: string;
    description: string;
    transport: 'omni-router' | 'bridge' | 'handoff' | 'mcp';
    intent: string;
    url: string;
    repo: string;
  }
> = {
  'universal-llm': {
    controlRealm: 'universal-llm',
    label: 'Universal LLM Omni-Router',
    eyebrow: 'OMNI-ROUTER / 9ROUTER / BITROUTER / ATLAS',
    description:
      'Route any prompt or Council stream across Gemini, Hermes VPS, OpenAI, Claude, OpenRouter, Groq, DeepSeek, or Ollama under unified Heimdall 5-Gate inspection.',
    transport: 'omni-router',
    intent: 'Authorize governed Universal LLM inference across Bifrost Omni-Router.',
    url: '/api/llm/providers',
    repo: 'bifrost://omni-router'
  },
  'git-forge': {
    controlRealm: 'git-forge',
    label: 'Self-Hosted Git Forge (Gitea)',
    eyebrow: 'GITEA REST + MCP ZERO-TRUST BRIDGE',
    description:
      'Connect autonomous Council agents and local Ollama models to your private VPS Gitea forge with branch protection, Payload secret scanning, and R5 Shadow Subspace approvals.',
    transport: 'mcp',
    intent: 'Inspect self-hosted Gitea repositories and open feature branches via Bifrost MCP.',
    url: '/api/git/status',
    repo: 'bifrost://git-forge'
  },
  multivoice: {
    controlRealm: 'multivoice',
    label: 'Multivoice Router',
    eyebrow: 'VOICE / PERSONA REALM',
    description:
      'Route governed voice identities, persona previews, real-time 24kHz SSE speech synthesis, and STT transcription into the living Camelot voice layer.',
    transport: 'bridge',
    intent: 'Open a governed persona voice handoff through Bifrost.',
    url: 'https://obsidian-spire-hud.vercel.app',
    repo: 'Cyberdad247/Multivoice-router'
  },
  godseye: {
    controlRealm: 'gods-eye-view',
    label: "God's Eye View",
    eyebrow: 'SPATIAL INTELLIGENCE REALM',
    description:
      'Move from Camelot into a photorealistic live globe with tracked aircraft, ships, satellites, earthquakes, public cameras, and voice-driven exploration.',
    transport: 'handoff',
    intent: 'Open the spatial-intelligence realm with operator-controlled handoff.',
    url: 'https://maptheworld.ai',
    repo: 'Cyberdad247/gods-eye-view'
  },
  worldmonitor: {
    controlRealm: 'worldmonitor',
    label: 'WorldMonitor',
    eyebrow: 'GLOBAL INTELLIGENCE REALM',
    description:
      'Cross into the geopolitical, infrastructure, and global-event intelligence surface through a narrow MCP capability boundary.',
    transport: 'mcp',
    intent: 'Discover the WorldMonitor MCP capability surface through Heimdall.',
    url: 'https://worldmonitor.app',
    repo: 'koala73/worldmonitor'
  }
};

export interface BifrostScrollExperienceProps {
  embedded?: boolean;
  onTriggerReward?: (label: string, xpDelta: number) => void;
}

export const BifrostScrollExperience: React.FC<BifrostScrollExperienceProps> = ({
  embedded = false,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const bifrost = runtime.controlPlane?.bifrost ?? null;

  const [selectedRealm, setSelectedRealm] = useState<RealmId>('universal-llm');
  const [intent, setIntent] = useState(REALMS['universal-llm'].intent);
  const [payload, setPayload] = useState('');
  const [probeState, setProbeState] = useState<Record<RealmId, { state: ProbeState; detail?: string; latencyMs?: number }>>({
    'universal-llm': { state: 'idle' },
    'git-forge': { state: 'idle' },
    multivoice: { state: 'idle' },
    godseye: { state: 'idle' },
    worldmonitor: { state: 'idle' }
  });
  const [crossingBusy, setCrossingBusy] = useState(false);
  const [crossingResult, setCrossingResult] = useState<CrossingResult | null>(null);

  const gates = bifrost?.gates ?? [];
  const sealed = Boolean(bifrost?.sealed);
  const gateOpen = useMemo(
    () => !sealed && gates.length > 0 && gates.every((g) => g.verified),
    [gates, sealed]
  );

  const selectRealm = (realm: RealmId) => {
    setSelectedRealm(realm);
    setIntent(REALMS[realm].intent);
    setCrossingResult(null);
  };

  const probeRealm = async (realm: RealmId) => {
    setProbeState((prev) => ({ ...prev, [realm]: { state: 'probing' } }));
    try {
      const response = await fetch(`${GATEWAY_URL}/api/bifrost/probe/${realm}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      const data = await response.json();
      setProbeState((prev) => ({
        ...prev,
        [realm]: {
          state: data.reachable ? 'online' : 'offline',
          detail: data.detail,
          latencyMs: Number(data.latencyMs || 0)
        }
      }));
    } catch (err) {
      setProbeState((prev) => ({
        ...prev,
        [realm]: {
          state: 'offline',
          detail: err instanceof Error ? err.message : 'Probe unreachable'
        }
      }));
    }
  };

  const probeAll = async () => {
    await Promise.all((Object.keys(REALMS) as RealmId[]).map(probeRealm));
    onTriggerReward?.('Probed all Bifrost realm gateways', 25);
  };

  const executeCrossing = async () => {
    if (!intent.trim() || crossingBusy) return;
    setCrossingBusy(true);
    setCrossingResult(null);
    const realm = REALMS[selectedRealm];

    try {
      const response = await fetch(`${GATEWAY_URL}/api/bifrost/crossing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          source: 'camelot',
          destination: realm.controlRealm,
          transport: realm.transport,
          intent: intent.trim(),
          payload
        })
      });
      const data = await response.json();
      if (data.controlPlane) {
        await runtime.refresh();
      }
      setCrossingResult(data);
      if (response.ok && data.ok) {
        onTriggerReward?.(`Bifrost crossing authorized (${realm.label})`, 40);
      }
    } catch (error) {
      setCrossingResult({
        error: error instanceof Error ? error.message : 'Bifrost gateway unreachable'
      });
    } finally {
      setCrossingBusy(false);
    }
  };

  const realmIcon = (realm: RealmId) => {
    if (realm === 'universal-llm') return <Cpu className="w-5 h-5 text-cyan-300" />;
    if (realm === 'git-forge') return <GitBranch className="w-5 h-5 text-amber-300" />;
    if (realm === 'multivoice') return <Headphones className="w-5 h-5 text-emerald-300" />;
    if (realm === 'godseye') return <Eye className="w-5 h-5 text-amber-300" />;
    return <Globe2 className="w-5 h-5 text-purple-300" />;
  };

  return (
    <div
      id="bifrost-scroll-experience"
      className={`bg-[#03090e] border border-cyan-500/25 text-slate-100 ${
        embedded ? 'p-5 sm:p-6 space-y-6' : 'p-6 sm:p-10 space-y-8'
      }`}
    >
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-cyan-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-[#d4af37]">
            <Network className="w-4 h-4 text-cyan-300" />
            <span>CAMELOT-OS · FULL BIFROST BRIDGE ARCHITECTURE</span>
          </div>
          <h3 className="font-heraldic text-xl sm:text-2xl text-[#f3dfb5]">
            Sir Hermes Router ⇄ Sir Heimdall 5-Gate Enclave
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void probeAll()}
            className="px-3 py-2 min-h-[36px] border border-cyan-500/35 bg-[#01070a] hover:border-cyan-300 text-xs font-mono text-cyan-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Probe All Realms</span>
          </button>
          <button
            type="button"
            onClick={() => void runtime.setBifrostSeal(!sealed)}
            className={`px-3 py-2 min-h-[36px] border text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              sealed
                ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70'
                : 'border-rose-500/60 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70'
            }`}
          >
            {sealed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{sealed ? 'Unseal Bridge' : 'Seal Bridge'}</span>
          </button>
        </div>
      </div>

      {/* Realm Selector Grid + Probe Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(REALMS) as RealmId[]).map((id) => {
          const r = REALMS[id];
          const probe = probeState[id];
          const selected = selectedRealm === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectRealm(id)}
              className={`p-4 border text-left transition-colors cursor-pointer space-y-2 ${
                selected
                  ? 'border-[#d4af37] bg-[#091822]'
                  : 'border-cyan-500/20 bg-[#01070a] hover:border-cyan-400/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                {realmIcon(id)}
                <span className="text-[10px] font-mono uppercase text-slate-400 tabular-nums">
                  {probe.state === 'probing'
                    ? 'PROBING...'
                    : probe.state === 'online'
                      ? `ONLINE · ${probe.latencyMs ?? 0}ms`
                      : probe.state === 'offline'
                        ? 'OFFLINE'
                        : r.transport}
                </span>
              </div>
              <div className="font-semibold text-sm text-white">{r.label}</div>
              <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{r.description}</p>
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Interactive Forge: Hermes Contract & Heimdall Gates */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Hermes Intent Contract Composer */}
        <div className="lg:col-span-6 border border-cyan-500/20 bg-[#020b11] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-cyan-500/15">
            <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
              <Route className="w-4 h-4" />
              <span>01 · SIR HERMES ROUTING CONTRACT</span>
            </div>
            <button
              type="button"
              onClick={() => void probeRealm(selectedRealm)}
              className="px-2.5 py-1 border border-cyan-500/30 bg-[#01070a] hover:border-cyan-300 text-[11px] font-mono text-cyan-200 cursor-pointer"
            >
              Probe Selected
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="p-2.5 border border-cyan-500/15 bg-[#01070a]">
              <div className="text-[10px] text-slate-400">TARGET REALM</div>
              <div className="text-white font-semibold mt-0.5 truncate">{REALMS[selectedRealm].label}</div>
            </div>
            <div className="p-2.5 border border-cyan-500/15 bg-[#01070a]">
              <div className="text-[10px] text-slate-400">ADAPTER</div>
              <div className="text-cyan-300 font-semibold mt-0.5 truncate">{REALMS[selectedRealm].repo}</div>
            </div>
          </div>

          {probeState[selectedRealm].detail && (
            <div className="px-3 py-2 border border-cyan-500/20 bg-[#01070a] text-xs font-mono text-slate-300">
              {probeState[selectedRealm].detail}
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">Explicit Crossing Intent</span>
            <textarea
              rows={2}
              value={intent}
              onChange={(e) => setIntent(e.target.value)}
              className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-50 focus:outline-none focus:border-cyan-400"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono text-slate-400">
              Carried Payload Envelope (Scanned for accidental secrets)
            </span>
            <textarea
              rows={2}
              value={payload}
              onChange={(e) => setPayload(e.target.value.slice(0, 8000))}
              placeholder="Optional context payload inspected by Heimdall Gate 04..."
              className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-400"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!intent.trim() || crossingBusy}
              onClick={() => void executeCrossing()}
              className={`flex-1 min-w-[200px] px-4 py-2.5 min-h-[40px] text-xs font-mono font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                gateOpen
                  ? 'bg-[#d4af37] hover:bg-amber-400 text-[#01070a]'
                  : 'border border-rose-500/60 bg-rose-950/70 hover:bg-rose-900/70 text-rose-200'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {crossingBusy
                  ? 'Inspecting 5 Gates...'
                  : gateOpen
                    ? 'Authorize Governed Crossing'
                    : 'Test Fail-Closed Denial'}
              </span>
            </button>

            {REALMS[selectedRealm].url.startsWith('http') && (
              <a
                href={REALMS[selectedRealm].url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2.5 min-h-[40px] border border-cyan-500/30 bg-[#01070a] hover:border-cyan-300 text-xs font-mono text-cyan-200 inline-flex items-center gap-1.5"
              >
                <span>Open Realm</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          {crossingResult && (
            <div
              className={`p-3 border text-xs font-mono space-y-2 ${
                crossingResult.error
                  ? 'border-rose-500/50 bg-rose-950/35 text-rose-200'
                  : 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200'
              }`}
            >
              <div className="font-semibold flex items-center gap-2">
                {crossingResult.error ? (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span>{crossingResult.error || crossingResult.result || 'APPROVED'}</span>
              </div>
              {crossingResult.detail && <div className="text-slate-300">{crossingResult.detail}</div>}
              {crossingResult.requiresHandoff && crossingResult.launchUrl && (
                <a
                  href={crossingResult.launchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-300 hover:underline"
                >
                  <span>Proceed to {REALMS[selectedRealm].label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Right: Authoritative Heimdall 5-Gate Status */}
        <div className="lg:col-span-6 border border-amber-400/25 bg-[#020b11] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-amber-400/15">
            <div className="flex items-center gap-2 text-xs font-mono text-[#d4af37]">
              <ShieldCheck className="w-4 h-4" />
              <span>02 · SIR HEIMDALL 5-GATE ENCLAVE</span>
            </div>
            <button
              type="button"
              onClick={() => void runtime.verifyAllBifrostGates()}
              className="px-2.5 py-1 border border-emerald-500/35 bg-[#01070a] hover:border-emerald-400 text-[11px] font-mono text-emerald-200 cursor-pointer"
            >
              Verify All 5 Gates
            </button>
          </div>

          <div className="space-y-2">
            {gates.map((gate, idx) => (
              <button
                key={gate.id}
                type="button"
                onClick={() => void runtime.setBifrostGate(gate.id as BifrostGateId, !gate.verified)}
                className={`w-full p-3 border text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                  gate.verified
                    ? 'border-emerald-500/35 bg-[#04140f] hover:border-emerald-400'
                    : 'border-rose-500/50 bg-[#19080c] hover:border-rose-400'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-mono font-semibold text-white">
                    Gate 0{idx + 1} · {gate.label}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug">{gate.detail}</div>
                </div>
                <span
                  className={`text-[11px] font-mono font-semibold shrink-0 ${
                    gate.verified ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {gate.verified ? 'VERIFIED' : 'BLOCKED'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BifrostScrollExperience;
