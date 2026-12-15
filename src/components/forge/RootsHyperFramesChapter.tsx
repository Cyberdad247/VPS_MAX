import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Check,
  Copy,
  Download,
  Film,
  Gamepad2,
  HardDrive,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Save,
  Scissors,
  SkipBack,
  SkipForward,
  Video
} from 'lucide-react';
import sceneRootsImg from '../../assets/images/scene_roots_viking_1797282292494.jpg';
import type {
  ForgeStateSnapshot,
  HyperFrameEase,
  HyperFrameScene
} from '../../types/forgeTypes';
import { audioEngine } from '../../utils/audioEngine';
import {
  EditableSvgStudio,
  GenieWorldPortal,
  OmniVideoAnimator
} from '../multimodal/RootsCreativeFoundry';
import {
  FfmpegSkillWorkbench,
  type FfmpegArtifactRecord
} from '../media/FfmpegSkillWorkbench';
import { ParallaxStratumBanner } from './ParallaxStratumBanner';

interface RootsHyperFramesChapterProps {
  scenes: HyperFrameScene[];
  ramPercent: number;
  compactHeader?: boolean;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

const EASE_OPTIONS: Array<{ value: HyperFrameEase; label: string }> = [
  { value: 'power3.out', label: 'power3.out (Cinematic Ease-Out)' },
  { value: 'expo.out', label: 'expo.out (Crisp Deceleration)' },
  { value: 'back.out(1.4)', label: 'back.out(1.4) (Tactile Settle)' },
  { value: 'sine.inOut', label: 'sine.inOut (Botanical Breath)' },
  { value: 'none', label: 'none (Linear Mechanical)' }
];

const VFS_CHANNELS = [
  { path: '/vfs/mempalace/', hex: '0x7F3A9C00', rate: '428 MB/s', role: 'Vector Nodes · Lady Mnemosyne', latency: '0.73 ms' },
  { path: '/vfs/refractions/', hex: '0x7F3A9D40', rate: '312 MB/s', role: 'Persona Templates · Lady Alexandria', latency: '0.96 ms' },
  { path: '/.agent/queue/', hex: '0x7F3A9E80', rate: '198 MB/s', role: 'Symbollect Handoff Ring', latency: '1.01 ms' }
];

export const RootsHyperFramesChapter: React.FC<RootsHyperFramesChapterProps> = ({
  scenes,
  ramPercent,
  compactHeader = false,
  onStateUpdated,
  onTriggerReward
}) => {
  const [foundryMode, setFoundryMode] = useState<'hyperframes' | 'ffmpeg' | 'svg' | 'video' | 'genie'>(
    'hyperframes'
  );
  const [activeVfsPath, setActiveVfsPath] = useState<string>(VFS_CHANNELS[0].path);

  const [selectedSceneId, setSelectedSceneId] = useState<string>(scenes[0]?.id || '');
  const activeScene = scenes.find((s) => s.id === selectedSceneId) || scenes[0];

  const [headline, setHeadline] = useState(activeScene?.headline || 'Bioluminescent Axis Convergence');
  const [subtitle, setSubtitle] = useState(
    activeScene?.subtitle || 'Deterministic 30fps GSAP timeline across all four strata'
  );
  const [ease, setEase] = useState<HyperFrameEase>(activeScene?.ease || 'power3.out');
  const [durationFrames, setDurationFrames] = useState<number>(activeScene?.durationFrames || 300);

  const [currentFrame, setCurrentFrame] = useState<number>(64);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [copiedSpec, setCopiedSpec] = useState<boolean>(false);
  const [isCompilingMp4, setIsCompilingMp4] = useState<boolean>(false);
  const [compileProgressPct, setCompileProgressPct] = useState<number>(0);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [compiledArtifact, setCompiledArtifact] = useState<FfmpegArtifactRecord | null>(null);
  const [ffmpegSeedArtifactId, setFfmpegSeedArtifactId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const pulsePathRef = useRef<SVGPathElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const subtitleRef = useRef<HTMLParagraphElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    if (!activeScene) return;
    setHeadline(activeScene.headline);
    setSubtitle(activeScene.subtitle);
    setEase(activeScene.ease);
    setDurationFrames(activeScene.durationFrames);
    setCurrentFrame(Math.min(64, activeScene.durationFrames));
    setIsPlaying(false);
  }, [activeScene?.id]);

