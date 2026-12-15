import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Frame,
  Layers,
  MousePointer,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Undo2
} from 'lucide-react';
import type {
  ForgeStateSnapshot,
  HyperFrameEase,
  HyperFrameLayer,
  HyperFrameScene
} from '../../../types/forgeTypes';
import { audioEngine } from '../../../utils/audioEngine';
import type { FfmpegArtifactRecord } from '../FfmpegSkillWorkbench';

interface ColorGradeSettings {
  contrast: number;
  saturation: number;
  brightness: number;
}

interface EditorSnapshot {
  headline: string;
  subtitle: string;
  ease: HyperFrameEase;
  durationFrames: number;
  layers: HyperFrameLayer[];
  colorGrade: ColorGradeSettings;
}

type TimelineTool = 'select' | 'split' | 'trim';
type SafeAreaGuide = 'off' | 'broadcast' | 'portrait';
type RightInspectorTab = 'properties' | 'color' | 'spec' | 'queue';

const DEFAULT_GRADE: ColorGradeSettings = {
  contrast: 1.0,
  saturation: 1.0,
  brightness: 0.0
};

const EASE_OPTIONS: Array<{ value: HyperFrameEase; label: string }> = [
  { value: 'power3.out', label: 'power3.out (Cinematic Ease-Out)' },
  { value: 'expo.out', label: 'expo.out (Crisp Deceleration)' },
  { value: 'back.out(1.4)', label: 'back.out(1.4) (Tactile Settle)' },
  { value: 'sine.inOut', label: 'sine.inOut (Botanical Breath)' },
  { value: 'none', label: 'none (Linear Mechanical)' }
];

interface HyperFramesNleStudioProps {
  scenes: HyperFrameScene[];
  ramPercent: number;
  onStateUpdated: (next: ForgeStateSnapshot) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
  onSendToFfmpeg: (artifactId: string) => void;
}

