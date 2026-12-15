import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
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

export interface FfmpegVerifyCheck {
  containerOk: boolean;
  codecOk: boolean;
  aspectOk: boolean;
  audioPresent: boolean;
  summary: string;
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
  verifyCheck?: FfmpegVerifyCheck;
  commandPreview: string;
  createdAt: string;
}

interface FfmpegTemplatePreset {
  id: string;
  name: string;
  platform: string;
  operation: FfmpegOp;
  aspectPreset: '16:9' | '9:16' | '1:1';
  loudnessLufs: number;
  summary: string;
}

interface FfmpegContractData {
  contractVersion: string;
  skillId: string;
  doctor: {
    ffmpeg: boolean;
    ffprobe: boolean;
    encoders: string[];
    filters: string[];
  };
  templates: FfmpegTemplatePreset[];
  tools: Array<{
    name: string;
    role: string;
    supportsDryRun: boolean;
    verificationPolicy: string;
    requiredFilters: string[];
  }>;
}

type FfmpegOp =
  | 'transcode_mp4'
  | 'trim'
  | 'speed'
  | 'loudnorm'
  | 'silence_trim'
  | 'platform_export'
  | 'hud_grade'
  | 'contact_sheet';

const FFMPEG_OPERATIONS: Array<{ id: FfmpegOp; label: string; summary: string }> = [
  { id: 'transcode_mp4', label: 'H.264 MP4', summary: 'Web-optimized yuv420p MP4 with faststart' },
  { id: 'trim', label: 'Trim Clip', summary: 'Cut exact start offset & duration window' },
  { id: 'speed', label: 'Speed Ramp', summary: 'Adjust setpts & atempo cleanly' },
  { id: 'loudnorm', label: 'Loudness -14 LUFS', summary: 'EBU R128 broadcast audio normalization' },
  { id: 'silence_trim', label: 'Podcast Silence Cut', summary: 'Remove -40dB silences & normalize -16 LUFS' },
  { id: 'platform_export', label: 'Aspect Crop', summary: '16:9, 9:16 Reels, or 1:1 square center-crop' },
  { id: 'hud_grade', label: 'HUD Color Grade', summary: 'Contrast boost & vignette framing' },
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
  const [contract, setContract] = useState<FfmpegContractData | null>(null);
  const [activeTemplateId, setActiveTemplateId] = useState<string>('');
  const [rightView, setRightView] = useState<'output' | 'spec'>('output');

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
      const [statusRes, contractRes] = await Promise.all([
        fetch('/api/media/ffmpeg/status', { cache: 'no-store' }),
        fetch('/api/media/ffmpeg/contract', { cache: 'no-store' }).catch(() => null)
      ]);
      const data = await statusRes.json();
      setFfmpegAvailable(Boolean(data.ffmpegAvailable));
      setFfmpegVersion(String(data.ffmpegVersion || 'unavailable'));
      const list = Array.isArray(data.artifacts) ? (data.artifacts as FfmpegArtifactRecord[]) : [];
      setArtifacts(list);
      if (!selectedArtifactId && !uploadedBase64 && list.length > 0) {
        setSelectedArtifactId(list[0].id);
        if (list[0].probe) setProbeResult(list[0].probe);
      }
      if (contractRes && contractRes.ok) {
        const cData = (await contractRes.json()) as FfmpegContractData;
        setContract(cData);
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

  const handleApplyTemplate = (tpl: FfmpegTemplatePreset) => {
    audioEngine.playClick();
    setActiveTemplateId(tpl.id);
    setOperation(tpl.operation);
    setAspectPreset(tpl.aspectPreset);
    setRightView('output');
  };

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
        setRightView('output');
        void loadStatus();
        onTriggerReward(`FFmpeg executed & verified "${operation}"`, 45);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'FFmpeg process error.');
    } finally {
      setBusyMode(null);
    }
  };

  const pipelineStages = [
    { label: '01. Probe', done: Boolean(probeResult) },
    { label: '02. Plan (--dry-run)', done: Boolean(dryRunCommand) },
    { label: '03. Execute', done: Boolean(latestOutput) },
    { label: '04. Verify & Look', done: Boolean(latestOutput?.verifyCheck || latestOutput?.contactSheetUrl) }
  ];

  return (
    <div className="space-y-5">
      {/* Top Toolchain & 4-Stage Pipeline Strip */}
      <div className="border border-cyan-500/20 bg-[#041016] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-300">
            FFmpeg Skill · Self-Producing Execution Contract (SPEC v{contract?.contractVersion || '2.0'})
          </div>
          <div className="text-xs font-mono text-slate-400 truncate max-w-2xl">
            {ffmpegAvailable ? ffmpegVersion : 'FFmpeg binary unavailable on host'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {pipelineStages.map((st, i) => (
              <React.Fragment key={st.label}>
                <span className={st.done ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                  {st.label}
                </span>
                {i < pipelineStages.length - 1 && (
                  <span aria-hidden="true" className="text-slate-600">
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="px-3 py-1.5 min-h-[36px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-cyan-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh ({artifacts.length})</span>
          </button>
        </div>
      </div>

      {/* Platform Template Gallery (ffmpeg-skill templates/*.json) */}
      {contract?.templates && contract.templates.length > 0 && (
        <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono text-cyan-300">Platform Templates (templates/*.json)</span>
            <span className="text-[11px] font-mono text-slate-400">
              One-click aspect, silence &amp; LUFS presets
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {contract.templates.map((tpl) => {
              const selected = activeTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className={`p-2.5 text-left border transition-colors cursor-pointer ${
                    selected
                      ? 'border-amber-400 bg-amber-400/15 text-amber-100'
                      : 'border-cyan-500/20 bg-[#01070a] text-slate-300 hover:border-cyan-400/50'
                  }`}
                >
                  <div className="text-xs font-mono font-semibold truncate">{tpl.name}</div>
                  <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                    {tpl.aspectPreset} · {tpl.loudnessLufs} LUFS
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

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
                {operation === 'loudnorm' || operation === 'silence_trim' ? (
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

        {/* RIGHT COLUMN: Output & Contact Sheet OR SPEC v2.0 Contract Inspector */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between border border-cyan-500/20 bg-[#041016] p-1">
            <button
              type="button"
              onClick={() => setRightView('output')}
              className={`flex-1 py-2 px-3 min-h-[36px] text-xs font-mono flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                rightView === 'output'
                  ? 'bg-emerald-500/20 text-emerald-100 font-semibold'
                  : 'text-slate-400 hover:text-cyan-100'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Command Plan &amp; Verified Output</span>
            </button>
            <button
              type="button"
              onClick={() => setRightView('spec')}
              className={`flex-1 py-2 px-3 min-h-[36px] text-xs font-mono flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                rightView === 'spec'
                  ? 'bg-cyan-400/20 text-cyan-100 font-semibold'
                  : 'text-slate-400 hover:text-cyan-100'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>SPEC v{contract?.contractVersion || '2.0'} Contract &amp; Doctor</span>
            </button>
          </div>

          {rightView === 'spec' ? (
            <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
              {contract ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 border-b border-cyan-500/15 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-slate-500 block text-[11px]">ffmpeg</span>
                      <span className={contract.doctor.ffmpeg ? 'text-emerald-300' : 'text-rose-300'}>
                        {contract.doctor.ffmpeg ? 'Ready' : 'Missing'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">ffprobe</span>
                      <span className={contract.doctor.ffprobe ? 'text-emerald-300' : 'text-rose-300'}>
                        {contract.doctor.ffprobe ? 'Ready' : 'Missing'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Encoders</span>
                      <span className="text-cyan-200">{contract.doctor.encoders.join(', ') || 'none'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Filters</span>
                      <span className="text-amber-200">{contract.doctor.filters.length} verified</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-mono text-cyan-300">Tool Specifications (Self-Producing Contract)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {contract.tools.map((t) => (
                        <div key={t.name} className="border border-cyan-500/15 bg-[#01070a] p-3 text-xs font-mono space-y-1">
                          <div className="flex items-center justify-between text-amber-200 font-semibold">
                            <span>{t.name}</span>
                            <span className="text-[11px] text-slate-400">{t.role}</span>
                          </div>
                          <div className="text-[11px] text-cyan-200">
                            Verify: {t.verificationPolicy} · Dry-Run: {t.supportsDryRun ? 'Yes' : 'No'}
                          </div>
                          {t.requiredFilters.length > 0 && (
                            <div className="text-[11px] text-slate-400">
                              Filters: {t.requiredFilters.join(', ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs font-mono text-slate-400">Loading execution contract...</div>
              )}
            </div>
          ) : (
            <>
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

                  {latestOutput.verifyCheck && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#01070a] border border-cyan-500/20 text-[11px] font-mono">
                      <div>
                        <span className="text-slate-500 block">Container</span>
                        <span className={latestOutput.verifyCheck.containerOk ? 'text-emerald-300' : 'text-rose-300'}>
                          {latestOutput.verifyCheck.containerOk ? 'Verified' : 'Mismatch'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Codec</span>
                        <span className={latestOutput.verifyCheck.codecOk ? 'text-emerald-300' : 'text-rose-300'}>
                          {latestOutput.verifyCheck.codecOk ? 'Compliant' : 'Check'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Aspect / Dims</span>
                        <span className={latestOutput.verifyCheck.aspectOk ? 'text-emerald-300' : 'text-amber-300'}>
                          {latestOutput.verifyCheck.aspectOk ? 'Exact Fit' : 'Scaled'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Summary</span>
                        <span className="text-cyan-200 truncate block">{latestOutput.verifyCheck.summary}</span>
                      </div>
                    </div>
                  )}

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
                    Pick a platform template above, compile a clip from HyperFrames NLE, or upload any video/audio file on the left to run FFmpeg contracts.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
