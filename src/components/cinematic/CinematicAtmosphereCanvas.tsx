import React, { useEffect, useRef } from 'react';
import type { CinematicRealmId } from './WorldTreeCinematicHub';

interface CinematicAtmosphereCanvasProps {
  activeRealm: CinematicRealmId;
  paused?: boolean;
}

interface Particle {
  x: number;
  y: number;
  depth: number; // 0.35 (far) to 1.0 (near)
  radius: number;
  vy: number;
  vx: number;
  phase: number;
  phaseSpeed: number;
  warm: boolean;
}

const REALM_PALETTES: Record<
  CinematicRealmId,
  { primary: [number, number, number]; secondary: [number, number, number] }
> = {
  hub: { primary: [242, 189, 98], secondary: [111, 224, 243] },
  throne: { primary: [80, 230, 255], secondary: [242, 189, 98] },
  notebooks: { primary: [80, 230, 255], secondary: [242, 189, 98] },
  hermes: { primary: [52, 211, 153], secondary: [245, 197, 66] },
  stage: { primary: [192, 132, 252], secondary: [80, 230, 255] },
  nexus: { primary: [56, 189, 248], secondary: [242, 189, 98] }
};

export const CinematicAtmosphereCanvas: React.FC<CinematicAtmosphereCanvasProps> = ({
  activeRealm,
  paused = false
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const realmRef = useRef<CinematicRealmId>(activeRealm);

  useEffect(() => {
    realmRef.current = activeRealm;
  }, [activeRealm]);

  useEffect(() => {
    if (paused || typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = width < 768 ? 34 : 68;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const depth = 0.35 + Math.random() * 0.65;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        radius: (0.9 + depth * 1.9),
        vy: -(0.14 + depth * 0.36),
        vx: (Math.random() - 0.5) * 0.24,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 0.008 + Math.random() * 0.016,
        warm: idx % 3 === 0
      };
    });

    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;
    let pointerDriftX = 0;
    let pointerDriftY = 0;

    const handleScroll = () => {
      const nextY = window.scrollY;
      const delta = nextY - lastScrollY;
      lastScrollY = nextY;
      scrollVelocity = Math.max(-28, Math.min(28, scrollVelocity + delta * 0.14));
    };

    const handleMouseMove = (e: MouseEvent) => {
      pointerDriftX = (e.clientX / Math.max(1, width) - 0.5) * 1.1;
      pointerDriftY = (e.clientY / Math.max(1, height) - 0.5) * 0.7;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    // Smoothly interpolated RGB channels so stratum color shifts feel cinematic
    const curPrimary = [...REALM_PALETTES[realmRef.current].primary];
    const curSecondary = [...REALM_PALETTES[realmRef.current].secondary];

    let rafId = 0;
    const render = () => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const targetPalette = REALM_PALETTES[realmRef.current] || REALM_PALETTES.hub;
      for (let i = 0; i < 3; i++) {
        curPrimary[i] += (targetPalette.primary[i] - curPrimary[i]) * 0.035;
        curSecondary[i] += (targetPalette.secondary[i] - curSecondary[i]) * 0.035;
      }

      scrollVelocity *= 0.9;
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.phase += p.phaseSpeed;
        const swayX = Math.sin(p.phase) * 0.28 * p.depth;
        p.x += p.vx + swayX + pointerDriftX * p.depth * 0.35;
        p.y += p.vy - scrollVelocity * 0.22 * p.depth + pointerDriftY * p.depth * 0.15;

        if (p.y < -18) p.y = height + 18;
        if (p.y > height + 18) p.y = -18;
        if (p.x < -18) p.x = width + 18;
        if (p.x > width + 18) p.x = -18;

        const twinkle = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(p.phase * 1.4));
        const alpha = (0.14 + p.depth * 0.42) * twinkle;
        const rgb = p.warm ? curPrimary : curSecondary;
        const r = Math.round(rgb[0]);
        const g = Math.round(rgb[1]);
        const b = Math.round(rgb[2]);

        const haloRadius = p.radius * 4.2;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloRadius);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(0.85, alpha * 1.25).toFixed(3)})`);
        grad.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.35).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 252, 240, ${(alpha * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.7, p.radius * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] opacity-85"
    />
  );
};
