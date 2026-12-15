import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { formatApiError, getDefaultAi } from './geminiClients';
import type { GodotBridgeEventType } from './godotWsBridge';

const execFileAsync = promisify(execFile);

const MEDIA_DIR = path.join(os.tmpdir(), 'camelot-media-forge');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

export type FfmpegOperation =
  | 'transcode_mp4'
  | 'trim'
  | 'speed'
  | 'loudnorm'
  | 'platform_export'
  | 'hud_grade'
  | 'contact_sheet';

export interface MediaProbeSummary {
  formatName: string;
  durationSec: number;
  sizeBytes: number;
  bitRateKbps: number;
  videoCodec: string | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  audioCodec: string | null;
  sampleRateHz: number | null;
  channels: number | null;
}

export interface MediaArtifactRecord {
  id: string;
  filename: string;
  title: string;
  operation: string;
  mimeType: string;
  bytes: number;
  url: string;
  contactSheetUrl?: string;
  probe: MediaProbeSummary | null;
  commandPreview: string;
  createdAt: string;
}

const ARTIFACT_REGISTRY = new Map<string, MediaArtifactRecord>();
const MAX_ARTIFACTS = 12;

interface MediaForgeRouterDeps {
  appendProvenance: (
    actor: string,
    action: string,
    level?: 'sovereign' | 'success' | 'z3' | 'info' | 'warn' | 'command',
    z3Status?: 'PROVED' | 'ATTESTED' | 'PENDING'
  ) => unknown;
  broadcast: () => void;
  emitGodotEvent?: (
    type: GodotBridgeEventType,
    source: string,
    payload?: Record<string, unknown>
  ) => unknown;
}

function pruneArtifacts() {
  const entries = Array.from(ARTIFACT_REGISTRY.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  if (entries.length <= MAX_ARTIFACTS) return;
  for (const old of entries.slice(MAX_ARTIFACTS)) {
    ARTIFACT_REGISTRY.delete(old.id);
    const filePath = path.join(MEDIA_DIR, old.filename);
    if (fs.existsSync(filePath)) {
      fs.unlink(filePath, () => undefined);
    }
  }
}

function parseFps(rateStr: unknown): number | null {
  if (typeof rateStr !== 'string' || !rateStr.includes('/')) return null;
  const [nStr, dStr] = rateStr.split('/');
  const n = Number(nStr);
  const d = Number(dStr);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d <= 0) return null;
  return Number((n / d).toFixed(2));
}

async function runFfprobe(filePath: string): Promise<MediaProbeSummary> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }
  );
  const parsed = JSON.parse(stdout || '{}') as {
    format?: { format_name?: string; duration?: string; size?: string; bit_rate?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      avg_frame_rate?: string;
      sample_rate?: string;
      channels?: number;
    }>;
  };
  const streams = parsed.streams || [];
  const vStream = streams.find((s) => s.codec_type === 'video');
  const aStream = streams.find((s) => s.codec_type === 'audio');
  const durationSec = Number(Number(parsed.format?.duration || 0).toFixed(2));
  const sizeBytes = Number(parsed.format?.size || fs.statSync(filePath).size || 0);
  const bitRateKbps = Math.round(Number(parsed.format?.bit_rate || 0) / 1000);

  return {
    formatName: String(parsed.format?.format_name || 'unknown'),
    durationSec: Number.isFinite(durationSec) ? durationSec : 0,
    sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
    bitRateKbps: Number.isFinite(bitRateKbps) ? bitRateKbps : 0,
    videoCodec: vStream?.codec_name ?? null,
    width: vStream?.width ?? null,
    height: vStream?.height ?? null,
    fps: parseFps(vStream?.avg_frame_rate) ?? parseFps(vStream?.r_frame_rate),
    audioCodec: aStream?.codec_name ?? null,
    sampleRateHz: aStream?.sample_rate ? Number(aStream.sample_rate) : null,
    channels: aStream?.channels ?? null
  };
}

