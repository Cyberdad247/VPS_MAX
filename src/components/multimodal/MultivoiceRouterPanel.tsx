import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Headphones,
  Mic,
  Radio,
  RefreshCw,
  Send,
  Square,
  Upload,
  Users,
  Volume2
} from 'lucide-react';
import type {
  GeminiVoiceName,
  MultivoiceRouteMode,
  MultivoiceRouteRecord,
  MultivoiceRouterSnapshot
} from '../../types/tenantHubTypes';
import { audioEngine } from '../../utils/audioEngine';

interface MultivoiceRouterPanelProps {
  onOpenLiveVoice: () => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

export const MultivoiceRouterPanel: React.FC<MultivoiceRouterPanelProps> = ({
  onOpenLiveVoice,
  onTriggerReward
}) => {
  const [snapshot, setSnapshot] = useState<MultivoiceRouterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<MultivoiceRouteMode>('auto_persona');
  const [prompt, setPrompt] = useState(
    'Brief the Council on how Google Tenant NotebookLM MCP tools coordinate with our 8GB Scarcity Bifrost firewall.'
  );
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [voiceOverride, setVoiceOverride] = useState<GeminiVoiceName>('Fenrir');
  const [hostAVoice, setHostAVoice] = useState<GeminiVoiceName>('Puck');
  const [hostBVoice, setHostBVoice] = useState<GeminiVoiceName>('Kore');

  const [busy, setBusy] = useState(false);
  const [activeRecord, setActiveRecord] = useState<MultivoiceRouteRecord | null>(null);

  // Microphone recording for STT -> Route -> TTS
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/multivoice/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MultivoiceRouterSnapshot;
      setSnapshot(data);
      if (data.history[0]) setActiveRecord(data.history[0]);
    } catch {
      setError('Could not load MultiVoice Router state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSnapshot();
  }, [fetchSnapshot]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    audioEngine.playClick();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/multivoice/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          prompt: prompt.trim(),
          agentId: selectedAgentId || undefined,
          voiceName: mode === 'single_tts' ? voiceOverride : undefined,
          hostAVoice,
          hostBVoice
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice routing failed.');
      setSnapshot(data.state);
      setActiveRecord(data.record);
      onTriggerReward(`MultiVoice routed -> ${data.record.selectedAgentName}`, 35);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MultiVoice route failed.');
    } finally {
      setBusy(false);
    }
  };

  const sendAudioForSttRoute = async (audioBlob: Blob, mimeType: string) => {
    setBusy(true);
    setError(null);
    try {
      const buffer = await audioBlob.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      const step = 0x8000;
      for (let i = 0; i < bytes.length; i += step) {
        binary += String.fromCharCode(...bytes.subarray(i, i + step));
      }
      const audioBase64 = btoa(binary);

      const res = await fetch('/api/multivoice/transcribe-and-route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType,
          agentId: selectedAgentId || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audio transcription routing failed.');
      setSnapshot(data.state);
      setActiveRecord(data.record);
      onTriggerReward(`Transcribed & routed -> ${data.record.selectedAgentName}`, 40);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'STT voice routing failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        void sendAudioForSttRoute(blob, mimeType);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied or unavailable. You can upload an audio file instead.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void sendAudioForSttRoute(file, file.type || 'audio/wav');
    e.target.value = '';
  };

  const handleDownloadWav = (rec: MultivoiceRouteRecord) => {
    if (!rec.audioBase64) return;
    const link = document.createElement('a');
    link.href = `data:${rec.audioMimeType || 'audio/wav'};base64,${rec.audioBase64}`;
    link.download = `${rec.id}-${rec.selectedAgentId}.wav`;
    link.click();
  };

  if (loading && !snapshot) {
    return (
      <div className="p-8 border border-cyan-500/25 bg-[#020a0e] text-center font-mono text-xs text-cyan-300 flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        <span>Initializing MultiVoice Router...</span>
      </div>
    );
  }

  return (
    <div className="border border-[#1a4c59] bg-[#020a0f]/90 p-5 sm:p-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-cyan-500/15 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-[0.22em]">
            <span className="text-[#f2bd62]">MULTIVOICE-ROUTER · ARTHUR ORCHESTRATOR</span>
            <span aria-hidden="true" className="text-cyan-900">·</span>
            <span className="text-emerald-300">GEMINI 3.8 TTS + 3.5 TRANSCRIBE + 4 LIVE</span>
          </div>
          <h3 className="font-heraldic text-xl sm:text-2xl text-[#f2dfb9]">
            Multi-Agent Voice &amp; Speech Routing Gateway
          </h3>
          <p className="text-xs text-slate-400 max-w-2xl">
            Route spoken or written intents through Arthur to specialist Knight voice personas, synthesize low-latency single-voice or dual-host dialogue WAVs, or open real-time Live Duplex Voice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3 py-1.5 border border-cyan-500/25 bg-[#041219] font-mono text-[11px] text-cyan-200 tabular-nums">
            Routes: {snapshot?.metrics.totalRoutes ?? 0} · Avg:{' '}
            {snapshot?.metrics.avgLatencyMs ? `${snapshot.metrics.avgLatencyMs}ms` : '—'}
          </div>
          <button
            type="button"
            onClick={onOpenLiveVoice}
            className="px-3.5 py-2 min-h-[38px] border border-cyan-400/60 bg-cyan-400/10 hover:bg-cyan-400 hover:text-[#01070a] text-cyan-200 font-mono text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Open Live Duplex (4-Live)</span>
          </button>
        </div>
      </div>

      {/* Knight Voice Persona Roster */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {snapshot?.agents.map((agent) => {
          const isPinned = selectedAgentId === agent.id;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => {
                audioEngine.playClick();
                setSelectedAgentId((curr) => (curr === agent.id ? '' : agent.id));
                setVoiceOverride(agent.voiceName);
              }}
              className={`p-3 border text-left transition-colors cursor-pointer space-y-1 ${
                isPinned
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-cyan-500/20 bg-[#041219] hover:border-cyan-400/50'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-mono text-[10px] font-semibold"
                  style={{ color: agent.accentColor }}
                >
                  {agent.voiceName.toUpperCase()}
                </span>
                <span className="font-mono text-[9px] text-slate-400">
                  {isPinned ? 'PINNED' : 'AUTO'}
                </span>
              </div>
              <div className="font-heraldic text-xs text-[#f2dfb9] truncate">{agent.name}</div>
              <div className="text-[10px] text-slate-400 truncate">{agent.role}</div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 border border-rose-500/45 bg-rose-950/35 font-mono text-xs text-rose-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split: Routing Composer (Left) + Live Audio Output & Trace (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-4">
          {/* Routing Mode Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {[
              { id: 'auto_persona' as const, label: 'Arthur Auto', icon: Users },
              { id: 'single_tts' as const, label: 'Direct TTS', icon: Volume2 },
              { id: 'dual_podcast' as const, label: 'Dual Hosts', icon: Headphones },
              { id: 'stt_route' as const, label: 'Mic / Audio STT', icon: Mic }
            ].map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    setMode(m.id);
                  }}
                  className={`px-2.5 py-2 border text-[11px] font-mono inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    active
                      ? 'border-cyan-400 bg-cyan-400/15 text-cyan-100 font-semibold'
                      : 'border-cyan-500/20 bg-[#041219] text-slate-400 hover:text-cyan-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {mode === 'stt_route' ? (
            <div className="p-5 border border-cyan-500/25 bg-[#041219] space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Record a short voice directive or upload an audio clip (`.wav`, `.mp3`, `.webm`). The server transcribes via <code className="text-cyan-300">gemini-3.5-transcribe</code>, routes intent through Arthur, and replies with synthesized Knight speech.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleRecording()}
                  className={`px-4 py-2.5 min-h-[42px] font-mono text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                    recording
                      ? 'bg-rose-500 hover:bg-rose-400 text-white'
                      : 'bg-amber-400 hover:bg-amber-300 text-[#01070a]'
                  }`}
                >
                  {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{recording ? 'Stop & Route Clip' : 'Record Voice Clip'}</span>
                </button>

                <label className="px-4 py-2.5 min-h-[42px] border border-cyan-400/45 bg-[#020a0e] hover:bg-cyan-400/10 text-cyan-200 font-mono text-xs inline-flex items-center gap-2 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Audio File</span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={busy}
                  />
                </label>
              </div>
              {busy && (
                <div className="font-mono text-xs text-cyan-300 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Transcribing audio &amp; routing through Arthur...</span>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleDispatch} className="space-y-3">
              {mode === 'single_tts' && (
                <div className="flex items-center gap-3">
                  <label className="font-mono text-[11px] text-slate-400">Voice:</label>
                  <select
                    value={voiceOverride}
                    onChange={(e) => setVoiceOverride(e.target.value as GeminiVoiceName)}
                    className="px-3 py-1.5 bg-[#041219] border border-cyan-500/30 font-mono text-xs text-cyan-100"
                  >
                    {snapshot?.voices.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {mode === 'dual_podcast' && (
                <div className="flex flex-wrap items-center gap-4">
                  <label className="font-mono text-[11px] text-slate-400 flex items-center gap-2">
                    <span>Alex:</span>
                    <select
                      value={hostAVoice}
                      onChange={(e) => setHostAVoice(e.target.value as GeminiVoiceName)}
                      className="px-2.5 py-1 bg-[#041219] border border-cyan-500/30 font-mono text-xs text-cyan-100"
                    >
                      {snapshot?.voices.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="font-mono text-[11px] text-slate-400 flex items-center gap-2">
                    <span>Sam:</span>
                    <select
                      value={hostBVoice}
                      onChange={(e) => setHostBVoice(e.target.value as GeminiVoiceName)}
                      className="px-2.5 py-1 bg-[#041219] border border-cyan-500/30 font-mono text-xs text-cyan-100"
                    >
                      {snapshot?.voices.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  mode === 'single_tts'
                    ? 'Enter exact text to read aloud...'
                    : mode === 'dual_podcast'
                      ? 'Enter a topic for Alex & Sam to debate...'
                      : 'Enter an intent for Arthur to route to the right Knight voice...'
                }
                className="w-full p-3 bg-[#041219] border border-cyan-500/30 text-xs sm:text-sm text-cyan-50 placeholder:text-slate-500"
                required
              />

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 min-h-[44px] bg-amber-400 hover:bg-amber-300 text-[#01070a] font-mono text-xs font-semibold tracking-[0.12em] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {busy ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>ROUTING &amp; SYNTHESIZING WAV...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {mode === 'auto_persona'
                        ? selectedAgentId
                          ? `DISPATCH TO ${selectedAgentId.toUpperCase()}`
                          : 'ROUTE VIA ARTHUR & SPEAK'
                        : mode === 'single_tts'
                          ? `SYNTHESIZE ${voiceOverride.toUpperCase()} WAV`
                          : 'SYNTHESIZE DUAL-HOST DIALOGUE WAV'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Right: Active Audio Playback & Routing Trace */}
        <div className="lg:col-span-6 p-4 sm:p-5 border border-cyan-500/25 bg-[#030d13] space-y-4">
          <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
            <span className="font-mono text-[10px] tracking-[0.16em] text-[#6fe0f3]">
              ACTIVE SPEECH CHANNEL &amp; ROUTE TRACE
            </span>
            {activeRecord?.audioBase64 && (
              <button
                type="button"
                onClick={() => handleDownloadWav(activeRecord)}
                className="px-2.5 py-1 border border-emerald-400/50 bg-emerald-400/10 font-mono text-[10px] text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Download WAV</span>
              </button>
            )}
          </div>

          {!activeRecord ? (
            <div className="py-10 text-center space-y-2">
              <Volume2 className="w-7 h-7 text-cyan-500/50 mx-auto" />
              <p className="font-mono text-xs text-slate-400">
                Dispatch a prompt or record an audio clip to hear Arthur route and synthesize live WAV speech.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-amber-300 font-semibold">
                  {activeRecord.selectedAgentName} ({activeRecord.voiceName})
                </span>
                <span className="text-emerald-300 tabular-nums">
                  {activeRecord.ttsModel} · {activeRecord.latencyMs}ms
                </span>
              </div>

              <p className="text-[11px] font-mono text-cyan-200/90">
                Route: {activeRecord.routingReason}
              </p>

              {activeRecord.transcribedInput && (
                <div className="p-2.5 border border-amber-400/30 bg-amber-400/5 text-xs text-amber-100">
                  <span className="font-mono text-[10px] text-amber-300 block mb-0.5">
                    TRANSCRIBED INPUT (gemini-3.5-transcribe)
                  </span>
                  &ldquo;{activeRecord.transcribedInput}&rdquo;
                </div>
              )}

              {activeRecord.audioBase64 && (
                <audio
                  key={activeRecord.id}
                  controls
                  autoPlay
                  className="w-full h-10"
                  src={`data:${activeRecord.audioMimeType || 'audio/wav'};base64,${activeRecord.audioBase64}`}
                />
              )}

              <div className="p-3 bg-[#02080c] border border-cyan-500/20 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[170px] overflow-y-auto">
                {activeRecord.responseText}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
