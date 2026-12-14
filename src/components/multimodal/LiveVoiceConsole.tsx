import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Mic,
  MicOff,
  Radio,
  Send,
  Volume2,
  X
} from 'lucide-react';

interface LiveVoiceConsoleProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerReward?: (label: string, xpDelta: number) => void;
}

interface TranscriptEntry {
  id: string;
  speaker: 'operator' | 'voice';
  text: string;
}

const VOICES = ['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir'] as const;
type VoiceName = (typeof VOICES)[number];

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const LiveVoiceConsole: React.FC<LiveVoiceConsoleProps> = ({
  isOpen,
  onClose,
  onTriggerReward
}) => {
  const [voiceName, setVoiceName] = useState<VoiceName>('Zephyr');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const isLiveRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const stopPlaybackQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const stopSession = useCallback(() => {
    isLiveRef.current = false;
    setMicLevel(0);

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore close race
      }
      wsRef.current = null;
    }

    stopPlaybackQueue();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, [stopPlaybackQueue]);

  useEffect(() => {
    if (!isOpen && isLiveRef.current) {
      stopSession();
    }
  }, [isOpen, stopSession]);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  const scheduleAudioChunk = useCallback((base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const float32 = base64Pcm16ToFloat32(base64Pcm);
    if (float32.length === 0) return;

    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now + 0.01, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };
    src.start(startAt);
  }, []);

  const appendTranscript = useCallback((speaker: 'operator' | 'voice', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.trim() }
        ];
      }
      return [...prev.slice(-18), { id: `${Date.now()}-${Math.random()}`, speaker, text: clean }];
    });
  }, []);

  const startSession = async () => {
    stopSession();
    setErrorMsg(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true
        }
      });
      mediaStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inCtx = new AudioCtx({ sampleRate: 16000 });
      const outCtx = new AudioCtx({ sampleRate: 24000 });
      inputCtxRef.current = inCtx;
      outputCtxRef.current = outCtx;
      nextStartTimeRef.current = outCtx.currentTime;

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live-voice`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            voiceName,
            systemInstruction:
              'You are the Sovereign Voice Interface of the Camelot-OS World Tree. Answer concisely, helpfully, and clearly in natural spoken language.'
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (msg.type === 'ready') {
            isLiveRef.current = true;
            setStatus('live');
            onTriggerReward?.(`Connected Gemini Live Voice (${voiceName})`, 40);

            const source = inCtx.createMediaStreamSource(stream);
            const processor = inCtx.createScriptProcessor(4096, 1, 1);
            sourceNodeRef.current = source;
            processorRef.current = processor;

            processor.onaudioprocess = (audioEvt) => {
              if (!isLiveRef.current || mutedRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                setMicLevel(0);
                return;
              }
              const input = audioEvt.inputBuffer.getChannelData(0);
              let sumSq = 0;
              for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
              const rms = Math.sqrt(sumSq / input.length);
              setMicLevel(Math.min(100, Math.round(rms * 380)));

              const b64 = float32ToBase64Pcm16(input);
              wsRef.current.send(JSON.stringify({ type: 'audio', audio: b64 }));
            };

            source.connect(processor);
            processor.connect(inCtx.destination);
          } else if (msg.type === 'audio' && typeof msg.audio === 'string') {
            scheduleAudioChunk(msg.audio);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
            appendTranscript('operator', msg.text);
          } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
            appendTranscript('voice', msg.text);
          } else if (msg.type === 'error' && typeof msg.error === 'string') {
            setErrorMsg(msg.error);
            setStatus('error');
            stopSession();
          } else if (msg.type === 'closed') {
            if (isLiveRef.current) {
              stopSession();
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket voice bridge connection failed. Ensure the server is running.');
        setStatus('error');
        stopSession();
      };

      ws.onclose = () => {
        if (isLiveRef.current) {
          stopSession();
        }
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone permission denied or audio device unavailable.';
      setErrorMsg(msg);
      setStatus('error');
      stopSession();
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    appendTranscript('operator', clean);
    setTextInput('');
  };

  if (!isOpen) return null;

  return (
    <aside
      aria-label="Gemini Live Real-Time Voice Console"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-[430px] z-50 border border-cyan-400/40 bg-[#020c11] shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col max-h-[82vh]"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-cyan-500/20 flex items-center justify-between gap-3 bg-[#04141c]">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className={`w-4 h-4 shrink-0 ${status === 'live' ? 'text-emerald-400 animate-pulse' : 'text-amber-300'}`} />
          <div className="min-w-0">
            <div className="text-xs font-mono font-semibold text-amber-100 truncate">
              Gemini Live Voice Console
            </div>
            <div className="text-[11px] font-mono text-cyan-300/80">
              gemini-4-live · 16kHz in / 24kHz out
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            stopSession();
            onClose();
          }}
          aria-label="Close Live Voice Console"
          className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Controls */}
      <div className="p-4 space-y-3 border-b border-cyan-500/15">
        <div className="flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-mono text-slate-300">
            <span>Voice</span>
            <select
              value={voiceName}
              disabled={status === 'live' || status === 'connecting'}
              onChange={(e) => setVoiceName(e.target.value as VoiceName)}
              className="px-2.5 py-1.5 bg-[#01070a] border border-cyan-500/30 text-xs font-mono text-cyan-100 disabled:opacity-50"
            >
              {VOICES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-2">
            {status === 'live' && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className={`px-3 py-1.5 min-h-[36px] border text-xs font-mono flex items-center gap-1.5 cursor-pointer ${
                  muted
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                    : 'border-cyan-500/30 bg-[#01070a] text-cyan-200'
                }`}
              >
                {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{muted ? 'Muted' : 'Mic On'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={status === 'live' || status === 'connecting' ? stopSession : () => void startSession()}
              className={`px-4 py-1.5 min-h-[36px] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer ${
                status === 'live' || status === 'connecting'
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-[#01070a]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>
                {status === 'connecting'
                  ? 'Connecting...'
                  : status === 'live'
                    ? 'End Voice'
                    : 'Start Live Voice'}
              </span>
            </button>
          </div>
        </div>

        {/* Audio level meter */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>{status === 'live' ? 'Live Duplex Stream · Barge-In Ready' : 'Standby'}</span>
            <span>Input {micLevel}%</span>
          </div>
          <div className="h-1.5 bg-[#01070a] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-amber-300 transition-all duration-75"
              style={{ width: `${micLevel}%` }}
            />
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Live Transcripts */}
      <div className="flex-1 min-h-[170px] max-h-[260px] overflow-y-auto p-4 space-y-2.5 bg-[#01070a]">
        {transcripts.length === 0 ? (
          <p className="text-xs text-slate-400 leading-relaxed">
            Press <strong className="text-emerald-300">Start Live Voice</strong> to speak directly with the World Tree
            using Gemini Live native audio. You can interrupt mid-sentence at any time.
          </p>
        ) : (
          transcripts.map((t) => (
            <div
              key={t.id}
              className={`p-2.5 text-xs leading-relaxed border ${
                t.speaker === 'operator'
                  ? 'bg-[#061820] border-cyan-500/25 text-cyan-100 ml-6'
                  : 'bg-[#071614] border-amber-400/25 text-amber-50 mr-6'
              }`}
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
                {t.speaker === 'operator' ? 'You' : voiceName}
              </div>
              <p>{t.text}</p>
            </div>
          ))
        )}
      </div>

      {/* Optional text injection while live */}
      <form
        onSubmit={handleSendText}
        className="p-3 border-t border-cyan-500/15 bg-[#04141c] flex items-center gap-2"
      >
        <input
          type="text"
          value={textInput}
          disabled={status !== 'live'}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder={status === 'live' ? 'Send a text steer to Live Voice...' : 'Start voice to enable live chat'}
          className="flex-1 px-3 py-2 min-h-[36px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 placeholder:text-slate-500 disabled:opacity-50 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={status !== 'live' || !textInput.trim()}
          aria-label="Send live voice prompt"
          className="px-3 py-2 min-h-[36px] bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-[#01070a] cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};