export const HyperFramesNleStudio: React.FC<HyperFramesNleStudioProps> = ({
  scenes,
  ramPercent,
  onStateUpdated,
  onTriggerReward,
  onSendToFfmpeg
}) => {
  const [selectedSceneId, setSelectedSceneId] = useState<string>(scenes[0]?.id || '');
  const activeScene = scenes.find((s) => s.id === selectedSceneId) || scenes[0];

  const [headline, setHeadline] = useState(activeScene?.headline || 'Bioluminescent Axis Convergence');
  const [subtitle, setSubtitle] = useState(
    activeScene?.subtitle || 'Deterministic 30fps GSAP timeline across all four strata'
  );
  const [ease, setEase] = useState<HyperFrameEase>(activeScene?.ease || 'power3.out');
  const [durationFrames, setDurationFrames] = useState<number>(activeScene?.durationFrames || 300);
  const [layers, setLayers] = useState<HyperFrameLayer[]>(activeScene?.layers || []);
  const [hiddenLayerIds, setHiddenLayerIds] = useState<Record<string, boolean>>({});
  const [selectedLayerId, setSelectedLayerId] = useState<string>(activeScene?.layers[0]?.id || '');
  const [colorGrade, setColorGrade] = useState<ColorGradeSettings>(DEFAULT_GRADE);

  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [activeTool, setActiveTool] = useState<TimelineTool>('select');
  const [safeGuide, setSafeGuide] = useState<SafeAreaGuide>('off');
  const [rightTab, setRightTab] = useState<RightInspectorTab>('properties');
  const [timelineZoom, setTimelineZoom] = useState<number>(100);

  const [askAgentOpen, setAskAgentOpen] = useState<boolean>(false);
  const [agentPrompt, setAgentPrompt] = useState<string>('');
  const [isAgentBusy, setIsAgentBusy] = useState<boolean>(false);
  const [agentNote, setAgentNote] = useState<string | null>(null);

  const [currentFrame, setCurrentFrame] = useState<number>(64);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [copiedSpec, setCopiedSpec] = useState<boolean>(false);
  const [isCompilingMp4, setIsCompilingMp4] = useState<boolean>(false);
  const [compileProgressPct, setCompileProgressPct] = useState<number>(0);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [renderQueue, setRenderQueue] = useState<FfmpegArtifactRecord[]>([]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const pulsePathRef = useRef<SVGPathElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const subtitleRef = useRef<HTMLParagraphElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  const makeSnapshot = (): EditorSnapshot => ({
    headline,
    subtitle,
    ease,
    durationFrames,
    layers: layers.map((l) => ({ ...l })),
    colorGrade: { ...colorGrade }
  });

  const applySnapshot = (snap: EditorSnapshot) => {
    setHeadline(snap.headline);
    setSubtitle(snap.subtitle);
    setEase(snap.ease);
    setDurationFrames(snap.durationFrames);
    setLayers(snap.layers.map((l) => ({ ...l })));
    setColorGrade({ ...snap.colorGrade });
  };

  const pushUndoSnapshot = () => {
    setUndoStack((prev) => [...prev.slice(-19), makeSnapshot()]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    audioEngine.playClick();
    const prevSnap = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, makeSnapshot()]);
    setUndoStack((u) => u.slice(0, -1));
    applySnapshot(prevSnap);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    audioEngine.playClick();
    const nextSnap = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, makeSnapshot()]);
    setRedoStack((r) => r.slice(0, -1));
    applySnapshot(nextSnap);
  };

  useEffect(() => {
    if (!activeScene) return;
    setHeadline(activeScene.headline);
    setSubtitle(activeScene.subtitle);
    setEase(activeScene.ease);
    setDurationFrames(activeScene.durationFrames);
    setLayers(activeScene.layers.map((l) => ({ ...l })));
    setSelectedLayerId(activeScene.layers[0]?.id || '');
    setHiddenLayerIds({});
    setColorGrade(DEFAULT_GRADE);
    setUndoStack([]);
    setRedoStack([]);
    setCurrentFrame(Math.min(64, activeScene.durationFrames));
    setIsPlaying(false);
  }, [activeScene?.id]);

  useEffect(() => {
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
  }, [ease, durationFrames, activeScene?.id]);

  useEffect(() => {
    const tl = timelineRef.current;
    if (!tl) return;
    tl.progress(Math.max(0, Math.min(1, currentFrame / Math.max(1, durationFrames))));
  }, [currentFrame, durationFrames]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentFrame((prev) => (prev >= durationFrames ? 0 : prev + 1));
    }, Math.round(1000 / 30));
    return () => window.clearInterval(timer);
  }, [isPlaying, durationFrames]);

  const progressPercent = Math.round((currentFrame / Math.max(1, durationFrames)) * 100);
  const currentTimeSec = (currentFrame / 30).toFixed(2);
  const totalTimeSec = (durationFrames / 30).toFixed(2);

  const frameMdSpec = useMemo(() => {
    const layerLines = layers
      .map(
        (l) =>
          `  - id: ${l.id}\n    label: "${l.label}"\n    type: ${l.trackType}\n    frames: [${l.startFrame}, ${Math.min(l.endFrame, durationFrames)}]\n    visible: ${!hiddenLayerIds[l.id]}`
      )
      .join('\n');

    return [
      '---',
      `scene: ${activeScene?.id || 'world-tree-sequence'}`,
      `title: "${activeScene?.title || 'World Tree Scene'}"`,
      'fps: 30',
      `durationFrames: ${durationFrames}`,
      `ease: "${ease}"`,
      `colorGrade: { contrast: ${colorGrade.contrast.toFixed(2)}, saturation: ${colorGrade.saturation.toFixed(2)}, brightness: ${colorGrade.brightness.toFixed(2)} }`,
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
      `master.progress(frame / ${durationFrames});`,
      '```'
    ].join('\n');
  }, [activeScene, colorGrade, durationFrames, ease, headline, hiddenLayerIds, layers, subtitle]);

  const handleLayerTimelineAction = (layer: HyperFrameLayer) => {
    audioEngine.playClick();
    setSelectedLayerId(layer.id);
    if (activeTool === 'select') return;

    if (activeTool === 'split') {
      if (currentFrame <= layer.startFrame + 8 || currentFrame >= layer.endFrame - 8) {
        setAgentNote(`Move playhead inside "${layer.label}" (${layer.startFrame}f–${layer.endFrame}f) to split.`);
        return;
      }
      pushUndoSnapshot();
      const firstHalf: HyperFrameLayer = {
        ...layer,
        endFrame: currentFrame
      };
      const secondHalf: HyperFrameLayer = {
        ...layer,
        id: `${layer.id}-b-${Date.now().toString().slice(-3)}`,
        label: `${layer.label} (Split)`,
        startFrame: currentFrame
      };
      setLayers((prev) => prev.flatMap((l) => (l.id === layer.id ? [firstHalf, secondHalf] : [l])));
      setAgentNote(`Split "${layer.label}" cleanly at frame ${currentFrame}.`);
    } else if (activeTool === 'trim') {
      const clampedEnd = Math.max(layer.startFrame + 12, Math.min(durationFrames, currentFrame));
      pushUndoSnapshot();
      setLayers((prev) =>
        prev.map((l) => (l.id === layer.id ? { ...l, endFrame: clampedEnd } : l))
      );
      setAgentNote(`Trimmed "${layer.label}" out-point to ${clampedEnd}f.`);
    }
  };

  const handleAskAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentPrompt.trim() || isAgentBusy) return;
    audioEngine.playClick();
    setIsAgentBusy(true);
    setAgentNote(null);

    try {
      const res = await fetch('/api/media/hyperframes/choreograph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: agentPrompt,
          scene: {
            title: activeScene?.title,
            headline,
            subtitle,
            ease,
            durationFrames
          }
        })
      });
      const data = await res.json();
      if (!res.ok || !data.suggestion) {
        throw new Error(data.error || 'Agent choreography failed.');
      }
      const s = data.suggestion as {
        headline: string;
        subtitle: string;
        ease: HyperFrameEase;
        durationFrames: number;
        colorGrade?: ColorGradeSettings;
        rationale?: string;
      };
      pushUndoSnapshot();
      setHeadline(s.headline || headline);
      setSubtitle(s.subtitle || subtitle);
      if (EASE_OPTIONS.some((o) => o.value === s.ease)) setEase(s.ease);
      if (Number.isFinite(s.durationFrames)) {
        setDurationFrames(Math.max(120, Math.min(450, Math.round(s.durationFrames))));
      }
      if (s.colorGrade) {
        setColorGrade({
          contrast: Math.max(0.6, Math.min(1.6, Number(s.colorGrade.contrast ?? 1))),
          saturation: Math.max(0.2, Math.min(2.0, Number(s.colorGrade.saturation ?? 1))),
          brightness: Math.max(-0.25, Math.min(0.25, Number(s.colorGrade.brightness ?? 0)))
        });
      }
      setAgentNote(s.rationale || 'Applied choreography update (Undo available).');
      setAgentPrompt('');
      onTriggerReward('Applied HyperFrames Agent Choreography', 30);
    } catch (err) {
      setAgentNote(err instanceof Error ? err.message : 'Choreography error.');
    } finally {
      setIsAgentBusy(false);
    }
  };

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

    const showSvgTrack = !layers.some((l) => l.trackType === 'svg' && hiddenLayerIds[l.id]);
    const showTypeTrack = !layers.some((l) => l.trackType === 'typography' && hiddenLayerIds[l.id]);

    const drawHyperFrame = (frameIdx: number) => {
      const p = frameIdx / Math.max(1, totalClipFrames);
      const eased = ease === 'none' ? p : 1 - Math.pow(1 - p, 3);

      ctx.fillStyle = '#01070a';
      ctx.fillRect(0, 0, width, height);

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

      if (showSvgTrack) {
        ctx.save();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(80, 580);
        ctx.bezierCurveTo(340, 580, 420, 240, 680, 330);
        ctx.bezierCurveTo(860, 390, 920, 360, 1190 * Math.max(0.15, eased), 360);
        ctx.stroke();
        ctx.restore();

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
      }

      ctx.fillStyle = '#f2bd62';
      ctx.font = '600 22px monospace';
      ctx.fillText(activeScene?.title || 'HyperFrames Composition', 72, 74);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 20px monospace';
      ctx.fillText(`30 FPS · ${ease} · Frame ${String(frameIdx).padStart(3, '0')}/${totalClipFrames}`, 72, 655);

      if (showTypeTrack) {
        ctx.globalAlpha = Math.min(1, eased * 1.35);
        ctx.fillStyle = '#fef3c7';
        ctx.font = '700 54px Georgia, serif';
        ctx.fillText(headline.slice(0, 38), 72, 340 + (1 - eased) * 28);
        ctx.fillStyle = '#a5f3fc';
        ctx.font = '400 26px sans-serif';
        ctx.fillText(subtitle.slice(0, 72), 72, 395 + (1 - eased) * 18);
        ctx.globalAlpha = 1;
      }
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
          colorGrade,
          webmBase64
        })
      });
      const data = await res.json();
      if (!res.ok || !data.artifact) {
        throw new Error(data.error || 'Server FFmpeg MP4 compile failed.');
      }

      setCompileProgressPct(100);
      setRenderQueue((prev) => [data.artifact as FfmpegArtifactRecord, ...prev]);
      setRightTab('queue');
      onTriggerReward(`Compiled HyperFrames MP4 "${activeScene?.title || 'Scene'}"`, 60);
    } catch (err) {
      setCompileError(err instanceof Error ? err.message : 'MP4 compilation failed.');
    } finally {
      setIsCompilingMp4(false);
    }
  };

  const filterCss = `contrast(${colorGrade.contrast}) saturate(${colorGrade.saturation}) brightness(${1 + colorGrade.brightness})`;
  const latestCompiled = renderQueue[0] || null;
  const svgHidden = layers.some((l) => l.trackType === 'svg' && hiddenLayerIds[l.id]);
  const typeHidden = layers.some((l) => l.trackType === 'typography' && hiddenLayerIds[l.id]);

  return (
    <div className="space-y-4">
      {/* StudioHeader: Scene Tabs + History Buttons + Safe Area Guides + Ask Agent */}
      <div className="border border-cyan-500/20 bg-[#041016] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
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
                    ? 'bg-emerald-500/25 text-emerald-100 font-semibold'
                    : 'text-slate-400 hover:text-emerald-100'
                }`}
              >
                Scene 0{idx + 1}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 border border-cyan-500/20 bg-[#01070a] p-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              aria-label="Undo timeline edit"
              title="Undo"
              className="p-1.5 min-h-[32px] min-w-[32px] text-slate-300 hover:text-cyan-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              aria-label="Redo timeline edit"
              title="Redo"
              className="p-1.5 min-h-[32px] min-w-[32px] text-slate-300 hover:text-cyan-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
            <span className="px-2 text-[11px] font-mono text-slate-400 flex items-center gap-1">
              <Frame className="w-3 h-3" />
              <span>Guides</span>
            </span>
            {(
              [
                { id: 'off', label: 'Off' },
                { id: 'broadcast', label: 'Safe 90/80' },
                { id: 'portrait', label: '9:16' }
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSafeGuide(g.id)}
                className={`px-2.5 py-1 text-[11px] font-mono whitespace-nowrap cursor-pointer ${
                  safeGuide === g.id ? 'bg-cyan-400/20 text-cyan-100 font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAskAgentOpen((v) => !v)}
            className={`px-3.5 py-2 min-h-[36px] border text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              askAgentOpen
                ? 'border-amber-400 bg-[#f2bd62] text-[#01070a]'
                : 'border-amber-400/45 bg-[#01070a] text-amber-200 hover:border-amber-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Agent</span>
          </button>
        </div>
      </div>

      {/* AskAgentModal / Inline Director Bar */}
      {askAgentOpen && (
        <form
          onSubmit={handleAskAgent}
          className="border border-amber-400/35 bg-[#041016] p-4 flex flex-col sm:flex-row sm:items-center gap-3"
        >
          <input
            type="text"
            value={agentPrompt}
            onChange={(e) => setAgentPrompt(e.target.value)}
            placeholder="Direct scene choreography (e.g., High-contrast kinetic reveal at 240 frames with crisp expo ease)..."
            className="flex-1 px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={isAgentBusy || !agentPrompt.trim()}
            className="px-4 py-2 min-h-[38px] bg-[#f2bd62] hover:bg-[#f7cd81] disabled:opacity-45 text-[#01070a] text-xs font-mono font-semibold whitespace-nowrap cursor-pointer"
          >
            {isAgentBusy ? 'Choreographing...' : 'Apply Direction'}
          </button>
        </form>
      )}

      {agentNote && (
        <div className="px-4 py-2.5 border border-cyan-500/25 bg-[#021216] text-xs font-mono text-cyan-200">
          {agentNote}
        </div>
      )}

      {/* 3-Pane EditorShell: StudioLeftPanels (3) | Preview & Timeline (6) | RightPanelTabs (3) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT RAIL: StudioLeftPanels (Layers & Storyboard) */}
        <aside className="xl:col-span-3 border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
            <span className="text-xs font-mono font-semibold text-amber-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-300" />
              <span>Layers &amp; Tracks</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">{layers.length} layers</span>
          </div>

          <div className="space-y-1.5">
            {layers.map((layer) => {
              const selected = selectedLayerId === layer.id;
              const isHidden = Boolean(hiddenLayerIds[layer.id]);
              return (
                <div
                  key={layer.id}
                  className={`border px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                    selected
                      ? 'border-cyan-400 bg-[#071c26] text-cyan-50'
                      : 'border-cyan-500/15 bg-[#01070a] text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedLayerId(layer.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="font-mono font-medium truncate">{layer.label}</div>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {layer.trackType} · {layer.startFrame}f–{Math.min(layer.endFrame, durationFrames)}f
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={isHidden ? `Show ${layer.label}` : `Hide ${layer.label}`}
                    onClick={() =>
                      setHiddenLayerIds((prev) => ({ ...prev, [layer.id]: !prev[layer.id] }))
                    }
                    className="p-1.5 text-slate-400 hover:text-cyan-200 cursor-pointer"
                  >
                    {isHidden ? <EyeOff className="w-3.5 h-3.5 text-rose-300" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-cyan-500/15 text-[11px] font-mono text-slate-400 space-y-1">
            <div>Tool: {activeTool === 'select' ? 'Inspect clip' : activeTool === 'split' ? 'Click bar to split at playhead' : 'Click bar to trim out-point'}</div>
            <div>Render Queue: {renderQueue.length} artifact{renderQueue.length === 1 ? '' : 's'}</div>
          </div>
        </aside>

        {/* CENTER: Sealed Preview Stage + TimelineToolbar + Multi-Lane NLE Timeline */}
        <div className="xl:col-span-6 space-y-4">
          <div
            ref={stageRef}
            className="relative aspect-video w-full overflow-hidden border border-cyan-500/30 bg-[#01070a] flex flex-col justify-between p-6"
            style={{ filter: filterCss }}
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

            {!svgHidden && (
              <svg
                viewBox="0 0 640 360"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <defs>
                  <linearGradient id="hf-emerald-cyan-studio" x1="0%" y1="0%" x2="100%" y2="0%">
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
                  stroke="url(#hf-emerald-cyan-studio)"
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
            )}

            {/* Safe Area / Portrait Framing Overlay */}
            {safeGuide === 'broadcast' && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
                <div className="absolute inset-[5%] border border-dashed border-amber-300/60" />
                <div className="absolute inset-[10%] border border-dotted border-cyan-300/60" />
              </div>
            )}
            {safeGuide === 'portrait' && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 flex justify-center">
                <div className="h-full aspect-[9/16] border-x border-dashed border-amber-300/80 bg-cyan-400/5" />
              </div>
            )}

            <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-slate-300 tabular-nums">
              <span className="flex items-center gap-1.5 text-amber-300">
                <Film className="w-3.5 h-3.5" />
                <span>{activeScene?.title}</span>
              </span>
              <span>
                30 FPS · RAM {ramPercent}% · {ease}
              </span>
            </div>

            {!typeHidden && (
              <div className="relative z-10 max-w-lg space-y-2 my-auto">
                <h3
                  ref={titleRef}
                  className="font-heraldic text-xl sm:text-2xl font-semibold text-amber-50 tracking-wide text-balance"
                >
                  {headline}
                </h3>
                <p ref={subtitleRef} className="text-xs sm:text-sm text-cyan-200/90 leading-relaxed">
                  {subtitle}
                </p>
              </div>
            )}

            <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>
                Frame {String(currentFrame).padStart(3, '0')} / {durationFrames}
              </span>
              <span>
                {currentTimeSec}s / {totalTimeSec}s ({progressPercent}%)
              </span>
            </div>
          </div>

          {/* TimelineToolbar + Interactive Clip Lanes */}
          <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-0.5 bg-[#01070a] border border-cyan-500/20 p-1">
                  {(
                    [
                      { id: 'select', label: 'Select', icon: MousePointer },
                      { id: 'split', label: 'Split', icon: Scissors },
                      { id: 'trim', label: 'Trim', icon: Sliders }
                    ] as const
                  ).map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => setActiveTool(tool.id)}
                        className={`px-2.5 py-1.5 min-h-[32px] text-[11px] font-mono flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                          activeTool === tool.id
                            ? 'bg-cyan-400/20 text-cyan-100 font-semibold'
                            : 'text-slate-400 hover:text-cyan-100'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{tool.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-label="Reset playhead"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentFrame(0);
                  }}
                  className="p-2 min-h-[34px] min-w-[34px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-slate-300 flex items-center justify-center cursor-pointer"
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
                  className="p-2 min-h-[34px] min-w-[34px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="px-3.5 py-1.5 min-h-[34px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  aria-label="Step forward 1 frame"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentFrame((f) => Math.min(durationFrames, f + 1));
                  }}
                  className="p-2 min-h-[34px] min-w-[34px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={isCompilingMp4}
                onClick={() => void handleCompileMp4()}
                className="px-3.5 py-1.5 min-h-[36px] border border-amber-400/55 bg-[#08161d] hover:bg-[#f2bd62] hover:text-[#01070a] disabled:opacity-55 text-amber-200 text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                <span>{isCompilingMp4 ? `Rendering (${compileProgressPct}%)` : 'Compile MP4'}</span>
              </button>
            </div>

            {compileError && (
              <div className="px-3 py-2 border border-rose-500/40 bg-rose-950/35 text-xs font-mono text-rose-200">
                {compileError}
              </div>
            )}

            <div className="flex items-center gap-3">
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
                className="flex-1 accent-cyan-400 cursor-pointer"
              />
              <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
                <span>Zoom</span>
                <input
                  type="range"
                  aria-label="Timeline horizontal zoom"
                  min={100}
                  max={200}
                  step={25}
                  value={timelineZoom}
                  onChange={(e) => setTimelineZoom(Number(e.target.value))}
                  className="w-16 accent-emerald-400 cursor-pointer"
                />
                <span>{timelineZoom}%</span>
              </label>
            </div>

            <div className="overflow-x-auto border border-cyan-500/15 bg-[#01070a] p-2.5">
              <div className="relative space-y-2" style={{ width: `${timelineZoom}%` }}>
                {/* Ruler ticks */}
                <div className="flex justify-between text-[10px] font-mono text-slate-500 border-b border-cyan-500/15 pb-1 tabular-nums">
                  <span>0f</span>
                  <span>{Math.round(durationFrames * 0.25)}f</span>
                  <span>{Math.round(durationFrames * 0.5)}f</span>
                  <span>{Math.round(durationFrames * 0.75)}f</span>
                  <span>{durationFrames}f</span>
                </div>

                {/* Playhead marker */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-cyan-300 z-10"
                  style={{ left: `${progressPercent}%` }}
                />

                {layers.map((layer) => {
                  const leftPct = Math.min(100, (layer.startFrame / Math.max(1, durationFrames)) * 100);
                  const widthPct = Math.max(
                    8,
                    Math.min(100 - leftPct, ((layer.endFrame - layer.startFrame) / Math.max(1, durationFrames)) * 100)
                  );
                  const isSelected = selectedLayerId === layer.id;
                  const isHidden = Boolean(hiddenLayerIds[layer.id]);
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => handleLayerTimelineAction(layer)}
                      className={`w-full text-left block space-y-0.5 cursor-pointer ${
                        isHidden ? 'opacity-40' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                        <span className={isSelected ? 'text-cyan-200 font-semibold' : ''}>{layer.label}</span>
                        <span>
                          {layer.startFrame}f–{Math.min(layer.endFrame, durationFrames)}f
                        </span>
                      </div>
                      <div className="relative h-3.5 bg-[#041016] border border-cyan-500/15 overflow-hidden">
                        <div
                          className={`absolute top-0 bottom-0 ${isSelected ? 'ring-1 ring-amber-200' : 'opacity-85'}`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: layer.color
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: RightPanelTabs (Properties | Color Grade | frame.md | Queue) */}
        <aside className="xl:col-span-3 border border-cyan-500/20 bg-[#041016] flex flex-col">
          <div className="grid grid-cols-4 border-b border-cyan-500/20 bg-[#01070a]">
            {(
              [
                { id: 'properties', label: 'Props' },
                { id: 'color', label: 'Grade' },
                { id: 'spec', label: 'Spec' },
                { id: 'queue', label: `Queue (${renderQueue.length})` }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className={`py-2.5 px-1.5 text-[11px] font-mono text-center whitespace-nowrap cursor-pointer ${
                  rightTab === tab.id
                    ? 'bg-[#041016] text-emerald-200 font-semibold border-b-2 border-emerald-400'
                    : 'text-slate-400 hover:text-cyan-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4">
            {rightTab === 'properties' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-mono font-semibold text-amber-200">Scene Parameters</h3>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSavePreset}
                    className="px-3 py-1.5 min-h-[34px] border border-emerald-500/40 bg-[#01070a] hover:bg-emerald-500/15 text-emerald-200 text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save'}</span>
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-mono text-slate-400">Kinetic Headline</span>
                  <input
                    type="text"
                    value={headline}
                    onFocus={pushUndoSnapshot}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-mono text-slate-400">Subtitle Copy</span>
                  <textarea
                    rows={2}
                    value={subtitle}
                    onFocus={pushUndoSnapshot}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400 resize-y"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-mono text-slate-400">GSAP Easing</span>
                  <select
                    value={ease}
                    onChange={(e) => {
                      pushUndoSnapshot();
                      setEase(e.target.value as HyperFrameEase);
                    }}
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
                    Duration ({durationFrames}f · {totalTimeSec}s)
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
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </label>
              </>
            )}

            {rightTab === 'color' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-amber-200">
                    FFmpeg Color Grade (eq)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      pushUndoSnapshot();
                      setColorGrade(DEFAULT_GRADE);
                    }}
                    className="text-[11px] font-mono text-cyan-300 hover:text-cyan-100 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    Contrast: {colorGrade.contrast.toFixed(2)}
                  </span>
                  <input
                    type="range"
                    min={0.7}
                    max={1.5}
                    step={0.02}
                    value={colorGrade.contrast}
                    onChange={(e) =>
                      setColorGrade((g) => ({ ...g, contrast: Number(e.target.value) }))
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    Saturation: {colorGrade.saturation.toFixed(2)}
                  </span>
                  <input
                    type="range"
                    min={0.3}
                    max={1.8}
                    step={0.02}
                    value={colorGrade.saturation}
                    onChange={(e) =>
                      setColorGrade((g) => ({ ...g, saturation: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-400 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    Brightness: {colorGrade.brightness >= 0 ? '+' : ''}
                    {colorGrade.brightness.toFixed(2)}
                  </span>
                  <input
                    type="range"
                    min={-0.2}
                    max={0.2}
                    step={0.01}
                    value={colorGrade.brightness}
                    onChange={(e) =>
                      setColorGrade((g) => ({ ...g, brightness: Number(e.target.value) }))
                    }
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </label>

                <div className="p-2.5 bg-[#01070a] border border-cyan-500/15 text-[11px] font-mono text-slate-400">
                  Live preview filter syncs directly to FFmpeg <code className="text-cyan-300">-vf eq=</code> during MP4 compilation.
                </div>
              </div>
            )}

            {rightTab === 'spec' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-cyan-300">frame.md Specification</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopySpec}
                      className="px-2.5 py-1 min-h-[32px] border border-cyan-500/25 bg-[#01070a] hover:border-cyan-400 text-[11px] font-mono text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedSpec ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedSpec ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadFrameMd}
                      className="px-2.5 py-1 min-h-[32px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-[11px] font-mono font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export</span>
                    </button>
                  </div>
                </div>
                <pre className="p-3 bg-[#01070a] border border-cyan-500/15 text-[11px] font-mono text-emerald-100 leading-relaxed overflow-x-auto max-h-[310px]">
                  {frameMdSpec}
                </pre>
              </div>
            )}

            {rightTab === 'queue' && (
              <div className="space-y-3">
                {latestCompiled ? (
                  <div className="space-y-3">
                    <div className="text-xs font-mono text-emerald-200 tabular-nums">
                      Latest · {Math.round(latestCompiled.bytes / 1024)} KB ·{' '}
                      {latestCompiled.probe?.durationSec ?? 0}s @ {latestCompiled.probe?.fps ?? 30}fps
                    </div>
                    <video
                      src={latestCompiled.url}
                      controls
                      playsInline
                      className="w-full aspect-video border border-cyan-500/25 bg-[#01070a]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={latestCompiled.url}
                        download={latestCompiled.filename}
                        className="flex-1 px-3 py-2 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download MP4</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onSendToFfmpeg(latestCompiled.id)}
                        className="flex-1 px-3 py-2 min-h-[36px] border border-cyan-400/50 bg-[#01070a] hover:border-cyan-300 text-xs font-mono text-cyan-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        <span>FFmpeg Skill</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 border border-cyan-500/15 bg-[#01070a] text-center space-y-1.5">
                    <Film className="w-6 h-6 text-cyan-400/70 mx-auto" />
                    <div className="text-xs font-mono text-slate-300">No MP4 renders in queue</div>
                    <p className="text-[11px] text-slate-500">
                      Click Compile MP4 on the timeline toolbar to synthesize a 30fps H.264 clip.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
