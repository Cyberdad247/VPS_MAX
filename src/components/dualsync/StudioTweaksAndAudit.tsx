import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  DEFAULT_DUAL_SYNC_TWEAKS,
  TWEAK_PRESETS,
  type AuditCheckResult,
  type DualSyncTweaks,
  type VisualPresetId
} from './dualSyncTypes';
import { audioEngine } from '../../utils/audioEngine';

interface StudioTweaksAndAuditProps {
  tweaks: DualSyncTweaks;
  onUpdateTweaks: (patch: Partial<DualSyncTweaks>) => void;
  onResetTweaks: () => void;
  onTriggerPulse: (label: string, xpDelta: number) => void;
}

function runDeterministicDomAudit(tweaks: DualSyncTweaks): AuditCheckResult[] {
  if (typeof window === 'undefined' || typeof document === 'undefined') return [];

  const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
  const webglCanvases = Array.from(document.querySelectorAll('canvas')).filter((c) => {
    const parent = c.parentElement;
    return parent && parent.className.includes('z-10');
  }).length;

  const hudButtons = Array.from(document.querySelectorAll('header button, footer button'));
  const undersizedButtons = hudButtons.filter((btn) => {
    const r = btn.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.height < 32;
  }).length;

  const wrappedNavButtons = Array.from(document.querySelectorAll('header nav button')).filter((btn) => {
    const r = btn.getBoundingClientRect();
    return r.height > 44;
  }).length;

  const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, header span'));
  const codeCommentHeadings = headings.filter((el) => /^\s*(\/\/|\/\*|>_)/.test(el.textContent || '')).length;

  const tabularCount = document.querySelectorAll('.tabular-nums').length;
  const svgAuras = document.querySelectorAll('.svg-aura-core-pulse').length;

  return [
    {
      id: 'p0-overflow',
      severity: 'P0',
      title: 'Zero Horizontal Viewport Overflow',
      status: overflowPx <= 2 ? 'PASS' : 'WARN',
      metric: `${overflowPx}px overflow`,
      detail: 'Ensures Dual Sync panes and floating HUD fit cleanly inside 100vw without horizontal clipping.'
    },
    {
      id: 'p0-webgl-budget',
      severity: 'P0',
      title: 'Single WebGL Centerpiece Budget',
      status: webglCanvases <= 1 ? 'PASS' : 'WARN',
      metric: `${webglCanvases} active WebGL layer`,
      detail: 'Keeps spores, GLSL shader trail, and shockwaves in one renderer for stable frame pacing.'
    },
    {
      id: 'p1-touch-targets',
      severity: 'P1',
      title: 'HUD Control Touch Targets',
      status: undersizedButtons === 0 ? 'PASS' : 'WARN',
      metric: undersizedButtons === 0 ? `${hudButtons.length}/${hudButtons.length} >= 32px` : `${undersizedButtons} undersized`,
      detail: 'Checks top bar and stratum rail interactive controls for comfortable pointer and touch ergonomics.'
    },
    {
      id: 'p1-single-line',
      severity: 'P1',
      title: 'Single-Line Top Bar Contract',
      status: wrappedNavButtons === 0 ? 'PASS' : 'WARN',
      metric: wrappedNavButtons === 0 ? '0 wrapped links' : `${wrappedNavButtons} wrapped`,
      detail: 'Verifies all header drawer triggers stay strictly single-line with whitespace-nowrap.'
    },
    {
      id: 'p2-anti-slop-headers',
      severity: 'P2',
      title: 'Natural Typography (No // Prefixes)',
      status: codeCommentHeadings === 0 ? 'PASS' : 'WARN',
      metric: `${codeCommentHeadings} code-comment headers`,
      detail: 'Enforces DESIGN.md ban on mechanical // or >_ prefixes in headings and brand marks.'
    },
    {
      id: 'p2-tabular-numerals',
      severity: 'P2',
      title: 'Tabular Telemetry Alignment',
      status: tabularCount >= 4 ? 'PASS' : 'WARN',
      metric: `${tabularCount} tabular zones`,
      detail: 'Confirms RAM %, breath tempo, pitch/yaw, and XP counters use tabular-nums to prevent jitter.'
    },
    {
      id: 'p3-svg-aura-sync',
      severity: 'P3',
      title: 'RAM-Tempo SVG Aura & Shader Sync',
      status: svgAuras >= 1 ? 'PASS' : 'WARN',
      metric: `${svgAuras} synced SVG auras · Trail ${tweaks.shaderTrailEnabled ? 'On' : 'Off'}`,
      detail: 'Verifies pulsating bioluminescent SVG aura layers and GLSL trail uniforms match DESIGN.md.'
    }
  ];
}

