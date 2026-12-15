import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Play,
  ScanSearch,
  Sparkles,
  Upload
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';
import type { RealmLaunchRequest } from '../cinematic/WorldTreeCinematicHub';

interface DomAuditMetrics {
  viewportWidth: number;
  viewportHeight: number;
  horizontalOverflowPx: number;
  strataDetected: string[];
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

interface MagnitudeInspectorPanelProps {
  onNavigateRealm: (req: RealmLaunchRequest) => void;
  onTriggerReward: (label: string, xpDelta: number) => void;
}

function collectLiveDomAudit(): DomAuditMetrics {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const overflow = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));

  const strataEls = Array.from(document.querySelectorAll<HTMLElement>('[data-stratum]'));
  const strataDetected = strataEls
    .map((el) => el.dataset.stratum || '')
    .filter(Boolean);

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
  const [objective, setObjective] = useState<string>(
    'Verify layout integrity across World Tree & Throne Room, touch-target compliance, zero horizontal overflow, and media readiness.'
  );
  const [targetRealm, setTargetRealm] = useState<string>('Full 6-Stratum Parallax Architecture');
  const [screenshotBase64, setScreenshotBase64] = useState<string>('');
  const [screenshotName, setScreenshotName] = useState<string>('');
  const [domAudit, setDomAudit] = useState<DomAuditMetrics | null>(() =>
    typeof window !== 'undefined' ? collectLiveDomAudit() : null
  );
  const [actLog, setActLog] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<MagnitudeAnalysisResult | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  return (
    <div className="space-y-6">
      <div className="border border-cyan-500/20 bg-[#041016] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-mono text-amber-300">
            Magnitude Browser Agent · Act → Extract → Verify
          </div>
          <div className="text-xs text-slate-300">
            Executes real stratum navigation macros, inspects live DOM layout &amp; touch geometry, and verifies visual UX assertions via Gemini.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void handleRunAudit(false)}
            className="px-3.5 py-2 min-h-[38px] border border-cyan-400/50 bg-[#01070a] hover:bg-cyan-400/15 disabled:opacity-50 text-xs font-mono font-semibold text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            <span>{isRunning ? 'Analyzing...' : 'Extract & Verify DOM'}</span>
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void handleRunAudit(true)}
            className="px-4 py-2 min-h-[38px] bg-[#f2bd62] hover:bg-[#f7cd81] disabled:opacity-50 text-[#01070a] text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isRunning ? 'Running Agent...' : 'Run Act Macro + Verify'}</span>
          </button>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Objective, Optional Visual Capture & Live DOM Telemetry */}
        <div className="lg:col-span-5 space-y-5">
          <div className="border border-cyan-500/20 bg-[#041016] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-amber-50">Agent Contract &amp; Visual Input</h3>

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
                Click <strong>Extract &amp; Verify DOM</strong> for an instant live layout audit or <strong>Run Act Macro + Verify</strong> to walk across the World Tree, Throne Room, and 3D Stage strata automatically.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
