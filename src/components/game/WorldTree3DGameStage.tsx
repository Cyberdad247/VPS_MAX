import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  Eye,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX
} from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';
import type { DualSyncStratum, StratumId, StratumModalType } from '../dualsync/DualSyncStage';
import type { DualSyncTweaks } from '../dualsync/dualSyncTypes';
import { createSdfRenderer, type GpuBackendKind, type SdfRendererHandle } from './webgpuSdfEngine';
import {
  callMcpToolOnServer,
  exportZeroCopyH264,
  FALLBACK_TIMELINE,
  fetchTimelineFromServer,
  registerStudioWebMcpTools,
  type TimelineBeat,
  type TimelineDocument
} from './webmcpDirectorClient';
import { WebMcpDirectorDrawer } from './WebMcpDirectorDrawer';

interface WorldTree3DGameStageProps {
  activeStratum: DualSyncStratum;
  onSelectStratum: (id: StratumId) => void;
  onOpenStratumModal: (modal: StratumModalType) => void;
  onJumpToChapter?: (id: StratumId) => void;
  ramPercent: number;
  energyPulseTrigger: number;
  tweaks: DualSyncTweaks;
  onTriggerReward?: (label: string, xpDelta: number) => void;
}

interface GameEntity {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  kind: 'threat' | 'shard';
}

interface PulseShot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface GameHudSnapshot {
  phase: 'director' | 'playing' | 'paused' | 'gameover';
  score: number;
  highScore: number;
  bestWave: number;
  wave: number;
  combo: number;
  shield: number;
  novaCharge: number;
  destroyed: number;
}

const HIGH_SCORE_STORAGE_KEY = 'camelot.worldtree.3dgame.v1';

const STRATUM_ACCENTS: Record<StratumId, { rgb: [number, number, number]; idx: number; baseFreq: number }> = {
  apex: { rgb: [0.95, 0.72, 0.28], idx: 0, baseFreq: 146.83 },
  brains: { rgb: [0.16, 0.76, 0.96], idx: 1, baseFreq: 130.81 },
  ouroboros: { rgb: [0.18, 0.86, 0.62], idx: 2, baseFreq: 110.0 },
  rivers: { rgb: [0.14, 0.82, 0.76], idx: 3, baseFreq: 98.0 }
};

function loadHighScores(): { highScore: number; bestWave: number } {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    if (!raw) return { highScore: 0, bestWave: 1 };
    const parsed = JSON.parse(raw) as { highScore?: number; bestWave?: number };
    return {
      highScore: Number(parsed.highScore) || 0,
      bestWave: Number(parsed.bestWave) || 1
    };
  } catch {
    return { highScore: 0, bestWave: 1 };
  }
}

function saveHighScores(highScore: number, bestWave: number) {
  try {
    window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, JSON.stringify({ highScore, bestWave }));
  } catch {
    // Ignore storage errors
  }
}

function getBeatAt(timeline: TimelineDocument, t: number): TimelineBeat {
  let active = timeline.beats[0] || FALLBACK_TIMELINE.beats[0];
  for (const b of timeline.beats) {
    if (t >= b.start) active = b;
  }
  return active;
}

