import type { Server as HttpServer } from 'http';
import { WebSocketServer, type WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import { formatApiError, getLiveBetaAi } from './geminiClients';

const ALLOWED_VOICES = new Set(['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir']);

export function attachLiveVoiceBridge(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws/live-voice') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<ReturnType<typeof getLiveBetaAi>['live']['connect']>> | null = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanupSession = () => {
      if (isClosing) return;
      isClosing = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore teardown race
      }
      liveSession = null;
    };

    clientWs.on('message', async (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'start' && !liveSession) {
        const voiceName = ALLOWED_VOICES.has(String(msg.voiceName))
          ? String(msg.voiceName)
          : 'Zephyr';
        const systemInstruction = String(
          msg.systemInstruction ||
            'You are the Sovereign Voice Interface of the Camelot-OS World Tree. Speak concisely, calmly, and helpfully.'
        ).slice(0, 1200);

        try {
          const liveAi = getLiveBetaAi();
          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName } }
              },
              systemInstruction
            },
            callbacks: {
              onopen: () => {
                sendSafe({ type: 'ready', voiceName, model: 'gemini-4-live' });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendSafe({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendSafe({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: 'audio', audio: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendSafe({ type: 'turnComplete' });
                }
              },
              onerror: (e: { message?: string }) => {
                sendSafe({
                  type: 'error',
                  error: e?.message || 'Gemini Live voice stream encountered an error.'
                });
              },
              onclose: () => {
                sendSafe({ type: 'closed' });
              }
            }
          });
        } catch (err) {
          const { message } = formatApiError(err, false);
          sendSafe({ type: 'error', error: message });
        }
        return;
      }

      if (msg.type === 'audio' && typeof msg.audio === 'string' && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.audio,
              mimeType: 'audio/pcm;rate=16000'
            }
          });
        } catch {
          // Ignore write after close
        }
        return;
      }

      if (msg.type === 'text' && typeof msg.text === 'string' && liveSession) {
        try {
          liveSession.sendRealtimeInput({ text: msg.text.slice(0, 1000) });
        } catch {
          // Ignore write after close
        }
        return;
      }

      if (msg.type === 'stop') {
        cleanupSession();
        sendSafe({ type: 'closed' });
      }
    });

    clientWs.on('close', cleanupSession);
    clientWs.on('error', cleanupSession);
  });
}