  useEffect(() => {
    if (foundryMode !== 'hyperframes') return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ paused: true });

      if (gridRef.current) {
        tl.fromTo(
          gridRef.current,
          { scale: 1.18, y: 24, opacity: 0.25 },
          { scale: 1.0, y: -18, opacity: 0.55, duration: 1, ease },
          0
        );
      }

      if (ringRef.current) {
        tl.fromTo(
          ringRef.current,
          { strokeDashoffset: 520, rotate: -45, transformOrigin: '50% 50%', opacity: 0.25 },
          { strokeDashoffset: 0, rotate: 225, opacity: 0.95, duration: 1, ease },
          0
        );
      }

      if (pulsePathRef.current) {
        tl.fromTo(
          pulsePathRef.current,
          { strokeDashoffset: 420, opacity: 0.2 },
          { strokeDashoffset: 0, opacity: 1, duration: 0.85, ease },
          0.1
        );
      }

      if (titleRef.current) {
        tl.fromTo(
          titleRef.current,
          { y: 34, opacity: 0, scale: 0.96 },
          { y: 0, opacity: 1, scale: 1, duration: 0.45, ease },
          0.08
        );
      }

      if (subtitleRef.current) {
        tl.fromTo(
          subtitleRef.current,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.42, ease },
          0.2
        );
      }

      timelineRef.current = tl;
      tl.progress(currentFrame / Math.max(1, durationFrames));
    }, stageRef);

    return () => {
      timelineRef.current = null;
      ctx.revert();
    };
  }, [ease, durationFrames, activeScene?.id, foundryMode]);

  useEffect(() => {
    const tl = timelineRef.current;
    if (!tl) return;
    const progress = Math.max(0, Math.min(1, currentFrame / Math.max(1, durationFrames)));
    tl.progress(progress);
  }, [currentFrame, durationFrames]);

  useEffect(() => {
    if (!isPlaying || foundryMode !== 'hyperframes') return;
    const intervalMs = Math.round(1000 / 30);
    const timer = window.setInterval(() => {
      setCurrentFrame((prev) => (prev >= durationFrames ? 0 : prev + 1));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, durationFrames, foundryMode]);

  const progressPercent = Math.round((currentFrame / Math.max(1, durationFrames)) * 100);
  const currentTimeSec = (currentFrame / 30).toFixed(2);
  const totalTimeSec = (durationFrames / 30).toFixed(2);

  const frameMdSpec = useMemo(() => {
    const layers = activeScene?.layers || [];
    const layerLines = layers
      .map(
        (l) =>
          `  - id: ${l.id}\n    label: "${l.label}"\n    type: ${l.trackType}\n    frames: [${l.startFrame}, ${Math.min(l.endFrame, durationFrames)}]`
      )
      .join('\n');

    return [
      '---',
      `scene: ${activeScene?.id || 'world-tree-sequence'}`,
      `title: "${activeScene?.title || 'World Tree Scene'}"`,
      'fps: 30',
      `durationFrames: ${durationFrames}`,
      `ease: "${ease}"`,
      'renderer: paused-gsap-timeline',
      '---',
      '',
      `# ${headline}`,
      subtitle,
      '',
      '## Deterministic Tracks',
      '```yaml',
      'tracks:',
      layerLines,
      '```',
      '',
      '## Seek Contract (HyperFrames)',
      '```ts',
      'const master = gsap.timeline({ paused: true });',
      `// Deterministic frame capture: 0 .. ${durationFrames} at 30fps`,
      `master.progress(frame / ${durationFrames});`,
      '```'
    ].join('\n');
  }, [activeScene, durationFrames, ease, headline, subtitle]);

  const handleSavePreset = async () => {
    if (!activeScene) return;
    audioEngine.playClick();
    setIsSaving(true);
    try {
      const res = await fetch('/api/forge/hyperframes/scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeScene.id,
          title: activeScene.title,
          headline,
          subtitle,
          ease,
          durationFrames
        })
      });
      const data = await res.json();
      if (res.ok && data.state) {
        onStateUpdated(data.state);
        onTriggerReward(`Saved HyperFrames scene "${activeScene.title}"`, 40);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopySpec = () => {
    void navigator.clipboard?.writeText(frameMdSpec);
    setCopiedSpec(true);
    setTimeout(() => setCopiedSpec(false), 1800);
  };

  const handleDownloadFrameMd = () => {
    const blob = new Blob([frameMdSpec], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeScene?.id || 'world-tree'}.frame.md`;
    a.click();
    URL.revokeObjectURL(url);
    onTriggerReward(`Exported ${activeScene?.id || 'scene'}.frame.md`, 45);
  };

  const handleCompileMp4 = async () => {
    if (isCompilingMp4) return;
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
      setCompileError('MediaRecorder canvas capture is unavailable in this browser.');
      return;
    }

    audioEngine.playClick();
    setIsPlaying(false);
    setIsCompilingMp4(true);
    setCompileError(null);
    setCompileProgressPct(5);

    const width = 1280;
    const height = 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setIsCompilingMp4(false);
      setCompileError('Could not initialize 2D canvas context.');
      return;
    }

    const totalClipFrames = Math.min(150, Math.max(60, Math.round(durationFrames * 0.5)));
    const stream = canvas.captureStream(30);
    const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: supportedMime, videoBitsPerSecond: 3_000_000 });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const drawHyperFrame = (frameIdx: number) => {
      const p = frameIdx / Math.max(1, totalClipFrames);
      const eased = ease === 'none' ? p : 1 - Math.pow(1 - p, 3);

      ctx.fillStyle = '#01070a';
      ctx.fillRect(0, 0, width, height);

      // Perspective grid plane
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 1;
      const offsetY = (1 - eased) * 28;
      for (let x = 0; x <= width; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = -64; y <= height + 64; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y + offsetY);
        ctx.lineTo(width, y + offsetY);
        ctx.stroke();
      }

      // Luminous Bifrost wave
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(80, 580);
      ctx.bezierCurveTo(340, 580, 420, 240, 680, 330);
      ctx.bezierCurveTo(860, 390, 920, 360, 1190 * Math.max(0.15, eased), 360);
      ctx.stroke();
      ctx.restore();

      // Kinetic Orbital Ring
      ctx.save();
      ctx.translate(1020, 360);
      ctx.rotate(-0.7 + eased * 4.1);
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 5;
      ctx.setLineDash([420 * eased + 20, 520]);
      ctx.beginPath();
      ctx.arc(0, 0, 164, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Header metadata
      ctx.fillStyle = '#f2bd62';
      ctx.font = '600 22px monospace';
      ctx.fillText(activeScene?.title || 'HyperFrames Composition', 72, 74);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 20px monospace';
      ctx.fillText(`30 FPS · ${ease} · Frame ${String(frameIdx).padStart(3, '0')}/${totalClipFrames}`, 72, 655);

      // Kinetic Headline & Subtitle
      ctx.globalAlpha = Math.min(1, eased * 1.35);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '700 54px Georgia, serif';
      ctx.fillText(headline.slice(0, 38), 72, 340 + (1 - eased) * 28);
      ctx.fillStyle = '#a5f3fc';
      ctx.font = '400 26px sans-serif';
      ctx.fillText(subtitle.slice(0, 72), 72, 395 + (1 - eased) * 18);
      ctx.globalAlpha = 1;
    };

    try {
      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: supportedMime }));
      });
      recorder.start();

      for (let f = 0; f <= totalClipFrames; f++) {
        drawHyperFrame(f);
        if (f % 10 === 0) {
          setCompileProgressPct(Math.min(72, Math.round((f / totalClipFrames) * 70)));
        }
        await new Promise((r) => window.setTimeout(r, 24));
      }
      recorder.stop();
      const webmBlob = await donePromise;
      setCompileProgressPct(82);

      const webmBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to encode WebM buffer.'));
        reader.readAsDataURL(webmBlob);
      });

      const res = await fetch('/api/media/ffmpeg/render-hyperframes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId: activeScene?.id || 'hyperframes-scene',
          title: activeScene?.title || headline,
          fps: 30,
          ease,
          durationFrames: totalClipFrames,
          webmBase64
        })
      });
      const data = await res.json();
      if (!res.ok || !data.artifact) {
        throw new Error(data.error || 'Server FFmpeg MP4 compile failed.');
      }

      setCompileProgressPct(100);
      setCompiledArtifact(data.artifact as FfmpegArtifactRecord);
      onTriggerReward(`Compiled HyperFrames MP4 "${activeScene?.title || 'Scene'}"`, 60);
    } catch (err) {
      setCompileError(err instanceof Error ? err.message : 'MP4 compilation failed.');
    } finally {
      setIsCompilingMp4(false);
    }
  };

  const selectedVfs = VFS_CHANNELS.find((c) => c.path === activeVfsPath) || VFS_CHANNELS[0];

  const modeBar = (
    <div className="flex flex-wrap items-center gap-1 bg-[#030d12]/90 border border-cyan-500/25 p-1">
      {[
        { id: 'hyperframes' as const, label: 'HyperFrames 30fps', icon: Film },
        { id: 'ffmpeg' as const, label: 'FFmpeg Skill', icon: Scissors },
        { id: 'svg' as const, label: 'Editable SVG Layers', icon: Layers },
        { id: 'video' as const, label: 'Omni 1.2 Video', icon: Video },
        { id: 'genie' as const, label: 'Genie 4 World', icon: Gamepad2 }
      ].map((mode) => {
        const Icon = mode.icon;
        const active = foundryMode === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => {
              audioEngine.playClick();
              setIsPlaying(false);
              setFoundryMode(mode.id);
            }}
            className={`px-3 py-2 min-h-[38px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              active
                ? 'bg-emerald-500 text-[#01070a] font-semibold'
                : 'text-slate-300 hover:text-emerald-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{mode.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      id="chapter-rivers"
      data-chapter="rivers"
      aria-labelledby="heading-rivers"
      className={
        compactHeader
          ? 'relative w-full'
          : 'relative w-full bg-[#020a0e] border-b border-cyan-500/20 py-16 lg:py-20'
      }
    >
      <div className={compactHeader ? 'space-y-6' : 'max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8'}>
        {compactHeader ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-cyan-300">
              Open Viking VFS · 30fps HyperFrames, Editable SVG, Omni 1.2 Video &amp; Genie 4
            </div>
            {modeBar}
          </div>
        ) : (
          <ParallaxStratumBanner
            headingId="heading-rivers"
            imageSrc={sceneRootsImg}
            imageAlt="Open Viking VFS roots with bioluminescent cyan data rivers and longships"
            elevation="Elevation +0000m"
            stratumName="Ancient Roots · Open Viking VFS Rivers"
            repoTag="hyperframes · Editable SVG · Omni 1.2 Video · Genie 4 Worlds"
            title="04. Open Viking VFS & Generative Creative Foundry"
            description="Explore bare-metal VFS root channels and switch seamlessly between deterministic 30fps HyperFrames motion, editable SVG layers, Omni 1.2 image-to-video, and Genie 4 real-time playable worlds."
            accentClass="text-cyan-300"
            actions={modeBar}
          />
        )}

        {/* Open Viking VFS Root Mount Bar */}
        <div className="border border-cyan-500/20 bg-[#041016] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono text-amber-300 flex items-center gap-1.5 mr-1">
              <HardDrive className="w-3.5 h-3.5 text-cyan-300" />
              <span>VFS Mounts</span>
            </span>
            {VFS_CHANNELS.map((ch) => (
              <button
                key={ch.path}
                type="button"
                onClick={() => setActiveVfsPath(ch.path)}
                className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                  activeVfsPath === ch.path
                    ? 'border-cyan-400 bg-[#081d27] text-cyan-100 font-semibold'
                    : 'border-cyan-500/15 bg-[#01070a] text-slate-400 hover:text-cyan-100'
                }`}
              >
                {ch.path}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-300 tabular-nums">
            <span className="text-cyan-300">{selectedVfs.hex}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedVfs.role}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300">{selectedVfs.rate}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedVfs.latency}</span>
          </div>
        </div>

        {/* ==================== MODE 1: HYPERFRAMES GSAP 30FPS ==================== */}
        {foundryMode === 'hyperframes' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="text-xs font-mono text-slate-400">
                Deterministic Paused GSAP Timeline · <code className="text-cyan-300">master.progress(frame / totalFrames)</code>
              </div>
              <div className="flex items-center gap-1 bg-[#041016] border border-cyan-500/20 p-1 overflow-x-auto no-scrollbar">
                {scenes.map((sc, idx) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      setSelectedSceneId(sc.id);
                    }}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-mono whitespace-nowrap cursor-pointer ${
                      activeScene?.id === sc.id
                        ? 'bg-emerald-500/20 text-emerald-100 font-semibold'
                        : 'text-slate-400 hover:text-emerald-100'
                    }`}
                  >
                    Scene 0{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-5">
                <div
                  ref={stageRef}
                  className="relative aspect-video w-full overflow-hidden border border-cyan-500/30 bg-[#01070a] flex flex-col justify-between p-6 sm:p-8"
                >
                  <div
                    ref={gridRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        'linear-gradient(rgba(16, 185, 129, 0.2) 1px, transparent 1px), linear-gradient(90deg, rgba(34, 211, 238, 0.16) 1px, transparent 1px)',
                      backgroundSize: '32px 32px'
                    }}
                  />

                  <svg
                    viewBox="0 0 640 360"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  >
                    <defs>
                      <linearGradient id="hf-emerald-cyan" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#f5c542" />
                        <stop offset="100%" stopColor="#22d3ee" />
                      </linearGradient>
                    </defs>
                    <circle
                      ref={ringRef}
                      cx="510"
                      cy="180"
                      r="82"
                      fill="none"
                      stroke="url(#hf-emerald-cyan)"
                      strokeWidth="2.5"
                      strokeDasharray="520"
                    />
                    <path
                      ref={pulsePathRef}
                      d="M 40 290 C 170 290, 210 120, 340 165 C 430 195, 460 180, 595 180"
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="2"
                      strokeDasharray="420"
                    />
                  </svg>

                  <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums">
                    <span className="flex items-center gap-1.5 text-amber-300">
                      <Film className="w-3.5 h-3.5" />
                      <span>{activeScene?.title}</span>
                    </span>
                    <span>
                      30 FPS · RAM {ramPercent}% · {ease}
                    </span>
                  </div>

                  <div className="relative z-10 max-w-lg space-y-2 my-auto">
                    <h3
                      ref={titleRef}
                      className="font-heraldic text-xl sm:text-2xl lg:text-3xl font-semibold text-amber-50 tracking-wide text-balance"
                    >
                      {headline}
                    </h3>
                    <p ref={subtitleRef} className="text-xs sm:text-sm text-cyan-200/90 leading-relaxed">
                      {subtitle}
                    </p>
                  </div>

                  <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>
                      Frame {String(currentFrame).padStart(3, '0')} / {durationFrames}
                    </span>
                    <span>
                      {currentTimeSec}s / {totalTimeSec}s ({progressPercent}%)
                    </span>
                  </div>
                </div>

                <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Reset to frame 0"
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentFrame(0);
                        }}
                        className="p-2 min-h-[38px] min-w-[38px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Step back 1 frame"
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentFrame((f) => Math.max(0, f - 1));
                        }}
                        className="p-2 min-h-[38px] min-w-[38px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="px-4 py-2 min-h-[38px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{isPlaying ? 'Pause' : 'Play 30fps'}</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Step forward 1 frame"
                        onClick={() => {
                          setIsPlaying(false);
                          setCurrentFrame((f) => Math.min(durationFrames, f + 1));
                        }}
                        className="p-2 min-h-[38px] min-w-[38px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isCompilingMp4}
                        onClick={() => void handleCompileMp4()}
                        className="px-3.5 py-2 min-h-[38px] border border-amber-400/55 bg-[#08161d] hover:bg-[#f2bd62] hover:text-[#01070a] disabled:opacity-55 text-amber-200 text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>{isCompilingMp4 ? `Rendering MP4 (${compileProgressPct}%)` : 'Compile MP4'}</span>
                      </button>
                    </div>

                    <div className="text-xs font-mono text-cyan-300 tabular-nums">
                      Seek {String(currentFrame).padStart(3, '0')}f · {(currentFrame / Math.max(1, durationFrames)).toFixed(3)}
                    </div>
                  </div>

                  {compileError && (
                    <div className="px-3 py-2 border border-rose-500/40 bg-rose-950/35 text-xs font-mono text-rose-200">
                      {compileError}
                    </div>
                  )}

                  {compiledArtifact && (
                    <div className="border border-emerald-500/40 bg-[#021216] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono text-emerald-200">
                          MP4 Compiled &amp; Verified · {Math.round(compiledArtifact.bytes / 1024)} KB ·{' '}
                          {compiledArtifact.probe?.durationSec ?? 0}s @ {compiledArtifact.probe?.fps ?? 30}fps
                        </span>
                        <div className="flex items-center gap-2">
                          <a
                            href={compiledArtifact.url}
                            download={compiledArtifact.filename}
                            className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download MP4</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setFfmpegSeedArtifactId(compiledArtifact.id);
                              setFoundryMode('ffmpeg');
                            }}
                            className="px-3 py-1.5 border border-cyan-400/50 bg-[#01070a] hover:border-cyan-300 text-xs font-mono text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                            <span>Open in FFmpeg Skill</span>
                          </button>
                        </div>
                      </div>
                      <video
                        src={compiledArtifact.url}
                        controls
                        playsInline
                        className="w-full aspect-video border border-cyan-500/20 bg-[#01070a]"
                      />
                    </div>
                  )}

                  <input
                    type="range"
                    aria-label="HyperFrames timeline scrubber"
                    min={0}
                    max={durationFrames}
                    step={1}
                    value={currentFrame}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setCurrentFrame(Number(e.target.value));
                    }}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />

                  <div className="relative space-y-2 pt-2">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute top-0 bottom-0 w-px bg-cyan-300 z-10"
                      style={{ left: `${progressPercent}%` }}
                    />
                    {(activeScene?.layers || []).map((layer) => {
                      const leftPct = Math.min(100, (layer.startFrame / Math.max(1, durationFrames)) * 100);
                      const widthPct = Math.max(
                        8,
                        Math.min(100 - leftPct, ((layer.endFrame - layer.startFrame) / Math.max(1, durationFrames)) * 100)
                      );
                      return (
                        <div key={layer.id} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                            <span>{layer.label}</span>
                            <span>
                              {layer.startFrame}f – {Math.min(layer.endFrame, durationFrames)}f
                            </span>
                          </div>
                          <div className="relative h-2 bg-[#01070a] overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 opacity-85"
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                backgroundColor: layer.color
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-amber-50">Scene Parameters</h3>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleSavePreset}
                      className="px-3.5 py-1.5 min-h-[36px] border border-emerald-500/40 bg-[#01070a] hover:bg-emerald-500/15 text-emerald-200 text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Saving...' : 'Save Preset'}</span>
                    </button>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-mono text-slate-400">Kinetic Headline</span>
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-mono text-slate-400">Subtitle Copy</span>
                    <input
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-mono text-slate-400">GSAP Easing</span>
                      <select
                        value={ease}
                        onChange={(e) => setEase(e.target.value as HyperFrameEase)}
                        className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs font-mono text-cyan-50"
                      >
                        {EASE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        Duration ({durationFrames}f)
                      </span>
                      <input
                        type="range"
                        min={120}
                        max={450}
                        step={30}
                        value={durationFrames}
                        onChange={(e) => {
                          const nextDur = Number(e.target.value);
                          setDurationFrames(nextDur);
                          setCurrentFrame((f) => Math.min(f, nextDur));
                        }}
                        className="w-full mt-2 accent-emerald-400 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                <div className="border border-cyan-500/20 bg-[#041016]">
                  <div className="px-4 py-3 border-b border-cyan-500/15 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-cyan-300">frame.md Specification</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopySpec}
                        className="px-2.5 py-1.5 min-h-[34px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedSpec ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedSpec ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadFrameMd}
                        className="px-3 py-1.5 min-h-[34px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export</span>
                      </button>
                    </div>
                  </div>
                  <pre className="p-4 bg-[#01070a] text-[11px] font-mono text-emerald-100 leading-relaxed overflow-x-auto max-h-[290px]">
                    {frameMdSpec}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== MODE 2: FFMPEG SKILL PIPELINE ==================== */}
        {foundryMode === 'ffmpeg' && (
          <FfmpegSkillWorkbench
            initialArtifactId={ffmpegSeedArtifactId}
            onTriggerReward={onTriggerReward}
          />
        )}

        {/* ==================== MODE 3: EDITABLE SVG LAYERS STUDIO ==================== */}
        {foundryMode === 'svg' && <EditableSvgStudio onTriggerReward={onTriggerReward} />}

        {/* ==================== MODE 4: OMNI 1.2 IMAGE-TO-VIDEO ANIMATOR ==================== */}
        {foundryMode === 'video' && <OmniVideoAnimator onTriggerReward={onTriggerReward} />}

        {/* ==================== MODE 5: GENIE 4 PLAYABLE WORLDS PORTAL ==================== */}
        {foundryMode === 'genie' && <GenieWorldPortal onTriggerReward={onTriggerReward} />}
      </div>
    </section>
  );
};
