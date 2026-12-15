import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Film,
  Play,
  RefreshCw,
  Scissors,
  Terminal,
  Upload,
  Volume2
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';

export interface FfmpegProbeSummary {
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

export interface FfmpegArtifactRecord {
  id: string;
  filename: string;
  title: string;
  operation: string;
  mimeType: string;
  bytes: number;
  url: string;
  contactSheetUrl?: string;
  probe: FfmpegProbeSummary | null;
  commandPreview: string;
  createdAt: string;
}

type FfmpegOp =
  | 'transcode_mp4'
  | 'trim'
  | 'speed'
  | 'loudnorm'
  | 'platform_export'
  | 'hud_grade'
  | 'contact_sheet';

const FFMPEG_OPERATIONS: Array<{ id: FfmpegOp; label: string; summary: string }> = [
  { id: 'transcode_mp4', label: 'H.264 MP4', summary: 'Web-optimized yuv420p MP4 with faststart' },
  { id: 'trim', label: 'Trim Clip', summary: 'Cut exact start offset & duration window' },
  { id: 'speed', label: 'Speed Ramp', summary: 'Adjust setpts & atempo cleanly' },
  { id: 'loudnorm', label: 'Loudness -14 LUFS', summary: 'EBU R128 broadcast audio normalization' },
  { id: 'platform_export', label: 'Aspect Crop', summary: '16:9, 9:16 Reels, or 1:1 square center-crop' },
  { id: 'hud_grade', label: 'HUD Color Grade', summary: 'Subtle contrast boost & vignette framing' },
  { id: 'contact_sheet', label: '3x2 Contact Sheet', summary: 'Extract 6-frame PNG verification strip' }
];

interface FfmpegSkillWorkbenchProps {
  initialArtifactId?: string | null;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

export const FfmpegSkillWorkbench: React.FC<FfmpegSkillWorkbenchProps> = ({
  initialArtifactId = null,
  onTriggerReward
}) => {
  const [ffmpegVersion, setFfmpegVersion] = useState<string>('Checking...');
  const [ffmpegAvailable, setFfmpegAvailable] = useState<boolean>(true);
  const [artifacts, setArtifacts] = useState<FfmpegArtifactRecord[]>([]);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string>(initialArtifactId || '');
  const [uploadedBase64, setUploadedBase64] = useState<string>('');
  const [uploadedName, setUploadedName] = useState<string>('');

  const [operation, setOperation] = useState<FfmpegOp>('hud_grade');
  const [startSec, setStartSec] = useState<number>(0);
  const [durationSec, setDurationSec] = useState<number>(4);
  const [speedFactor, setSpeedFactor] = useState<number>(1.25);
  const [aspectPreset, setAspectPreset] = useState<'16:9' | '9:16' | '1:1'>('9:16');

  const [probeResult, setProbeResult] = useState<FfmpegProbeSummary | null>(null);
  const [dryRunCommand, setDryRunCommand] = useState<string>('');
  const [latestOutput, setLatestOutput] = useState<FfmpegArtifactRecord | null>(null);
  const [busyMode, setBusyMode] = useState<'probe' | 'plan' | 'exec' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/media/ffmpeg/status', { cache: 'no-store' });
      const data = await res.json();
      setFfmpegAvailable(Boolean(data.ffmpegAvailable));
      setFfmpegVersion(String(data.ffmpegVersion || 'unavailable'));
      const list = Array.isArray(data.artifacts) ? (data.artifacts as FfmpegArtifactRecord[]) : [];
      setArtifacts(list);
      if (!selectedArtifactId && !uploadedBase64 && list.length > 0) {
        setSelectedArtifactId(list[0].id);
        if (list[0].probe) setProbeResult(list[0].probe);
      }
    } catch {
      setErrorMsg('Could not reach /api/media/ffmpeg/status.');
    }
  }, [selectedArtifactId, uploadedBase64]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (initialArtifactId) {
      setSelectedArtifactId(initialArtifactId);
      setUploadedBase64('');
      setUploadedName('');
      void loadStatus();
    }
  }, [initialArtifactId, loadStatus]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('Please select a media file under 25 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedBase64(reader.result);
        setUploadedName(file.name);
        setSelectedArtifactId('');
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const hasSource = Boolean(selectedArtifactId || uploadedBase64);

  const handleProbe = async () => {
    if (!hasSource || busyMode) return;
    audioEngine.playClick();
    setBusyMode('probe');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/media/ffmpeg/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artifactId: selectedArtifactId || undefined,
          mediaBase64: uploadedBase64 || undefined
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Probe failed');
      setProbeResult(data.probe);
      onTriggerReward('FFprobe stream measurement verified', 20);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Probe error.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleProcess = async (dryRun: boolean) => {
    if (!hasSource || busyMode) return;
    audioEngine.playClick();
    setBusyMode(dryRun ? 'plan' : 'exec');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/media/ffmpeg/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operation,
          dryRun,
          artifactId: selectedArtifactId || undefined,
          mediaBase64: uploadedBase64 || undefined,
          startSec,
          durationSec,
          speedFactor,
          aspectPreset
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'FFmpeg operation failed');
      setDryRunCommand(String(data.commandPreview || ''));
      if (data.probeBefore) setProbeResult(data.probeBefore);

      if (!dryRun && data.artifact) {
        setLatestOutput(data.artifact as FfmpegArtifactRecord);
        setSelectedArtifactId(data.artifact.id);
        setUploadedBase64('');
        setUploadedName('');
        void loadStatus();
        onTriggerReward(`FFmpeg executed & verified "${operation}"`, 45);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'FFmpeg process error.');
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolchain Status Strip */}
      <div className="border border-cyan-500/20 bg-[#041016] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-mono text-amber-300">
            FFmpeg Skill Pipeline · Probe → Dry-Run Plan → Execute → Verify
          </div>
          <div className="text-xs font-mono text-slate-400 truncate max-w-2xl">
            {ffmpegAvailable ? ffmpegVersion : 'FFmpeg binary unavailable on host'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadStatus()}
          className="px-3 py-1.5 min-h-[36px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Artifacts ({artifacts.length})</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 border border-rose-500/40 bg-rose-950/35 text-xs font-mono text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Source + Operation Contract */}
        <div className="lg:col-span-5 space-y-5">
          <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-amber-50">01. Select or Upload Input Media</h3>

            {artifacts.length > 0 && (
              <label className="block space-y-1">
                <span className="text-xs font-mono text-slate-400">Compiled Workspace Artifact</span>
                <select
                  value={selectedArtifactId}
                  onChange={(e) => {
                    setSelectedArtifactId(e.target.value);
                    setUploadedBase64('');
                    setUploadedName('');
                    const found = artifacts.find((a) => a.id === e.target.value);
                    if (found?.probe) setProbeResult(found.probe);
                  }}
                  className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-50"
                >
                  <option value="">-- Choose an artifact --</option>
                  {artifacts.map((art) => (
                    <option key={art.id} value={art.id}>
                      {art.title} · {Math.round(art.bytes / 1024)} KB
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[42px] border border-dashed border-cyan-500/35 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-cyan-200 cursor-pointer">
              <span className="inline-flex items-center gap-2 truncate">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {uploadedName ? `Uploaded: ${uploadedName}` : 'Upload MP4, WebM, MOV, MP3, or WAV (<= 25MB)'}
                </span>
              </span>
              <input
                type="file"
                accept="video/*,audio/*"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              disabled={!hasSource || busyMode !== null}
              onClick={() => void handleProbe()}
              className="w-full px-4 py-2 min-h-[40px] border border-cyan-400/45 bg-[#02121a] hover:bg-cyan-400/15 disabled:opacity-45 text-xs font-mono font-semibold text-cyan-100 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{busyMode === 'probe' ? 'Probing Streams...' : 'Probe Input (ffprobe)'}</span>
            </button>

            {probeResult && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-cyan-500/15 text-[11px] font-mono tabular-nums">
                <div>
                  <span className="text-slate-500 block">Video Stream</span>
                  <span className="text-cyan-200">
                    {probeResult.videoCodec
                      ? `${probeResult.videoCodec} ${probeResult.width}×${probeResult.height} @ ${probeResult.fps ?? '?'}fps`
                      : 'None'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Audio Stream</span>
                  <span className="text-emerald-200">
                    {probeResult.audioCodec
                      ? `${probeResult.audioCodec} ${probeResult.sampleRateHz ?? ''}Hz`
                      : 'None'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Duration / Bitrate</span>
                  <span className="text-amber-200">
                    {probeResult.durationSec}s · {probeResult.bitRateKbps} kbps
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Container / Size</span>
                  <span className="text-slate-200">
                    {probeResult.formatName.split(',')[0]} · {Math.round(probeResult.sizeBytes / 1024)} KB
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-amber-50">02. Configure Skill Operation</h3>

            <div className="grid grid-cols-2 gap-2">
              {FFMPEG_OPERATIONS.map((op) => {
                const active = operation === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setOperation(op.id)}
                    className={`p-2.5 text-left border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-100'
                        : 'border-cyan-500/20 bg-[#01070a] text-slate-300 hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="font-mono font-semibold">{op.label}</div>
                    <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{op.summary}</div>
                  </button>
                );
              })}
            </div>

            {operation === 'trim' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1 text-xs font-mono text-slate-300">
                  <span>Start (sec)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={startSec}
                    onChange={(e) => setStartSec(Number(e.target.value))}
                    className="w-full px-3 py-1.5 bg-[#01070a] border border-cyan-500/25 text-cyan-50"
                  />
                </label>
                <label className="space-y-1 text-xs font-mono text-slate-300">
                  <span>Duration (sec)</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="w-full px-3 py-1.5 bg-[#01070a] border border-cyan-500/25 text-cyan-50"
                  />
                </label>
              </div>
            )}

            {operation === 'speed' && (
              <div className="flex items-center gap-2 pt-1">
                {[0.5, 1.25, 1.5, 2.0].map((factor) => (
                  <button
                    key={factor}
                    type="button"
                    onClick={() => setSpeedFactor(factor)}
                    className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                      speedFactor === factor
                        ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                        : 'border-cyan-500/20 bg-[#01070a] text-slate-300'
                    }`}
                  >
                    {factor}×
                  </button>
                ))}
              </div>
            )}

            {operation === 'platform_export' && (
              <div className="flex items-center gap-2 pt-1">
                {(['16:9', '9:16', '1:1'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectPreset(ratio)}
                    className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                      aspectPreset === ratio
                        ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                        : 'border-cyan-500/20 bg-[#01070a] text-slate-300'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={!hasSource || busyMode !== null}
                onClick={() => void handleProcess(true)}
                className="px-3.5 py-2.5 min-h-[42px] border border-cyan-500/35 bg-[#01070a] hover:border-cyan-300 disabled:opacity-45 text-xs font-mono text-cyan-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>{busyMode === 'plan' ? 'Planning...' : 'Dry-Run Plan'}</span>
              </button>
              <button
                type="button"
                disabled={!hasSource || busyMode !== null || !ffmpegAvailable}
                onClick={() => void handleProcess(false)}
                className="px-3.5 py-2.5 min-h-[42px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {operation === 'loudnorm' ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : operation === 'trim' ? (
                  <Scissors className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>{busyMode === 'exec' ? 'Processing...' : 'Execute & Verify'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Command Contract + Verified Output + 3x2 Contact Sheet */}
        <div className="lg:col-span-7 space-y-5">
          {dryRunCommand && (
            <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-2">
              <div className="text-xs font-mono text-cyan-300">Deterministic FFmpeg Command Contract</div>
              <pre className="p-3 bg-[#01070a] text-[11px] font-mono text-emerald-200 overflow-x-auto whitespace-pre-wrap break-all">
                {dryRunCommand}
              </pre>
            </div>
          )}

          {latestOutput ? (
            <div className="border border-emerald-500/35 bg-[#031216] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-100">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{latestOutput.title}</span>
                </div>
                <a
                  href={latestOutput.url}
                  download={latestOutput.filename}
                  className="px-3.5 py-1.5 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download ({Math.round(latestOutput.bytes / 1024)} KB)</span>
                </a>
              </div>

              {latestOutput.mimeType === 'image/png' ? (
                <img
                  src={latestOutput.url}
                  alt="FFmpeg 3x2 contact sheet verification frames"
                  className="w-full border border-cyan-500/25 bg-[#01070a]"
                />
              ) : (
                <video
                  src={latestOutput.url}
                  controls
                  playsInline
                  className="w-full aspect-video border border-cyan-500/25 bg-[#01070a]"
                />
              )}

              {latestOutput.contactSheetUrl && (
                <div className="space-y-2 pt-2 border-t border-cyan-500/15">
                  <div className="text-xs font-mono text-amber-300">
                    Post-Render 3×2 Verification Contact Sheet (ffprobe verified)
                  </div>
                  <img
                    src={latestOutput.contactSheetUrl}
                    alt="6-frame contact sheet verification grid"
                    className="w-full border border-cyan-500/25 bg-[#01070a]"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="border border-cyan-500/20 bg-[#041016] p-8 text-center space-y-2">
              <Film className="w-8 h-8 text-cyan-400/70 mx-auto" />
              <div className="text-sm font-medium text-amber-50">
                Ready for Probe → Plan → Verify Media Execution
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Compile a scene from HyperFrames 30fps or upload any clip on the left to probe codecs, inspect dry-run commands, and render verified MP4 outputs.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
