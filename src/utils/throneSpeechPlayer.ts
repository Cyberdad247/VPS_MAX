export interface SpeechState {
  isSpeaking: boolean;
  activeMessageId: string | null;
  queuedCount: number;
  lastError: string | null;
}

export interface EnqueueSpeechOptions {
  text: string;
  voice: string;
  style?: string;
  mageName?: string;
  messageId: string;
}

type SpeechListener = (state: SpeechState) => void;

export function sanitizeMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitSpeechChunks(cleanText: string, maxLen = 240): string[] {
  if (!cleanText) return [];
  const sentences = cleanText.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const words = sentence.split(/\s+/);
      let slice = '';
      for (const word of words) {
        if (slice && slice.length + word.length + 1 > maxLen) {
          chunks.push(slice.trim());
          slice = word;
        } else {
          slice = slice ? `${slice} ${word}` : word;
        }
      }
      if (slice) chunks.push(slice.trim());
      continue;
    }

    if (current && current.length + sentence.length + 1 > maxLen) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

class ThroneSpeechPlayer {
  private audioCtx: AudioContext | null = null;
  private nextPlayTime = 0;
  private generationId = 0;
  private activeAbort: AbortController | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private queueChain: Promise<void> = Promise.resolve();
  private pendingItems = 0;
  private listeners = new Set<SpeechListener>();
  private state: SpeechState = {
    isSpeaking: false,
    activeMessageId: null,
    queuedCount: 0,
    lastError: null,
  };

  subscribe(listener: SpeechListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): SpeechState {
    return this.state;
  }

  private emit(partial: Partial<SpeechState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new AudioCtx();
    }
    return this.audioCtx;
  }

  unlock(): void {
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  stop(): void {
    this.generationId += 1;
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already stopped source nodes
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    this.pendingItems = 0;
    this.emit({
      isSpeaking: false,
      activeMessageId: null,
      queuedCount: 0,
    });
  }

  speakFullMessage(opts: EnqueueSpeechOptions): void {
    this.stop();
    this.unlock();
    const clean = sanitizeMarkdownForSpeech(opts.text);
    const chunks = splitSpeechChunks(clean, 240);
    if (chunks.length === 0) return;

    this.emit({ lastError: null, activeMessageId: opts.messageId });
    for (const chunk of chunks) {
      this.enqueueInternal({ ...opts, text: chunk }, true);
    }
  }

  enqueueSentence(opts: EnqueueSpeechOptions): void {
    const clean = sanitizeMarkdownForSpeech(opts.text);
    if (!clean) return;
    const chunks = splitSpeechChunks(clean, 260);
    for (const chunk of chunks) {
      this.enqueueInternal({ ...opts, text: chunk }, false);
    }
  }

  private enqueueInternal(opts: EnqueueSpeechOptions, preCleaned: boolean): void {
    const cleanText = preCleaned ? opts.text : sanitizeMarkdownForSpeech(opts.text);
    if (!cleanText) return;

    const myGeneration = this.generationId;
    this.pendingItems += 1;
    this.emit({
      isSpeaking: true,
      activeMessageId: opts.messageId,
      queuedCount: this.pendingItems,
      lastError: null,
    });

    this.queueChain = this.queueChain
      .then(async () => {
        if (this.generationId !== myGeneration) return;
        await this.streamSingleChunk({ ...opts, text: cleanText }, myGeneration);
      })
      .catch((err) => {
        if (this.generationId === myGeneration) {
          this.emit({
            lastError: err instanceof Error ? err.message : 'Speech playback failed',
          });
        }
      })
      .finally(() => {
        if (this.generationId !== myGeneration) return;
        this.pendingItems = Math.max(0, this.pendingItems - 1);
        const stillPlaying = this.activeSources.size > 0 || this.pendingItems > 0;
        this.emit({
          isSpeaking: stillPlaying,
          activeMessageId: stillPlaying ? opts.messageId : null,
          queuedCount: this.pendingItems,
        });
      });
  }

  private async streamSingleChunk(opts: EnqueueSpeechOptions, myGeneration: number): Promise<void> {
    const ctx = this.ensureAudioContext();
    if (!ctx) {
      this.emit({ lastError: 'Web Audio API unavailable in this browser' });
      return;
    }
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }

    const controller = new AbortController();
    this.activeAbort = controller;

    let leftoverByte: number | null = null;
    let sseBuffer = '';
    let currentEvent = 'message';

    const schedulePcm = (pcmBytes: Uint8Array, sampleRate: number): void => {
      if (this.generationId !== myGeneration || pcmBytes.length === 0) return;

      let workingBytes = pcmBytes;
      if (leftoverByte !== null) {
        const merged = new Uint8Array(pcmBytes.length + 1);
        merged[0] = leftoverByte;
        merged.set(pcmBytes, 1);
        workingBytes = merged;
        leftoverByte = null;
      }

      if (workingBytes.length % 2 === 1) {
        leftoverByte = workingBytes[workingBytes.length - 1];
        workingBytes = workingBytes.subarray(0, workingBytes.length - 1);
      }

      const sampleCount = Math.floor(workingBytes.length / 2);
      if (sampleCount === 0) return;

      const float32 = new Float32Array(sampleCount);
      const view = new DataView(
        workingBytes.buffer,
        workingBytes.byteOffset,
        workingBytes.byteLength
      );
      for (let i = 0; i < sampleCount; i += 1) {
        float32[i] = view.getInt16(i * 2, true) / 32768;
      }

      const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate || 24000);
      audioBuffer.copyToChannel(float32, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const startAt = Math.max(ctx.currentTime + 0.02, this.nextPlayTime);
      this.nextPlayTime = startAt + audioBuffer.duration;
      this.activeSources.add(source);

      source.onended = () => {
        this.activeSources.delete(source);
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        if (this.generationId === myGeneration && this.activeSources.size === 0 && this.pendingItems === 0) {
          this.nextPlayTime = 0;
          this.emit({
            isSpeaking: false,
            activeMessageId: null,
            queuedCount: 0,
          });
        }
      };

      source.start(startAt);
    };

    try {
      const response = await fetch('/api/throne/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: opts.text,
          voice: opts.voice,
          style: opts.style,
          mageName: opts.mageName,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        const errMsg =
          typeof errBody?.error === 'string'
            ? errBody.error
            : `Speech service returned HTTP ${response.status}`;
        this.emit({ lastError: errMsg });
        return;
      }

      if (!response.body) {
        this.emit({ lastError: 'Speech stream returned an empty response body' });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        if (this.generationId !== myGeneration) break;
        const { done, value } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split(/\r?\n/);
        sseBuffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const rawData = line.slice(5).trim();
            if (!rawData) continue;
            try {
              const payload = JSON.parse(rawData) as {
                pcmBase64?: string;
                sampleRate?: number;
                error?: string;
              };
              if (currentEvent === 'audio' && payload.pcmBase64) {
                const bytes = decodeBase64ToBytes(payload.pcmBase64);
                schedulePcm(bytes, payload.sampleRate || 24000);
              } else if (currentEvent === 'error' && payload.error) {
                this.emit({ lastError: payload.error });
              }
            } catch {
              // Ignore malformed SSE JSON payload
            }
          } else if (line === '') {
            currentEvent = 'message';
          }
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError' && this.generationId === myGeneration) {
        this.emit({
          lastError: err instanceof Error ? err.message : 'Unable to stream Council speech',
        });
      }
    } finally {
      if (this.activeAbort === controller) {
        this.activeAbort = null;
      }
    }
  }
}

export const throneSpeechPlayer = new ThroneSpeechPlayer();
