import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Eye,
  Layers,
  Play,
  ScanSearch,
  Sparkles,
  Terminal,
  Upload
} from 'lucide-react';
import { useCamelotRuntime } from '../../runtime/CamelotRuntimeContext';
import { audioEngine } from '../../utils/audioEngine';
import type { RealmLaunchRequest } from '../cinematic/WorldTreeCinematicHub';
import { MemoryAtlasCanvas, type AtlasProjection } from './magnitude/MemoryAtlasCanvas';

interface DomStratumSummary {
  id: string;
  controlCount: number;
  heightPx: number;
}

interface DomAuditMetrics {
  viewportWidth: number;
  viewportHeight: number;
  horizontalOverflowPx: number;
  strataDetected: string[];
  strataBreakdown: DomStratumSummary[];
  visibleHeadings: string[];
  totalInteractiveButtons: number;
  undersizedTargets: number;
  totalImages: number;
  brokenImages: number;
  capturedAt: string;
}

interface MagnitudeAssertion {
  name: string;
  passed: boolean;
  evidence: string;
}

interface MagnitudeAnalysisResult {
  summary: string;
  extractedState: {
    activeSurface: string;
    primaryAction: string;
    interactiveControlsDetected: number;
    layoutPosture: string;
  };
  assertions: MagnitudeAssertion[];
  nextRecommendations: string[];
}

interface ArtifactSummaryItem {
  id: string;
  title: string;
  bytes: number;
  operation: string;
}

interface MagnitudeInspectorPanelProps {
  onNavigateRealm: (req: RealmLaunchRequest) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

function collectLiveDomAudit(): DomAuditMetrics {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const overflow = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));

  const strataEls = Array.from(document.querySelectorAll<HTMLElement>('[data-stratum]'));
  const strataDetected = strataEls.map((el) => el.dataset.stratum || '').filter(Boolean);
  const strataBreakdown: DomStratumSummary[] = strataEls
    .filter((el) => el.dataset.stratum)
    .map((el) => ({
      id: el.dataset.stratum || 'unknown',
      controlCount: el.querySelectorAll('button, a[href], input, select, textarea').length,
      heightPx: Math.round(el.getBoundingClientRect().height)
    }));

  const headings = Array.from(document.querySelectorAll<HTMLElement>('h1, h2, h3'))
    .slice(0, 12)
    .map((h) => h.textContent?.trim() || '')
    .filter(Boolean);

  const buttons = Array.from(document.querySelectorAll<HTMLElement>('button, a[href]'));
  let undersized = 0;
  let visibleCount = 0;
  for (const btn of buttons) {
    const rect = btn.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    visibleCount += 1;
    if (rect.height < 34) {
      undersized += 1;
    }
  }

  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('img'));
  const broken = imgs.filter((img) => img.complete && img.naturalWidth === 0).length;

  return {
    viewportWidth: vw,
    viewportHeight: vh,
    horizontalOverflowPx: overflow,
    strataDetected,
    strataBreakdown,
    visibleHeadings: headings,
    totalInteractiveButtons: visibleCount,
    undersizedTargets: undersized,
    totalImages: imgs.length,
    brokenImages: broken,
    capturedAt: new Date().toISOString()
  };
}