function decodeBase64Input(rawDataUrlOrB64: string): { buffer: Buffer; ext: string } {
  const trimmed = rawDataUrlOrB64.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (dataUrlMatch) {
    const mime = dataUrlMatch[1].toLowerCase();
    const b64 = dataUrlMatch[2];
    const ext = mime.includes('webm')
      ? 'webm'
      : mime.includes('mp4')
        ? 'mp4'
        : mime.includes('wav')
          ? 'wav'
          : mime.includes('mpeg') || mime.includes('mp3')
            ? 'mp3'
            : mime.includes('png')
              ? 'png'
              : 'bin';
    return { buffer: Buffer.from(b64, 'base64'), ext };
  }
  return { buffer: Buffer.from(trimmed, 'base64'), ext: 'bin' };
}

async function generateContactSheet(videoPath: string, durationSec: number): Promise<string | undefined> {
  const sheetId = `sheet-${crypto.randomBytes(4).toString('hex')}`;
  const sheetName = `${sheetId}.png`;
  const sheetPath = path.join(MEDIA_DIR, sheetName);
  const safeDur = Math.max(1, durationSec || 3);
  const sampleFps = Math.max(0.2, Math.min(6, 6 / safeDur)).toFixed(3);
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        videoPath,
        '-vf',
        `fps=${sampleFps},scale=320:-2,tile=3x2`,
        '-frames:v',
        '1',
        sheetPath
      ],
      { timeout: 20_000 }
    );
    if (fs.existsSync(sheetPath)) {
      return `/api/media/artifacts/${sheetName}`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function createMediaForgeRouter(deps: MediaForgeRouterDeps) {
  const router = express.Router();
  router.use(express.json({ limit: '35mb' }));

  /* ==================== 1. FFMPEG STATUS & ARTIFACT REGISTRY ==================== */
  router.get('/api/media/ffmpeg/status', async (_req: Request, res: Response) => {
    let ffmpegVersion = 'unavailable';
    let ffprobeVersion = 'unavailable';
    try {
      const [ffOut, fpOut] = await Promise.all([
        execFileAsync('ffmpeg', ['-version'], { timeout: 5000 }),
        execFileAsync('ffprobe', ['-version'], { timeout: 5000 })
      ]);
      ffmpegVersion = ffOut.stdout.split('\n')[0]?.trim() || 'available';
      ffprobeVersion = fpOut.stdout.split('\n')[0]?.trim() || 'available';
    } catch {
      // Leave unavailable
    }

    const artifacts = Array.from(ARTIFACT_REGISTRY.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );

    res.json({
      ffmpegAvailable: ffmpegVersion !== 'unavailable',
      ffmpegVersion,
      ffprobeVersion,
      artifactCount: artifacts.length,
      artifacts
    });
  });

  /* ==================== 2. SAFE ARTIFACT STREAMING ==================== */
  router.get('/api/media/artifacts/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(mp4|webm|png|jpg|mp3|wav)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid artifact filename.' });
      return;
    }
    const targetPath = path.join(MEDIA_DIR, filename);
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Media artifact not found or pruned.' });
      return;
    }
    res.sendFile(targetPath);
  });

  /* ==================== 3. FFMPEG-SKILL: PROBE ==================== */
  router.post('/api/media/ffmpeg/probe', async (req: Request, res: Response) => {
    const body = req.body || {};
    const artifactId = String(body.artifactId || '').trim();
    const mediaBase64 = String(body.mediaBase64 || '').trim();

    let tempPath: string | null = null;
    try {
      let targetPath = '';
      if (artifactId) {
        const rec = ARTIFACT_REGISTRY.get(artifactId);
        if (!rec) {
          res.status(404).json({ error: 'Artifact ID not found.' });
          return;
        }
        targetPath = path.join(MEDIA_DIR, rec.filename);
      } else if (mediaBase64) {
        const { buffer, ext } = decodeBase64Input(mediaBase64);
        tempPath = path.join(MEDIA_DIR, `probe-${Date.now()}.${ext}`);
        fs.writeFileSync(tempPath, buffer);
        targetPath = tempPath;
      } else {
        res.status(400).json({ error: 'Provide mediaBase64 or artifactId to probe.' });
        return;
      }

      const probe = await runFfprobe(targetPath);
      res.json({ ok: true, probe });
    } catch (err) {
      res.status(422).json({
        error: err instanceof Error ? err.message : 'ffprobe inspection failed.'
      });
    } finally {
      if (tempPath && fs.existsSync(tempPath)) {
        fs.unlink(tempPath, () => undefined);
      }
    }
  });

  /* ==================== 4. FFMPEG-SKILL: PLAN (--dry-run) / EXECUTE / VERIFY ==================== */
  router.post('/api/media/ffmpeg/process', async (req: Request, res: Response) => {
    const body = req.body || {};
    const operation = String(body.operation || 'transcode_mp4') as FfmpegOperation;
    const dryRun = Boolean(body.dryRun);
    const artifactId = String(body.artifactId || '').trim();
    const mediaBase64 = String(body.mediaBase64 || '').trim();
    const startSec = Math.max(0, Math.min(3600, Number(body.startSec ?? 0)));
    const durationSec = Math.max(0.5, Math.min(120, Number(body.durationSec ?? 5)));
    const speedFactor = [0.5, 1.25, 1.5, 2.0].includes(Number(body.speedFactor))
      ? Number(body.speedFactor)
      : 1.25;
    const aspectPreset = ['16:9', '9:16', '1:1'].includes(String(body.aspectPreset))
      ? String(body.aspectPreset)
      : '9:16';

    let inputPath = '';
    let shouldDeleteInput = false;

    try {
      if (artifactId && ARTIFACT_REGISTRY.has(artifactId)) {
        const rec = ARTIFACT_REGISTRY.get(artifactId)!;
        inputPath = path.join(MEDIA_DIR, rec.filename);
      } else if (mediaBase64) {
        const { buffer, ext } = decodeBase64Input(mediaBase64);
        inputPath = path.join(MEDIA_DIR, `in-${crypto.randomBytes(4).toString('hex')}.${ext}`);
        fs.writeFileSync(inputPath, buffer);
        shouldDeleteInput = true;
      } else {
        res.status(400).json({ error: 'Select an existing media artifact or upload a video/audio file.' });
        return;
      }

      if (!fs.existsSync(inputPath)) {
        res.status(404).json({ error: 'Input media file could not be located.' });
        return;
      }

      const probeBefore = await runFfprobe(inputPath);
      const outId = `ff-${crypto.randomBytes(4).toString('hex')}`;
      const isContactSheet = operation === 'contact_sheet';
      const outExt = isContactSheet ? 'png' : 'mp4';
      const outFilename = `${outId}.${outExt}`;
      const outPath = path.join(MEDIA_DIR, outFilename);

      const args: string[] = ['-y', '-i', inputPath];

      if (operation === 'trim') {
        args.push(
          '-ss',
          startSec.toFixed(2),
          '-t',
          durationSec.toFixed(2),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-c:a',
          'aac',
          outPath
        );
      } else if (operation === 'speed') {
        const ptsScale = (1 / speedFactor).toFixed(4);
        const videoFilter = `setpts=${ptsScale}*PTS`;
        args.push('-vf', videoFilter);
        if (probeBefore.audioCodec) {
          args.push('-af', `atempo=${speedFactor}`);
        } else {
          args.push('-an');
        }
        args.push(
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          outPath
        );
      } else if (operation === 'loudnorm') {
        if (probeBefore.videoCodec) {
          args.push('-c:v', 'copy');
        } else {
          args.push('-vn');
        }
        args.push('-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', outPath);
      } else if (operation === 'platform_export') {
        const cropFilter =
          aspectPreset === '9:16'
            ? 'scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280'
            : aspectPreset === '1:1'
              ? 'scale=720:720:force_original_aspect_ratio=increase,crop=720:720'
              : 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720';
        args.push(
          '-vf',
          cropFilter,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-c:a',
          'aac',
          outPath
        );
      } else if (operation === 'hud_grade') {
        args.push(
          '-vf',
          'eq=contrast=1.07:saturation=1.14:brightness=0.01,vignette=angle=PI/5',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-c:a',
          'aac',
          outPath
        );
      } else if (operation === 'contact_sheet') {
        const sampleFps = Math.max(0.2, Math.min(6, 6 / Math.max(1, probeBefore.durationSec))).toFixed(3);
        args.push('-vf', `fps=${sampleFps},scale=320:-2,tile=3x2`, '-frames:v', '1', outPath);
      } else {
        args.push(
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-c:a',
          'aac',
          outPath
        );
      }

      const displayArgs = args.map((a) =>
        a === inputPath ? '<input_media>' : a === outPath ? outFilename : a
      );
      const commandPreview = `ffmpeg ${displayArgs.join(' ')}`;

      if (dryRun) {
        res.json({
          ok: true,
          dryRun: true,
          operation,
          commandPreview,
          probeBefore
        });
        return;
      }

      await execFileAsync('ffmpeg', args, { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
      const probeAfter = await runFfprobe(outPath);
      const stat = fs.statSync(outPath);
      const contactSheetUrl =
        !isContactSheet && probeAfter.videoCodec
          ? await generateContactSheet(outPath, probeAfter.durationSec)
          : undefined;

      const record: MediaArtifactRecord = {
        id: outId,
        filename: outFilename,
        title: `${operation.replace(/_/g, ' ')} (${outExt.toUpperCase()})`,
        operation,
        mimeType: isContactSheet ? 'image/png' : 'video/mp4',
        bytes: stat.size,
        url: `/api/media/artifacts/${outFilename}`,
        contactSheetUrl,
        probe: probeAfter,
        commandPreview,
        createdAt: new Date().toISOString()
      };
      ARTIFACT_REGISTRY.set(record.id, record);
      pruneArtifacts();

      deps.appendProvenance(
        'FFMPEG_SKILL',
        `Executed ${operation} -> ${outFilename} (${Math.round(stat.size / 1024)} KB, verified via ffprobe)`,
        'success',
        'PROVED'
      );
      deps.emitGodotEvent?.('world:pulse', 'FFmpeg Skill', {
        operation,
        artifactUrl: record.url,
        bytes: stat.size
      });
      deps.broadcast();

      res.json({
        ok: true,
        dryRun: false,
        commandPreview,
        probeBefore,
        probeAfter,
        artifact: record
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'FFmpeg processing failed.'
      });
    } finally {
      if (shouldDeleteInput && inputPath && fs.existsSync(inputPath)) {
        fs.unlink(inputPath, () => undefined);
      }
    }
  });

  /* ==================== 5. HYPERFRAMES: DETERMINISTIC CANVAS -> MP4 + VERIFY ==================== */
  router.post('/api/media/ffmpeg/render-hyperframes', async (req: Request, res: Response) => {
    const body = req.body || {};
    const sceneId = String(body.sceneId || 'hyperframes-scene').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    const title = String(body.title || 'HyperFrames Composition').slice(0, 80);
    const webmBase64 = String(body.webmBase64 || '').trim();
    const fps = Math.max(15, Math.min(60, Number(body.fps || 30)));

    if (!webmBase64) {
      res.status(400).json({ error: 'Missing captured HyperFrames WebM payload.' });
      return;
    }

    const { buffer } = decodeBase64Input(webmBase64);
    const tempIn = path.join(MEDIA_DIR, `hf-in-${crypto.randomBytes(4).toString('hex')}.webm`);
    const outId = `hf-${crypto.randomBytes(4).toString('hex')}`;
    const outFilename = `${outId}.mp4`;
    const outPath = path.join(MEDIA_DIR, outFilename);

    try {
      fs.writeFileSync(tempIn, buffer);
      const args = [
        '-y',
        '-i',
        tempIn,
        '-r',
        String(fps),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '20',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-an',
        outPath
      ];
      await execFileAsync('ffmpeg', args, { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });

      const probeAfter = await runFfprobe(outPath);
      const stat = fs.statSync(outPath);
      const contactSheetUrl = await generateContactSheet(outPath, probeAfter.durationSec);
      const commandPreview = `ffmpeg -y -i ${sceneId}.webm -r ${fps} -c:v libx264 -pix_fmt yuv420p -movflags +faststart ${outFilename}`;

      const record: MediaArtifactRecord = {
        id: outId,
        filename: outFilename,
        title: `${title} (${fps}fps MP4)`,
        operation: 'hyperframes_mp4',
        mimeType: 'video/mp4',
        bytes: stat.size,
        url: `/api/media/artifacts/${outFilename}`,
        contactSheetUrl,
        probe: probeAfter,
        commandPreview,
        createdAt: new Date().toISOString()
      };
      ARTIFACT_REGISTRY.set(record.id, record);
      pruneArtifacts();

      deps.appendProvenance(
        'HYPERFRAMES',
        `Compiled deterministic MP4 ${outFilename} (${probeAfter.durationSec}s @ ${fps}fps)`,
        'sovereign',
        'PROVED'
      );
      deps.emitGodotEvent?.('world:pulse', 'HyperFrames Engine', {
        sceneId,
        artifactUrl: record.url,
        fps
      });
      deps.broadcast();

      res.json({
        ok: true,
        commandPreview,
        probeAfter,
        artifact: record
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'HyperFrames MP4 compile failed.'
      });
    } finally {
      if (fs.existsSync(tempIn)) {
        fs.unlink(tempIn, () => undefined);
      }
    }
  });

  /* ==================== 6. MAGNITUDE: VISION-FIRST EXTRACT & VERIFY ==================== */
  router.post('/api/media/magnitude/analyze', async (req: Request, res: Response) => {
    const body = req.body || {};
    const targetRealm = String(body.targetRealm || 'All World Tree Strata').slice(0, 80);
    const objective = String(
      body.objective ||
        'Audit layout integrity, touch target compliance, media readiness, and extract structured UI telemetry.'
    ).slice(0, 600);
    const auditReport = body.auditReport && typeof body.auditReport === 'object' ? body.auditReport : {};
    const screenshotBase64 = String(body.screenshotBase64 || '').trim();

    const started = Date.now();
    try {
      const ai = getDefaultAi();

      const promptText = [
        `Target Interface: ${targetRealm}`,
        `Magnitude Objective: ${objective}`,
        `Live Browser DOM Telemetry Snapshot:\n${JSON.stringify(auditReport, null, 2).slice(0, 5000)}`,
        'Perform Magnitude Extract (structured Zod-like inventory of visible strata, primary controls, and UX posture) and Verify (concrete UI assertions backed strictly by the telemetry and optional visual capture).'
      ].join('\n\n');

      const inputPayload = screenshotBase64
        ? (() => {
            const { buffer } = decodeBase64Input(screenshotBase64);
            const mimeMatch = screenshotBase64.match(/^data:([^;]+);base64,/);
            const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
            return [
              { type: 'text' as const, text: promptText },
              {
                type: 'image' as const,
                data: buffer.toString('base64'),
                mime_type: mimeType
              }
            ];
          })()
        : promptText;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction:
          'You are Magnitude, a vision-first UI browser agent performing structured Extract and Verify checks on Camelot-VPS. Return strictly valid JSON matching the requested schema without fabricated numbers.',
        input: inputPayload,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string', description: 'Concise 1-2 sentence audit summary.' },
              extractedState: {
                type: 'object',
                properties: {
                  activeSurface: { type: 'string' },
                  primaryAction: { type: 'string' },
                  interactiveControlsDetected: { type: 'integer' },
                  layoutPosture: { type: 'string' }
                },
                required: ['activeSurface', 'primaryAction', 'interactiveControlsDetected', 'layoutPosture']
              },
              assertions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    passed: { type: 'boolean' },
                    evidence: { type: 'string' }
                  },
                  required: ['name', 'passed', 'evidence']
                }
              },
              nextRecommendations: {
                type: 'array',
                items: { type: 'string' }
              }
            },
            required: ['summary', 'extractedState', 'assertions', 'nextRecommendations']
          }
        }
      });

      const rawJson = (interaction.output_text || '{}').trim();
      const parsed = JSON.parse(rawJson);
      const elapsedMs = Date.now() - started;

      deps.appendProvenance(
        'MAGNITUDE_QA',
        `Verified ${targetRealm} (${Array.isArray(parsed.assertions) ? parsed.assertions.length : 0} visual/DOM assertions in ${elapsedMs}ms)`,
        'z3',
        'PROVED'
      );
      deps.broadcast();

      res.json({
        ok: true,
        elapsedMs,
        model: 'gemini-3.5-flash-lite',
        result: parsed
      });
    } catch (err) {
      const { status, message } = formatApiError(err, false);
      res.status(status).json({ error: message });
    }
  });

  return router;
}