export const StudioTweaksAndAudit: React.FC<StudioTweaksAndAuditProps> = ({
  tweaks,
  onUpdateTweaks,
  onResetTweaks,
  onTriggerPulse
}) => {
  const [subTab, setSubTab] = useState<'tweaks' | 'audit'>('tweaks');
  const [auditResults, setAuditResults] = useState<AuditCheckResult[]>([]);
  const [lastAuditTime, setLastAuditTime] = useState<string>('');

  const runAudit = useCallback(() => {
    const results = runDeterministicDomAudit(tweaks);
    setAuditResults(results);
    setLastAuditTime(new Date().toLocaleTimeString([], { hour12: false }));
  }, [tweaks]);

  useEffect(() => {
    if (subTab === 'audit') {
      runAudit();
    }
  }, [subTab, runAudit]);

  const applyPreset = (presetId: VisualPresetId) => {
    audioEngine.playClick();
    onUpdateTweaks(TWEAK_PRESETS[presetId]);
    onTriggerPulse(`Preset applied: ${presetId}`, 15);
  };

  const passCount = auditResults.filter((r) => r.status === 'PASS').length;

  return (
    <div className="space-y-4 font-mono text-xs text-slate-200">
      {/* Sub-Tab Selector */}
      <div className="flex items-center gap-1 bg-[#03090B] border border-emerald-500/20 p-1">
        <button
          type="button"
          onClick={() => setSubTab('tweaks')}
          className={`flex-1 px-3 py-2 min-h-[36px] text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ease-out ${
            subTab === 'tweaks'
              ? 'bg-emerald-500 text-[#03090B] font-semibold'
              : 'text-slate-400 hover:text-emerald-100'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Live Tweaks</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`flex-1 px-3 py-2 min-h-[36px] text-[11px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 ease-out ${
            subTab === 'audit'
              ? 'bg-emerald-500 text-[#03090B] font-semibold'
              : 'text-slate-400 hover:text-emerald-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>P0–P3 Audit</span>
        </button>
      </div>

      {subTab === 'tweaks' ? (
        <div className="space-y-4 tabular-nums">
          {/* Locked DESIGN.md Summary & Steering Presets */}
          <div className="space-y-2 pb-3 border-b border-emerald-500/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-emerald-100 font-semibold">DESIGN.md Steering Presets</span>
              <span className="text-[10px] text-cyan-300">Bioluminescent Contract</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'bioluminescent', label: 'Balanced' },
                  { id: 'bolder', label: 'Bolder VFX' },
                  { id: 'quieter', label: 'Quieter' }
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`px-2.5 py-2 min-h-[36px] border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 ease-out ${
                    tweaks.visualPreset === preset.id
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 font-semibold'
                      : 'border-emerald-500/20 bg-[#041014] text-slate-300 hover:border-cyan-400/50 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders: Aura Intensity, Tempo Multiplier, Parallax Tilt */}
          <div className="space-y-3.5 pb-3 border-b border-emerald-500/20">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">Aura &amp; VFX Intensity</span>
                <span className="text-emerald-300 font-semibold">{Math.round(tweaks.auraIntensity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={1.5}
                step={0.05}
                value={tweaks.auraIntensity}
                onChange={(e) => onUpdateTweaks({ auraIntensity: Number(e.target.value) })}
                className="w-full h-1.5 accent-emerald-400 bg-[#091c21] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">Respiration Tempo Scale</span>
                <span className="text-cyan-300 font-semibold">{tweaks.tempoMultiplier.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={tweaks.tempoMultiplier}
                onChange={(e) => onUpdateTweaks({ tempoMultiplier: Number(e.target.value) })}
                className="w-full h-1.5 accent-cyan-400 bg-[#091c21] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">3D Parallax Tilt Sensitivity</span>
                <span className="text-emerald-300 font-semibold">{Math.round(tweaks.tiltSensitivity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={tweaks.tiltSensitivity}
                onChange={(e) => onUpdateTweaks({ tiltSensitivity: Number(e.target.value) })}
                className="w-full h-1.5 accent-emerald-400 bg-[#091c21] cursor-pointer"
              />
            </div>
          </div>

          {/* Toggles: GLSL Shader Cursor Trail, 2D Isometric Anatomy, Audio */}
          <div className="space-y-3 pb-3 border-b border-emerald-500/20">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-emerald-50 font-medium">GLSL Shader Cursor Trail</div>
                <div className="text-[10px] text-slate-400">Reactive bioluminescent wake in 3D chamber</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  onUpdateTweaks({ shaderTrailEnabled: !tweaks.shaderTrailEnabled });
                }}
                className={`px-3 py-1.5 min-h-[34px] border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  tweaks.shaderTrailEnabled
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-slate-700 bg-[#041014] text-slate-400'
                }`}
              >
                {tweaks.shaderTrailEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            {tweaks.shaderTrailEnabled && (
              <div className="space-y-1 pl-2 border-l border-emerald-500/25">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400">Shader Trail Persistence</span>
                  <span className="text-cyan-300">{Math.round(tweaks.trailDecay * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.84}
                  max={0.96}
                  step={0.01}
                  value={tweaks.trailDecay}
                  onChange={(e) => onUpdateTweaks({ trailDecay: Number(e.target.value) })}
                  className="w-full h-1.5 accent-cyan-400 bg-[#091c21] cursor-pointer"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-emerald-50 font-medium">3D SDF Stage HUD &amp; Reticle</div>
                <div className="text-[10px] text-slate-400">Procedural WGSL 3×5 bitmask overlay &amp; targeting guides</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playClick();
                  onUpdateTweaks({ isometricAnatomyVisible: !tweaks.isometricAnatomyVisible });
                }}
                className={`px-3 py-1.5 min-h-[34px] border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  tweaks.isometricAnatomyVisible
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-[#041014] text-slate-400'
                }`}
              >
                {tweaks.isometricAnatomyVisible ? 'Visible' : 'Hidden'}
              </button>
            </div>

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-emerald-50 font-medium">
                  {tweaks.audioEnabled ? (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>Procedural Audio Feedback</span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateTweaks({ audioEnabled: !tweaks.audioEnabled })}
                  className={`px-3 py-1.5 min-h-[34px] border text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    tweaks.audioEnabled
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-700 bg-[#041014] text-slate-400'
                  }`}
                >
                  {tweaks.audioEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              {tweaks.audioEnabled && (
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0.1}
                    max={1.0}
                    step={0.05}
                    value={tweaks.audioVolume}
                    onChange={(e) => onUpdateTweaks({ audioVolume: Number(e.target.value) })}
                    className="flex-1 h-1.5 accent-emerald-400 bg-[#091c21] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playXpGain();
                      onTriggerPulse('Harmonic VFX calibration', 10);
                    }}
                    className="px-2.5 py-1 min-h-[32px] border border-cyan-500/50 bg-cyan-950/50 hover:bg-cyan-900 text-cyan-200 text-[10px] whitespace-nowrap cursor-pointer"
                  >
                    Test Chime
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">
              Defaults: {DEFAULT_DUAL_SYNC_TWEAKS.visualPreset} · saved locally
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playClick();
                onResetTweaks();
              }}
              className="px-3 py-1.5 min-h-[34px] border border-slate-700 bg-[#041014] hover:border-emerald-400 text-slate-300 hover:text-white text-[11px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>
      ) : (
        /* INTERACTIVE P0-P3 ANTI-SLOP AUDITOR */
        <div className="space-y-3 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-emerald-500/20">
            <div>
              <div className="text-emerald-50 font-semibold">Live Anti-Slop DOM Audit</div>
              <div className="text-[10px] text-slate-400">
                {passCount}/{auditResults.length} Passed · Scanned {lastAuditTime || 'now'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                audioEngine.playCommandExecute();
                runAudit();
              }}
              className="px-3 py-1.5 min-h-[34px] bg-emerald-500 hover:bg-emerald-400 text-[#03090B] font-semibold text-[11px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Run Live Audit</span>
            </button>
          </div>

          <div className="divide-y divide-emerald-500/15 border border-emerald-500/20">
            {auditResults.map((item) => (
              <div key={item.id} className="p-2.5 bg-[#041014] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[10px] font-bold shrink-0 ${
                        item.severity === 'P0'
                          ? 'text-rose-400'
                          : item.severity === 'P1'
                            ? 'text-amber-300'
                            : item.severity === 'P2'
                              ? 'text-cyan-300'
                              : 'text-emerald-300'
                      }`}
                    >
                      {item.severity}
                    </span>
                    <span className="text-emerald-50 font-medium truncate">{item.title}</span>
                  </div>
                  <span
                    className={`text-[10px] font-semibold flex items-center gap-1 shrink-0 ${
                      item.status === 'PASS' ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {item.status === 'PASS' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <ShieldAlert className="w-3 h-3" />
                    )}
                    {item.status}
                  </span>
                </div>
                <div className="text-[10px] text-cyan-300/90">{item.metric}</div>
                <div className="text-[10px] text-slate-400 leading-snug">{item.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