export const MagnitudeInspectorPanel: React.FC<MagnitudeInspectorPanelProps> = ({
  onNavigateRealm,
  onTriggerReward
}) => {
  const runtime = useCamelotRuntime();
  const [viewMode, setViewMode] = useState<'qa' | 'atlas' | 'memory'>('qa');
  const [objective, setObjective] = useState<string>(
    'Verify layout integrity across World Tree & Throne Room, touch-target compliance, zero horizontal overflow, and media readiness.'
  );
  const [targetRealm, setTargetRealm] = useState<string>('Full 6-Stratum Parallax Architecture');
  const [screenshotBase64, setScreenshotBase64] = useState<string>('');
  const [screenshotName, setScreenshotName] = useState<string>('');
  const [domAudit, setDomAudit] = useState<DomAuditMetrics | null>(() =>
    typeof window !== 'undefined' ? collectLiveDomAudit() : null
  );
  const [artifacts, setArtifacts] = useState<ArtifactSummaryItem[]>([]);
  const [copiedHarness, setCopiedHarness] = useState<boolean>(false);
  const [actLog, setActLog] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<MagnitudeAnalysisResult | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/media/ffmpeg/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.artifacts)) {
          setArtifacts(d.artifacts as ArtifactSummaryItem[]);
        }
      })
      .catch(() => undefined);
  }, []);

  const webGpuSupported =
    typeof navigator !== 'undefined' && 'gpu' in navigator;

  const harnessCommand =
    typeof window !== 'undefined'
      ? `npx magnitude --url ${window.location.origin}`
      : 'npx magnitude --url http://localhost:3000';

  const handleCopyHarness = () => {
    void navigator.clipboard?.writeText(harnessCommand);
    setCopiedHarness(true);
    setTimeout(() => setCopiedHarness(false), 1800);
  };

  const atlasProjections = useMemo<AtlasProjection[]>(() => {
    const processChildren =
      runtime.processes.length > 0
        ? runtime.processes.map((proc) => ({
            id: `proc-${proc.pid}`,
            label: proc.name,
            weight: Math.max(12, proc.ramMB),
            metricText: `${proc.ramMB} MB · ${proc.cpu.toFixed(1)}% CPU`,
            detailLines: [`PID ${proc.pid}`, `cgroup ${proc.cgroup}`, `state ${proc.status}`],
            color: '#22d3ee'
          }))
        : [
            {
              id: 'proc-host',
              label: runtime.cloudBrain?.host.hostname || 'vps-gateway',
              weight: Math.max(64, runtime.cloudBrain?.host.ramUsedMB || 512),
              metricText: `${runtime.cloudBrain?.host.ramUsedMB || 0} MB active`,
              detailLines: ['Live host process table'],
              color: '#22d3ee'
            }
          ];

    const strataChildren =
      domAudit && domAudit.strataBreakdown.length > 0
        ? domAudit.strataBreakdown.map((st) => ({
            id: `stratum-${st.id}`,
            label: st.id,
            weight: Math.max(8, st.controlCount * 10),
            metricText: `${st.controlCount} controls · ${st.heightPx}px`,
            detailLines: [`DOM [data-stratum="${st.id}"]`, `Rendered height ${st.heightPx}px`],
            color: '#34d399'
          }))
        : [
            {
              id: 'stratum-none',
              label: 'DOM Strata',
              weight: 20,
              metricText: 'Inspecting mounted sections',
              detailLines: ['Refresh DOM geometry snapshot'],
              color: '#34d399'
            }
          ];

    const mediaChildren =
      artifacts.length > 0
        ? artifacts.map((art) => ({
            id: `art-${art.id}`,
            label: art.title,
            weight: Math.max(10, Math.round(art.bytes / 1024)),
            metricText: `${Math.round(art.bytes / 1024)} KB · ${art.operation}`,
            detailLines: [`Artifact ID ${art.id}`],
            color: '#f2bd62'
          }))
        : [
            {
              id: 'art-idle',
              label: 'No Compiled Clips',
              weight: 18,
              metricText: '0 KB buffered',
              detailLines: ['Compile HyperFrames MP4 or run FFmpeg Skill to populate'],
              color: '#f2bd62'
            }
          ];

    return [
      {
        id: 'vps-processes',
        name: 'VPS Process Slab',
        summary: `${runtime.processes.length} active processes · ${runtime.cloudBrain?.host.ramUsedMB ?? 0} / ${runtime.cloudBrain?.host.ramCapMB ?? 8192} MB`,
        accent: '#22d3ee',
        children: processChildren
      },
      {
        id: 'world-tree-dom',
        name: 'World Tree DOM Projections',
        summary: `${domAudit?.strataBreakdown.length ?? 0} strata · ${domAudit?.totalInteractiveButtons ?? 0} interactive targets`,
        accent: '#34d399',
        children: strataChildren
      },
      {
        id: 'media-buffers',
        name: 'Media Forge Artifacts',
        summary: `${artifacts.length} verified outputs`,
        accent: '#f2bd62',
        children: mediaChildren
      }
    ];
  }, [artifacts, domAudit, runtime.cloudBrain?.host, runtime.processes]);

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('Please choose a PNG/JPG screenshot under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshotBase64(reader.result);
        setScreenshotName(file.name);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunAudit = async (runWalkthrough: boolean) => {
    if (isRunning) return;
    audioEngine.playClick();
    setIsRunning(true);
    setErrorMsg(null);
    setActLog([]);
    setViewMode('qa');

    try {
      if (runWalkthrough) {
        const steps: Array<{ label: string; req: RealmLaunchRequest }> = [
          { label: 'act -> World Tree Summit (+4500m)', req: { realm: 'hub' } },
          { label: 'act -> Throne Room Council (+3600m)', req: { realm: 'throne' } },
          { label: 'act -> 3D Stage & Media Forge (+0000m)', req: { realm: 'stage', subTab: 'webgpu' } }
        ];
        for (const s of steps) {
          setActLog((prev) => [...prev, s.label]);
          onNavigateRealm(s.req);
          await new Promise((r) => window.setTimeout(r, 550));
        }
      }

      setActLog((prev) => [...prev, 'extract -> Collecting live DOM bounding boxes & image states']);
      const freshMetrics = collectLiveDomAudit();
      setDomAudit(freshMetrics);

      setActLog((prev) => [...prev, 'verify -> Running Magnitude Vision/Schema analysis via Gemini']);
      const res = await fetch('/api/media/magnitude/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRealm,
          objective,
          auditReport: freshMetrics,
          screenshotBase64: screenshotBase64 || undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.result) {
        throw new Error(data.error || 'Magnitude analysis failed.');
      }

      setAnalysis(data.result as MagnitudeAnalysisResult);
      setActLog((prev) => [...prev, `complete -> Verified in ${data.elapsedMs}ms`]);
      onTriggerReward('Completed Magnitude Act -> Extract -> Verify QA pass', 45);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Magnitude audit failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const host = runtime.cloudBrain?.host;
  const ramPct = host ? Math.round((host.ramUsedMB / Math.max(1, host.ramCapMB)) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Machine Summary & Harness Connection Header (Magnitude Desktop / Web Dashboard) */}
      <div className="border border-cyan-500/20 bg-[#041016] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-mono text-amber-300">
              Magnitude Browser Harness &amp; ACN Memory Dashboard
            </div>
            <div className="text-xs text-slate-300">
              Inspect live DOM geometry, explore spatial memory projections, and verify visual assertions via Gemini.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#01070a] border border-cyan-500/20 p-1">
              {(
                [
                  { id: 'qa', label: 'Act & Vision QA', icon: ScanSearch },
                  { id: 'atlas', label: 'ACN Memory Atlas', icon: Layers },
                  { id: 'memory', label: 'Memory Breakdown', icon: Cpu }
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      audioEngine.playClick();
                      if (tab.id === 'atlas') setDomAudit(collectLiveDomAudit());
                      setViewMode(tab.id);
                    }}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-mono flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      viewMode === tab.id
                        ? 'bg-[#f2bd62] text-[#01070a] font-semibold'
                        : 'text-slate-300 hover:text-amber-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4-Card Machine Summary + Harness Command */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-cyan-500/15 text-xs font-mono tabular-nums">
          <div className="bg-[#01070a] border border-cyan-500/15 p-3 space-y-1">
            <span className="text-[11px] text-slate-500 block">Host Memory (8GB Cap)</span>
            <span className="text-cyan-200 font-semibold">
              {host ? `${host.ramUsedMB} / ${host.ramCapMB} MB (${ramPct}%)` : 'Connecting...'}
            </span>
          </div>
          <div className="bg-[#01070a] border border-cyan-500/15 p-3 space-y-1">
            <span className="text-[11px] text-slate-500 block">CPU &amp; Processes</span>
            <span className="text-emerald-200 font-semibold">
              {host ? `${host.cpuUsagePercent.toFixed(1)}% · ${runtime.processes.length} procs` : 'Polling...'}
            </span>
          </div>
          <div className="bg-[#01070a] border border-cyan-500/15 p-3 space-y-1">
            <span className="text-[11px] text-slate-500 block">Graphics &amp; Stream</span>
            <span className="text-amber-200 font-semibold">
              {webGpuSupported ? 'WebGPU' : 'WebGL2'} · {runtime.connectionState}
            </span>
          </div>
          <div className="bg-[#01070a] border border-cyan-500/15 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] text-slate-500 block">CLI Harness</span>
              <span className="text-slate-200 truncate block">{harnessCommand}</span>
            </div>
            <button
              type="button"
              aria-label="Copy Magnitude harness command"
              onClick={handleCopyHarness}
              className="p-2 min-h-[32px] min-w-[32px] border border-cyan-500/25 hover:border-cyan-400 text-cyan-200 flex items-center justify-center shrink-0 cursor-pointer"
            >
              {copiedHarness ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 border border-rose-500/40 bg-rose-950/35 text-xs font-mono text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      {viewMode === 'atlas' && (
        <MemoryAtlasCanvas
          projections={atlasProjections}
          onInspectNode={(projName, leaf) => {
            if (leaf) {
              setActLog((prev) => [
                ...prev.slice(-7),
                `atlas -> Inspected ${projName} / ${leaf.label} (${leaf.metricText})`
              ]);
            }
          }}
        />
      )}

      {viewMode === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-50 flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-300" />
                <span>Live VPS Process Breakdown</span>
              </h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {runtime.processes.length} cgroup slabs
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-cyan-500/20 text-[11px] text-slate-400">
                    <th className="py-2 pr-3">Process</th>
                    <th className="py-2 pr-3">CGroup</th>
                    <th className="py-2 pr-3 text-right">CPU</th>
                    <th className="py-2 text-right">Memory</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-500/10">
                  {runtime.processes.map((proc) => (
                    <tr key={proc.pid} className="hover:bg-[#081a24]">
                      <td className="py-2 pr-3 text-cyan-100">{proc.name}</td>
                      <td className="py-2 pr-3 text-slate-400">{proc.cgroup}</td>
                      <td className="py-2 pr-3 text-right text-amber-200">{proc.cpu.toFixed(1)}%</td>
                      <td className="py-2 text-right text-emerald-200">{proc.ramMB} MB</td>
                    </tr>
                  ))}
                  {runtime.processes.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-slate-500">
                        Waiting for diagnostics telemetry from /api/vps/diagnostics...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-50 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-300" />
                <span>Mounted DOM Strata Surface</span>
              </h3>
              <button
                type="button"
                onClick={() => setDomAudit(collectLiveDomAudit())}
                className="text-xs font-mono text-cyan-300 hover:text-cyan-100 cursor-pointer"
              >
                Measure DOM
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-cyan-500/20 text-[11px] text-slate-400">
                    <th className="py-2 pr-3">Stratum</th>
                    <th className="py-2 pr-3 text-right">Controls</th>
                    <th className="py-2 text-right">Rendered Height</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-500/10">
                  {(domAudit?.strataBreakdown || []).map((st) => (
                    <tr key={st.id} className="hover:bg-[#081a24]">
                      <td className="py-2 pr-3 text-amber-200">{st.id}</td>
                      <td className="py-2 pr-3 text-right text-cyan-200">{st.controlCount}</td>
                      <td className="py-2 text-right text-emerald-200">{st.heightPx} px</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'qa' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Objective, Optional Visual Capture & Live DOM Telemetry */}
          <div className="lg:col-span-5 space-y-5">
            <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-amber-50">Agent Contract &amp; Visual Input</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => void handleRunAudit(false)}
                    className="px-3 py-1.5 min-h-[34px] border border-cyan-400/50 bg-[#01070a] hover:bg-cyan-400/15 disabled:opacity-50 text-xs font-mono font-semibold text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ScanSearch className="w-3.5 h-3.5" />
                    <span>{isRunning ? 'Analyzing...' : 'Verify DOM'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => void handleRunAudit(true)}
                    className="px-3 py-1.5 min-h-[34px] bg-[#f2bd62] hover:bg-[#f7cd81] disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Act</span>
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-mono text-slate-400">Target Surface</span>
                <input
                  type="text"
                  value={targetRealm}
                  onChange={(e) => setTargetRealm(e.target.value)}
                  className="w-full px-3 py-2 min-h-[38px] bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-mono text-slate-400">Verification Objective</span>
                <textarea
                  rows={3}
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  className="w-full px-3 py-2 bg-[#01070a] border border-cyan-500/25 text-xs text-cyan-50 focus:outline-none focus:border-cyan-400 resize-y"
                />
              </label>

              <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[42px] border border-dashed border-cyan-500/35 bg-[#01070a] hover:border-cyan-400 text-xs font-mono text-cyan-200 cursor-pointer">
                <span className="inline-flex items-center gap-2 truncate">
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {screenshotName ? `Screenshot: ${screenshotName}` : 'Attach UI Screenshot for Multimodal Vision QA (Optional)'}
                  </span>
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleScreenshotUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {domAudit && (
              <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-amber-50">Live DOM Geometry Snapshot</h3>
                  <button
                    type="button"
                    onClick={() => setDomAudit(collectLiveDomAudit())}
                    className="text-[11px] font-mono text-cyan-300 hover:text-cyan-100 cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 block">Viewport</span>
                    <span className="text-cyan-200">
                      {domAudit.viewportWidth} × {domAudit.viewportHeight}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Horizontal Overflow</span>
                    <span className={domAudit.horizontalOverflowPx === 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      {domAudit.horizontalOverflowPx} px
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Interactive Controls</span>
                    <span className="text-amber-200">
                      {domAudit.totalInteractiveButtons} ({domAudit.undersizedTargets} under 34px)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Media Assets</span>
                    <span className={domAudit.brokenImages === 0 ? 'text-emerald-300' : 'text-rose-300'}>
                      {domAudit.totalImages} loaded · {domAudit.brokenImages} broken
                    </span>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-slate-400 pt-1 border-t border-cyan-500/15">
                  Mounted Strata: {domAudit.strataDetected.join(' → ') || 'none'}
                </div>
              </div>
            )}

            {actLog.length > 0 && (
              <div className="border border-cyan-500/20 bg-[#01070a] p-4 space-y-1.5">
                <div className="text-xs font-mono text-amber-300">Agent Execution Trace</div>
                {actLog.map((line, i) => (
                  <div key={`${line}-${i}`} className="text-[11px] font-mono text-emerald-200">
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Magnitude Extract + Verify Results */}
          <div className="lg:col-span-7 space-y-5">
            {analysis ? (
              <div className="border border-cyan-500/25 bg-[#041016] p-5 space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Structured Extract &amp; Verify Verdict</span>
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed">{analysis.summary}</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-[#01070a] border border-cyan-500/15 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Surface</span>
                    <span className="text-cyan-200">{analysis.extractedState.activeSurface}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Primary CTA</span>
                    <span className="text-amber-200">{analysis.extractedState.primaryAction}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Controls</span>
                    <span className="text-emerald-200">{analysis.extractedState.interactiveControlsDetected}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Posture</span>
                    <span className="text-slate-200">{analysis.extractedState.layoutPosture}</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-mono text-cyan-300">Assertions</div>
                  {analysis.assertions.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className={`p-3 border flex items-start gap-2.5 text-xs ${
                        item.passed
                          ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-100'
                          : 'border-amber-400/35 bg-amber-950/25 text-amber-100'
                      }`}
                    >
                      {item.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-0.5">
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-slate-300 text-[11px]">{item.evidence}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {analysis.nextRecommendations.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-cyan-500/15">
                    <div className="text-xs font-mono text-amber-300">Recommended Refinements</div>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-slate-300">
                      {analysis.nextRecommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="border border-cyan-500/20 bg-[#041016] p-8 text-center space-y-2.5">
                <Eye className="w-8 h-8 text-amber-300/75 mx-auto" />
                <div className="text-sm font-medium text-amber-50">
                  Magnitude Visual &amp; DOM Verification Ready
                </div>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Click <strong>Verify DOM</strong> for an instant live layout audit, switch to <strong>ACN Memory Atlas</strong> to inspect spatial projections, or click <strong>Run Act</strong> to walk across World Tree strata.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