export const WorldTree3DGameStage: React.FC<WorldTree3DGameStageProps> = ({
  activeStratum,
  onSelectStratum,
  onOpenStratumModal,
  onJumpToChapter,
  ramPercent,
  energyPulseTrigger,
  tweaks,
  onTriggerReward
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameTiltRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<SdfRendererHandle | null>(null);
  const uniformsRef = useRef<Float32Array>(new Float32Array(64));

  const [gpuBackend, setGpuBackend] = useState<GpuBackendKind>('webgpu');
  const [webmcpMode, setWebmcpMode] = useState<'native' | 'window'>('window');
  const [timeline, setTimeline] = useState<TimelineDocument>(FALLBACK_TIMELINE);
  const timelineRef = useRef<TimelineDocument>(FALLBACK_TIMELINE);

  const [directorPlaying, setDirectorPlaying] = useState<boolean>(true);
  const [synthAudioOn, setSynthAudioOn] = useState<boolean>(false);
  const [directorDrawerOpen, setDirectorDrawerOpen] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [exportBusy, setExportBusy] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string>('Initializing WebGPU SDF engine...');

  const savedScores = loadHighScores();
  const [hud, setHud] = useState<GameHudSnapshot>({
    phase: 'director',
    score: 0,
    highScore: savedScores.highScore,
    bestWave: savedScores.bestWave,
    wave: 1,
    combo: 1,
    shield: 100,
    novaCharge: 25,
    destroyed: 0
  });

  // Mutable simulation state inside ref to avoid per-frame React re-renders
  const simRef = useRef({
    phase: 'director' as GameHudSnapshot['phase'],
    directorPlaying: true,
    synthAudioOn: false,
    simTime: 0,
    lastBeatId: -1,
    camX: 0,
    camY: 0.2,
    camZ: -3.6,
    targetCamX: 0,
    targetCamY: 0.2,
    aimX: 0,
    aimY: 0,
    laserFlash: 0,
    novaRadius: 0,
    damageFlash: 0,
    pulseBoost: 0,
    score: 0,
    highScore: savedScores.highScore,
    bestWave: savedScores.bestWave,
    wave: 1,
    combo: 1,
    shield: 100,
    novaCharge: 25,
    destroyed: 0,
    spawnTimer: 0.6,
    keys: new Set<string>(),
    entities: Array.from({ length: 6 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 14,
      vx: 0,
      vy: 0,
      vz: -3,
      radius: 0.42,
      kind: 'threat' as const
    })) as GameEntity[],
    shots: Array.from({ length: 4 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: -3,
      vx: 0,
      vy: 0,
      vz: 24
    })) as PulseShot[],
    tiltCurX: 0,
    tiltCurY: 0,
    tiltTgtX: 0,
    tiltTgtY: 0
  });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeStratumRef = useRef(activeStratum);
  const tweaksRef = useRef(tweaks);
  const onTriggerRewardRef = useRef(onTriggerReward);

  useEffect(() => {
    activeStratumRef.current = activeStratum;
  }, [activeStratum]);

  useEffect(() => {
    tweaksRef.current = tweaks;
  }, [tweaks]);

  useEffect(() => {
    onTriggerRewardRef.current = onTriggerReward;
  }, [onTriggerReward]);

  useEffect(() => {
    timelineRef.current = timeline;
  }, [timeline]);

  useEffect(() => {
    simRef.current.directorPlaying = directorPlaying;
  }, [directorPlaying]);

  useEffect(() => {
    simRef.current.synthAudioOn = synthAudioOn;
  }, [synthAudioOn]);

  useEffect(() => {
    if (energyPulseTrigger > 0) {
      simRef.current.pulseBoost = 1.0;
    }
  }, [energyPulseTrigger]);

  const playSynthTone = useCallback((freq: number, wave: OscillatorType = 'triangle', dur = 0.25, gainVal = 0.14) => {
    if (!tweaksRef.current.audioEnabled) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(gainVal * tweaksRef.current.audioVolume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.03);
    } catch {
      // Ignore Web Audio gesture restriction until user interacts
    }
  }, []);

  const syncHudSnapshot = useCallback(() => {
    const s = simRef.current;
    setHud({
      phase: s.phase,
      score: Math.round(s.score),
      highScore: Math.round(s.highScore),
      bestWave: s.bestWave,
      wave: s.wave,
      combo: s.combo,
      shield: Math.round(s.shield),
      novaCharge: Math.round(s.novaCharge),
      destroyed: s.destroyed
    });
  }, []);

  const executeMcpTool = useCallback(async (name: string, args: Record<string, unknown> = {}) => {
    const { result, timeline: updated } = await callMcpToolOnServer(name, args);
    timelineRef.current = updated;
    setTimeline(updated);
    setStatusNote(`MCP applied: ${name}`);
    return result;
  }, []);

  // Load shared timeline from Express /api/mcp/timeline & register WebMCP tools
  useEffect(() => {
    void fetchTimelineFromServer().then((tl) => {
      timelineRef.current = tl;
      setTimeline(tl);
    });
    const mode = registerStudioWebMcpTools((name, args) => executeMcpTool(name, args || {}));
    setWebmcpMode(mode);
  }, [executeMcpTool]);

  const writeUniformsAndDraw = useCallback((t: number, forceDirector = false) => {
    const renderer = rendererRef.current;
    const canvas = canvasRef.current;
    if (!renderer || !canvas) return;

    const s = simRef.current;
    const tl = timelineRef.current;
    const isGame = !forceDirector && (s.phase === 'playing' || s.phase === 'paused');
    const beat = getBeatAt(tl, t % Math.max(tl.duration_sec, 0.1));
    const stratumMeta = STRATUM_ACCENTS[activeStratumRef.current.id] || STRATUM_ACCENTS.apex;

    const beatPulse = Math.exp(-3.0 * ((t - beat.start) % 1.0));
    const pulse = Math.min(1.4, beatPulse + s.pulseBoost);
    const accent = isGame ? stratumMeta.rgb : beat.accent;
    const camX = isGame ? s.camX : beat.cam_pos[0];
    const camY = isGame ? s.camY : beat.cam_pos[1];
    const camZ = isGame ? s.camZ : beat.cam_pos[2];

    const u = uniformsRef.current;
    // Slot 0: meta
    u[0] = t;
    u[1] = beat.id;
    u[2] = canvas.width;
    u[3] = canvas.height;
    // Slot 1: cam + pulse
    u[4] = camX;
    u[5] = camY;
    u[6] = camZ;
    u[7] = pulse;
    // Slot 2: accent + hud_enabled
    u[8] = accent[0];
    u[9] = accent[1];
    u[10] = accent[2];
    u[11] = tl.hud_enabled ? 1.0 : 0.0;
    // Slot 3: hud progress, game_active, score, shield_ratio
    u[12] = (t % Math.max(tl.duration_sec, 0.1)) / Math.max(tl.duration_sec, 0.1);
    u[13] = isGame ? 1.0 : 0.0;
    u[14] = s.score;
    u[15] = Math.max(0, Math.min(1, s.shield / 100));
    // Slot 4: aim + laser + nova
    u[16] = s.aimX;
    u[17] = s.aimY;
    u[18] = s.laserFlash;
    u[19] = s.novaRadius;
    // Slot 5: wave, combo, damage_flash, stratum_idx
    u[20] = s.wave;
    u[21] = s.combo;
    u[22] = s.damageFlash;
    u[23] = stratumMeta.idx;

    // Slots 6..11: 6 3D SDF game entities
    for (let i = 0; i < 6; i++) {
      const base = 24 + i * 4;
      const ent = s.entities[i];
      if (isGame && ent.active) {
        u[base] = ent.x;
        u[base + 1] = ent.y;
        u[base + 2] = ent.z;
        u[base + 3] = ent.kind === 'threat' ? ent.radius : -ent.radius;
      } else {
        u[base] = 0;
        u[base + 1] = 0;
        u[base + 2] = 0;
        u[base + 3] = 0;
      }
    }

    // Slots 12..15: 4 player energy bolts
    for (let j = 0; j < 4; j++) {
      const base = 48 + j * 4;
      const sh = s.shots[j];
      if (isGame && sh.active) {
        u[base] = sh.x;
        u[base + 1] = sh.y;
        u[base + 2] = sh.z;
        u[base + 3] = 0.14;
      } else {
        u[base] = 0;
        u[base + 1] = 0;
        u[base + 2] = 0;
        u[base + 3] = 0;
      }
    }

    renderer.render(u);
  }, []);

  const firePulseBolt = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'playing') return;
    const canvas = canvasRef.current;
    const aspect = canvas ? canvas.width / Math.max(canvas.height, 1) : 16 / 9;

    const rayX = s.aimX * aspect;
    const rayY = s.aimY;
    const rayZ = 1.55;
    const invLen = 1 / Math.hypot(rayX, rayY, rayZ);
    const dx = rayX * invLen;
    const dy = rayY * invLen;
    const dz = rayZ * invLen;

    const slot = s.shots.find((sh) => !sh.active) || s.shots[0];
    slot.active = true;
    slot.x = s.camX + dx * 0.65;
    slot.y = s.camY - 0.12 + dy * 0.65;
    slot.z = s.camZ + dz * 0.65;
    slot.vx = dx * 22;
    slot.vy = dy * 22;
    slot.vz = dz * 22;

    s.laserFlash = 1.0;
    s.pulseBoost = Math.min(0.6, s.pulseBoost + 0.25);
    playSynthTone(520 + Math.random() * 110, 'sawtooth', 0.11, 0.11);
  }, [playSynthTone]);

  const triggerNovaShockwave = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'playing' || s.novaCharge < 100) return;

    s.novaCharge = 0;
    s.novaRadius = 0.05;
    s.pulseBoost = 1.0;
    let cleared = 0;
    for (const ent of s.entities) {
      if (!ent.active) continue;
      if (ent.kind === 'threat') {
        ent.active = false;
        cleared += 1;
        s.destroyed += 1;
        s.score += 150 * s.combo;
      }
    }
    if (cleared > 0) {
      s.combo = Math.min(12, s.combo + cleared);
      onTriggerRewardRef.current?.(`Sovereign Nova cleared ${cleared} anomalies`, cleared * 25);
    }
    playSynthTone(92, 'triangle', 0.55, 0.22);
    syncHudSnapshot();
  }, [playSynthTone, syncHudSnapshot]);

  const startGame = useCallback(() => {
    audioEngine.playClick();
    const s = simRef.current;
    s.phase = 'playing';
    s.score = 0;
    s.wave = 1;
    s.combo = 1;
    s.shield = 100;
    s.novaCharge = 35;
    s.destroyed = 0;
    s.camX = 0;
    s.camY = 0.15;
    s.camZ = -3.8;
    s.targetCamX = 0;
    s.targetCamY = 0.15;
    s.aimX = 0;
    s.aimY = 0;
    s.damageFlash = 0;
    s.novaRadius = 0;
    s.spawnTimer = 0.45;
    s.entities.forEach((e) => {
      e.active = false;
    });
    s.shots.forEach((sh) => {
      sh.active = false;
    });
    setStatusNote('Wave 1 active · Aim & click to fire · WASD to strafe · Shift for Nova');
    playSynthTone(220, 'triangle', 0.3, 0.16);
    syncHudSnapshot();
  }, [playSynthTone, syncHudSnapshot]);

  const exitToDirector = useCallback(() => {
    audioEngine.playClick();
    const s = simRef.current;
    s.phase = 'director';
    s.entities.forEach((e) => {
      e.active = false;
    });
    s.shots.forEach((sh) => {
      sh.active = false;
    });
    setStatusNote('Director timeline mode active');
    syncHudSnapshot();
  }, [syncHudSnapshot]);

  // Main GPU renderer lifecycle + game physics loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let timerId = 0;
    let lastMs = performance.now();
    let hudSyncAccum = 0;

    const init = async () => {
      const renderer = await createSdfRenderer(canvas);
      if (cancelled) {
        renderer.dispose();
        return;
      }
      rendererRef.current = renderer;
      setGpuBackend(renderer.backend);

      // Adaptive resolution for crisp hardware GPU vs smooth software WebGL
      const scale = renderer.isSoftwareGl ? 0.55 : 0.85;
      canvas.width = Math.max(480, Math.round(960 * scale) & ~1);
      canvas.height = Math.max(270, Math.round(540 * scale) & ~1);

      setStatusNote(
        renderer.backend === 'webgpu'
          ? 'WebGPU WGSL SDF engine active (60 fps)'
          : renderer.backend === 'webgl2'
            ? 'WebGL2 GLSL SDF fallback active'
            : 'Canvas 2D fallback active'
      );

      const reducedMotion = Boolean(
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      );

      const stepFrame = (now: number) => {
        if (cancelled) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
        lastMs = now;
        const s = simRef.current;
        const tl = timelineRef.current;

        // Smooth CSS 3D parallax tilt damping on the outer viewport frame
        if (!reducedMotion && frameTiltRef.current) {
          const damping = 0.1;
          const targetX = s.phase === 'playing' ? -s.aimY * 2.2 : s.tiltTgtX;
          const targetY = s.phase === 'playing' ? s.aimX * 2.6 : s.tiltTgtY;
          s.tiltCurX += (targetX - s.tiltCurX) * damping;
          s.tiltCurY += (targetY - s.tiltCurY) * damping;
          frameTiltRef.current.style.transform = `rotateX(${s.tiltCurX.toFixed(2)}deg) rotateY(${s.tiltCurY.toFixed(2)}deg)`;
        }

        // Decay transient VFX flashes
        s.laserFlash = Math.max(0, s.laserFlash - dt * 5.2);
        s.damageFlash = Math.max(0, s.damageFlash - dt * 2.8);
        s.pulseBoost = Math.max(0, s.pulseBoost - dt * 1.9);
        if (s.novaRadius > 0) {
          s.novaRadius += dt * 2.6;
          if (s.novaRadius > 1.35) s.novaRadius = 0;
        }

        if (s.phase === 'playing') {
          s.simTime += dt;

          // Player flight strafing (WASD / Arrow keys)
          const moveSpeed = 3.2;
          if (s.keys.has('KeyA') || s.keys.has('ArrowLeft')) s.targetCamX -= moveSpeed * dt;
          if (s.keys.has('KeyD') || s.keys.has('ArrowRight')) s.targetCamX += moveSpeed * dt;
          if (s.keys.has('KeyW') || s.keys.has('ArrowUp')) s.targetCamY += moveSpeed * dt;
          if (s.keys.has('KeyS') || s.keys.has('ArrowDown')) s.targetCamY -= moveSpeed * dt;
          s.targetCamX = Math.max(-1.65, Math.min(1.65, s.targetCamX));
          s.targetCamY = Math.max(-0.85, Math.min(1.25, s.targetCamY));

          const camDamp = 1 - Math.exp(-9 * dt);
          s.camX += (s.targetCamX - s.camX) * camDamp;
          s.camY += (s.targetCamY - s.camY) * camDamp;

          // Spawn threats & shards
          s.spawnTimer -= dt;
          if (s.spawnTimer <= 0) {
            const slot = s.entities.find((e) => !e.active);
            if (slot) {
              const isShard = Math.random() < 0.24;
              slot.active = true;
              slot.kind = isShard ? 'shard' : 'threat';
              slot.x = (Math.random() - 0.5) * 4.2;
              slot.y = -0.5 + Math.random() * 1.9;
              slot.z = 11.5 + Math.random() * 4.5;
              slot.vx = (Math.random() - 0.5) * 0.45;
              slot.vy = Math.sin(s.simTime + slot.x) * 0.25;
              slot.vz = -(3.1 + s.wave * 0.55 + Math.random() * 0.9);
              slot.radius = isShard ? 0.34 : 0.4 + Math.random() * 0.14;
            }
            s.spawnTimer = Math.max(0.38, 1.25 - s.wave * 0.1);
          }

          // Advance shots & check 3D collision against entities
          for (const sh of s.shots) {
            if (!sh.active) continue;
            sh.x += sh.vx * dt;
            sh.y += sh.vy * dt;
            sh.z += sh.vz * dt;
            if (sh.z > 18) {
              sh.active = false;
              continue;
            }
            for (const ent of s.entities) {
              if (!ent.active) continue;
              const dist = Math.hypot(sh.x - ent.x, sh.y - ent.y, sh.z - ent.z);
              if (dist < ent.radius + 0.42) {
                ent.active = false;
                sh.active = false;
                s.pulseBoost = 0.85;
                if (ent.kind === 'threat') {
                  s.destroyed += 1;
                  s.score += 100 * s.combo;
                  s.combo = Math.min(12, s.combo + 1);
                  s.novaCharge = Math.min(100, s.novaCharge + 14);
                  playSynthTone(280 + s.combo * 32, 'triangle', 0.18, 0.15);
                  const nextWave = 1 + Math.floor(s.destroyed / 7);
                  if (nextWave > s.wave) {
                    s.wave = nextWave;
                    if (s.wave > s.bestWave) {
                      s.bestWave = s.wave;
                      saveHighScores(s.highScore, s.bestWave);
                    }
                    onTriggerRewardRef.current?.(`World Tree Wave ${s.wave} reached`, 40);
                  }
                } else {
                  s.shield = Math.min(100, s.shield + 14);
                  s.score += 250;
                  s.novaCharge = Math.min(100, s.novaCharge + 22);
                  playSynthTone(587.33, 'sine', 0.28, 0.16);
                  onTriggerRewardRef.current?.('Sovereign Shard stabilized (+14% Shield)', 30);
                }
                if (s.score > s.highScore) {
                  s.highScore = s.score;
                  saveHighScores(s.highScore, s.bestWave);
                }
                syncHudSnapshot();
                break;
              }
            }
          }

          // Advance entities toward player
          for (const ent of s.entities) {
            if (!ent.active) continue;
            ent.x += ent.vx * dt;
            ent.y += ent.vy * dt;
            ent.z += ent.vz * dt;
            if (ent.z <= s.camZ + 0.85) {
              ent.active = false;
              if (ent.kind === 'threat') {
                s.shield = Math.max(0, s.shield - 18);
                s.combo = 1;
                s.damageFlash = 1.0;
                playSynthTone(78, 'sawtooth', 0.35, 0.2);
                if (s.shield <= 0) {
                  s.phase = 'gameover';
                  if (s.score > s.highScore) {
                    s.highScore = s.score;
                  }
                  saveHighScores(s.highScore, s.bestWave);
                  setStatusNote(`Run complete · Score ${Math.round(s.score).toLocaleString()} · Wave ${s.wave}`);
                }
                syncHudSnapshot();
              } else {
                // Close shard pass-by still collects if near camera
                if (Math.hypot(ent.x - s.camX, ent.y - s.camY) < 1.35) {
                  s.shield = Math.min(100, s.shield + 10);
                  s.score += 180;
                  playSynthTone(523.25, 'sine', 0.22, 0.14);
                  syncHudSnapshot();
                }
              }
            }
          }

          hudSyncAccum += dt;
          if (hudSyncAccum >= 0.25) {
            hudSyncAccum = 0;
            syncHudSnapshot();
          }
        } else if (s.phase === 'director' && s.directorPlaying && !reducedMotion) {
          s.simTime = (s.simTime + dt) % Math.max(tl.duration_sec, 0.1);
          const beat = getBeatAt(tl, s.simTime);
          if (beat.id !== s.lastBeatId) {
            s.lastBeatId = beat.id;
            if (s.synthAudioOn) {
              playSynthTone(beat.freq, 'triangle', 0.55, 0.15);
            }
          }
        }

        writeUniformsAndDraw(s.simTime, s.phase !== 'playing' && s.phase !== 'paused');

        if (renderer.isSoftwareGl) {
          void renderer.waitForGpu().then(() => {
            if (!cancelled) {
              timerId = window.setTimeout(() => stepFrame(performance.now()), 75);
            }
          });
        } else {
          timerId = window.requestAnimationFrame(stepFrame);
        }
      };

      writeUniformsAndDraw(0, true);
      timerId = window.requestAnimationFrame(stepFrame);
    };

    void init();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(timerId);
      window.clearTimeout(timerId);
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, [playSynthTone, syncHudSnapshot, writeUniformsAndDraw]);

  // Keyboard bindings for 3D Game flight, firing, Nova, Pause, and HUD toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      simRef.current.keys.add(e.code);

      if (simRef.current.phase === 'playing') {
        if (e.code === 'Space') {
          e.preventDefault();
          firePulseBolt();
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
          triggerNovaShockwave();
        } else if (e.code === 'KeyP') {
          simRef.current.phase = 'paused';
          syncHudSnapshot();
        }
      } else if (simRef.current.phase === 'paused' && e.code === 'KeyP') {
        simRef.current.phase = 'playing';
        syncHudSnapshot();
      }

      if (e.code === 'KeyH') {
        void executeMcpTool('toggle_hud', { enabled: !timelineRef.current.hud_enabled });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [executeMcpTool, firePulseBolt, syncHudSnapshot, triggerNovaShockwave]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const s = simRef.current;
    s.aimX = Math.max(-0.96, Math.min(0.96, nx));
    s.aimY = Math.max(-0.94, Math.min(0.94, ny));

    const sens = tweaks.tiltSensitivity;
    s.tiltTgtX = ny * 4.5 * sens;
    s.tiltTgtY = nx * 5.5 * sens;
  };

  const handlePointerLeave = () => {
    simRef.current.tiltTgtX = 0;
    simRef.current.tiltTgtY = 0;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width && rect.height) {
      simRef.current.aimX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      simRef.current.aimY = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    }
    if (simRef.current.phase === 'playing') {
      firePulseBolt();
    } else if (simRef.current.phase === 'director') {
      simRef.current.pulseBoost = 0.85;
      playSynthTone(STRATUM_ACCENTS[activeStratum.id].baseFreq * 1.5, 'triangle', 0.24, 0.14);
    }
  };

  const handleExportH264 = async () => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer || exportBusy) return;

    setExportBusy(true);
    const prevPhase = simRef.current.phase;
    const prevPlaying = simRef.current.directorPlaying;
    simRef.current.phase = 'director';
    simRef.current.directorPlaying = false;
    setDirectorPlaying(false);

    try {
      const { sizeKB, filename } = await exportZeroCopyH264(
        canvas,
        renderer,
        timelineRef.current,
        (t) => writeUniformsAndDraw(t, true),
        (msg) => setStatusNote(msg)
      );
      setStatusNote(`Exported ${filename} (${sizeKB.toFixed(1)} KB H.264 stream)`);
      onTriggerReward?.(`Exported ${sizeKB.toFixed(0)} KB WebCodecs H.264 clip`, 45);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'WebCodecs export unavailable');
    } finally {
      simRef.current.phase = prevPhase === 'playing' ? 'director' : prevPhase;
      simRef.current.directorPlaying = prevPlaying;
      setDirectorPlaying(prevPlaying);
      setExportBusy(false);
    }
  };

  const handleInspectStratum = () => {
    audioEngine.playClick();
    onSelectStratum(activeStratum.id);
    if (onJumpToChapter) {
      onJumpToChapter(activeStratum.id);
    } else {
      onOpenStratumModal(activeStratum.modal);
    }
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative w-full h-[640px] sm:h-[700px] lg:h-[760px] bg-[#02070a] border-y border-emerald-500/20 overflow-hidden select-none"
      style={{ perspective: '1500px' }}
    >
      {/* Spring-Damped 3D Viewport Frame */}
      <div
        ref={frameTiltRef}
        className="relative w-full h-full will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          className={`w-full h-full block object-cover ${
            hud.phase === 'playing' ? 'cursor-crosshair' : 'cursor-pointer'
          }`}
        />

        {/* Quiet Top-Left Semantic Spec Readout */}
        <div className="pointer-events-none absolute top-3 left-4 right-4 z-10 flex items-center justify-between gap-4 font-mono text-[11px] tabular-nums">
          <div className="px-3 py-1.5 bg-[#030b10]/85 border border-cyan-500/25 flex items-center gap-2 text-slate-300 min-w-0">
            <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-amber-200 font-semibold truncate">Aegis Pulse 3D SDF</span>
            <span className="text-cyan-900">·</span>
            <span className="text-cyan-300 truncate">{activeStratum.shortLabel}</span>
            <span className="hidden sm:inline text-cyan-900">·</span>
            <span className="hidden sm:inline text-slate-400 uppercase">{gpuBackend}</span>
          </div>

          {hud.phase === 'playing' || hud.phase === 'paused' ? (
            <div className="px-3 py-1.5 bg-[#030b10]/88 border border-amber-400/35 flex items-center gap-3 text-slate-200 shrink-0">
              <span className="text-amber-200 font-semibold">Wave {hud.wave}</span>
              <span className="text-cyan-300 font-semibold">{hud.score.toLocaleString()} pts</span>
              <span className="hidden md:inline text-emerald-300">×{hud.combo}</span>
              <span className="inline-flex items-center gap-1">
                <Shield className={`w-3.5 h-3.5 ${hud.shield < 35 ? 'text-rose-400' : 'text-emerald-400'}`} />
                <span className={hud.shield < 35 ? 'text-rose-300 font-semibold' : 'text-slate-100'}>
                  {hud.shield}%
                </span>
              </span>
            </div>
          ) : (
            <div className="hidden sm:flex px-3 py-1.5 bg-[#030b10]/85 border border-cyan-500/20 items-center gap-2 text-slate-400 shrink-0">
              <span>Best {hud.highScore.toLocaleString()}</span>
              <span className="text-cyan-900">·</span>
              <span>RAM {ramPercent}%</span>
              <span className="text-cyan-900">·</span>
              <span className="text-emerald-300 max-w-[260px] truncate">{statusNote}</span>
            </div>
          )}
        </div>

        {/* Center Pause / Game Over Modal Overlay (Solid Dark Surface, Zero Backdrop Blur Over GPU) */}
        {(hud.phase === 'paused' || hud.phase === 'gameover') && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#02070a]/75 p-4">
            <div className="w-full max-w-md bg-[#041016] border border-amber-400/45 p-6 space-y-4 font-mono text-center shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
              <div className="font-heraldic text-2xl text-amber-200">
                {hud.phase === 'gameover' ? 'Sovereign Shield Breached' : 'Simulation Paused'}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs tabular-nums border-y border-cyan-500/20 py-3">
                <div>
                  <div className="text-slate-400 text-[10px]">Score</div>
                  <div className="text-cyan-200 text-base font-semibold">{hud.score.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px]">Wave</div>
                  <div className="text-amber-200 text-base font-semibold">{hud.wave}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[10px]">High Score</div>
                  <div className="text-emerald-300 text-base font-semibold">{hud.highScore.toLocaleString()}</div>
                </div>
              </div>
              <div className="flex items-center justify-center gap-2.5">
                {hud.phase === 'paused' ? (
                  <button
                    type="button"
                    onClick={() => {
                      simRef.current.phase = 'playing';
                      syncHudSnapshot();
                    }}
                    className="px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-[#02070a] text-xs font-semibold cursor-pointer"
                  >
                    Resume Game
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startGame}
                    className="px-4 py-2.5 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-[#02070a] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Play Again</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={exitToDirector}
                  className="px-4 py-2.5 min-h-[40px] border border-cyan-500/35 bg-[#05161e] hover:border-amber-400 text-slate-200 text-xs cursor-pointer"
                >
                  Director Mode
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Collapsible Unified Bottom Control Dock (Zero Mid-Screen Occlusion) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[95vw]">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="px-3 py-1 bg-[#030d13]/95 border border-b-0 border-cyan-500/30 text-[10px] font-mono text-slate-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>

          {!dockCollapsed && (
            <div className="px-3 py-2 bg-[#030d13]/95 border border-cyan-500/30 shadow-[0_14px_40px_rgba(0,0,0,0.75)] flex flex-wrap items-center justify-center gap-2 font-mono text-xs">
              {hud.phase === 'playing' ? (
                <>
                  <button
                    type="button"
                    onClick={firePulseBolt}
                    className="px-3.5 py-2 min-h-[38px] bg-cyan-400 hover:bg-cyan-300 text-[#02070a] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Fire Pulse</span>
                  </button>

                  <button
                    type="button"
                    disabled={hud.novaCharge < 100}
                    onClick={triggerNovaShockwave}
                    className={`px-3 py-2 min-h-[38px] border inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums cursor-pointer ${
                      hud.novaCharge >= 100
                        ? 'border-amber-300 bg-amber-400 text-[#02070a] font-semibold'
                        : 'border-cyan-500/25 bg-[#05151d] text-slate-400'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Nova {hud.novaCharge}%</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      simRef.current.phase = 'paused';
                      syncHudSnapshot();
                    }}
                    className="px-3 py-2 min-h-[38px] border border-cyan-500/30 bg-[#05151d] hover:text-white text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </button>

                  <button
                    type="button"
                    onClick={exitToDirector}
                    className="px-3 py-2 min-h-[38px] border border-slate-700 bg-[#05151d] hover:border-amber-400 text-slate-300 whitespace-nowrap cursor-pointer"
                  >
                    Exit Game
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={startGame}
                    className="px-4 py-2 min-h-[38px] bg-emerald-500 hover:bg-emerald-400 text-[#02070a] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>Play 3D Game</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDirectorPlaying((p) => !p);
                      if (!synthAudioOn) setSynthAudioOn(true);
                    }}
                    className="px-3 py-2 min-h-[38px] border border-cyan-500/30 bg-[#05151d] hover:border-cyan-300 text-cyan-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {directorPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{directorPlaying ? 'Pause Timeline' : 'Play Timeline'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSynthAudioOn((v) => !v)}
                    className="px-2.5 py-2 min-h-[38px] border border-cyan-500/25 bg-[#05151d] hover:border-cyan-300 text-slate-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    title="Toggle Beat Synth Audio"
                  >
                    {synthAudioOn ? (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <span className="hidden sm:inline">Synth</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() =>
                  void executeMcpTool('toggle_hud', { enabled: !timeline.hud_enabled })
                }
                className={`px-3 py-2 min-h-[38px] border whitespace-nowrap cursor-pointer ${
                  timeline.hud_enabled
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-[#05151d] text-slate-400'
                }`}
              >
                WGSL HUD
              </button>

              <button
                type="button"
                disabled={exportBusy}
                onClick={() => void handleExportH264()}
                className="px-3 py-2 min-h-[38px] border border-cyan-500/30 bg-[#05151d] hover:border-emerald-400 disabled:opacity-50 text-cyan-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exportBusy ? 'Encoding...' : 'Export H.264'}</span>
              </button>

              <button
                type="button"
                onClick={() => setDirectorDrawerOpen(true)}
                className="px-3 py-2 min-h-[38px] border border-amber-400/45 bg-[#0c161b] hover:bg-amber-400/15 text-amber-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>WebMCP Director</span>
              </button>

              <button
                type="button"
                onClick={handleInspectStratum}
                className="px-3 py-2 min-h-[38px] border border-cyan-500/25 bg-[#05151d] hover:border-cyan-300 text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Inspect Stratum</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Slide-Over WebMCP + WebLLM Director Studio */}
      <WebMcpDirectorDrawer
        isOpen={directorDrawerOpen}
        onClose={() => setDirectorDrawerOpen(false)}
        timeline={timeline}
        webmcpMode={webmcpMode}
        gpuBackend={gpuBackend}
        exportBusy={exportBusy}
        onExecuteMcp={executeMcpTool}
        onExportH264={() => void handleExportH264()}
      />
    </div>
  );
};
