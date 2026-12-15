import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Maximize2 } from 'lucide-react';
import { useHubLaunch } from '../hub/HubLaunchContext';
import { RealmEndpointConsole } from '../hub/RealmEndpointConsole';
import {
  WORLD_TREE_CONTROL_CENTER_IMG,
  getHubRealmByChapter,
  type HubRealm
} from '../hub/realmHubData';
import type { WorldTreeChapterId } from '../../types/forgeTypes';
import { SpatialTiltCard } from '../cinematic/SpatialTiltCard';
import { audioEngine } from '../../utils/audioEngine';

gsap.registerPlugin(ScrollTrigger);

const HEADING_TO_CHAPTER: Record<string, Exclude<WorldTreeChapterId, 'hero' | 'nexus'>> = {
  'heading-apex': 'apex',
  'heading-brains': 'brains',
  'heading-ouroboros': 'ouroboros',
  'heading-rivers': 'rivers',
  'heading-stage': 'rivers'
};

interface ParallaxStratumBannerProps {
  headingId: string;
  imageSrc: string;
  imageAlt: string;
  elevation: string;
  stratumName: string;
  repoTag: string;
  title: string;
  description: React.ReactNode;
  accentClass?: string;
  actions?: React.ReactNode;
  onFocusMode?: () => void;
}

export const ParallaxStratumBanner: React.FC<ParallaxStratumBannerProps> = ({
  headingId,
  imageSrc,
  imageAlt,
  elevation,
  stratumName,
  repoTag,
  title,
  description,
  accentClass = 'text-amber-300',
  actions,
  onFocusMode
}) => {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const stage3dRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLDivElement | null>(null);
  const midRingRef = useRef<HTMLDivElement | null>(null);
  const hubLaunch = useHubLaunch();

  const chapterKey = HEADING_TO_CHAPTER[headingId];
  const realm: HubRealm | null = chapterKey ? getHubRealmByChapter(chapterKey) : null;

  // Multi-speed GSAP ScrollTrigger scrub + 3D cinematic entrance reveal
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !bannerRef.current) return;

    const ctx = gsap.context(() => {
      if (stage3dRef.current) {
        gsap.fromTo(
          stage3dRef.current,
          { opacity: 0.78, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: 'power3.out',
            clearProps: 'opacity,y',
            scrollTrigger: {
              trigger: bannerRef.current,
              start: 'top 88%',
              once: true
            }
          }
        );
      }

      if (imgRef.current) {
        gsap.fromTo(
          imgRef.current,
          { yPercent: -11, scale: 1.16 },
          {
            yPercent: 11,
            scale: 1.04,
            ease: 'none',
            scrollTrigger: {
              trigger: bannerRef.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true
            }
          }
        );
      }

      if (midRingRef.current) {
        gsap.fromTo(
          midRingRef.current,
          { y: -32, rotate: -14 },
          {
            y: 36,
            rotate: 18,
            ease: 'none',
            scrollTrigger: {
              trigger: bannerRef.current,
              start: 'top bottom',
              end: 'bottom top',
              scrub: true
            }
          }
        );
      }
    }, bannerRef);

    return () => ctx.revert();
  }, []);

  // Pointer-tracked 3D plane separation
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const stage = stage3dRef.current;
    const container = bannerRef.current;
    if (!stage || !container) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const rect = container.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;

    stage.style.setProperty('--p3d-rx', `${(-ny * 2.2).toFixed(2)}deg`);
    stage.style.setProperty('--p3d-ry', `${(nx * 2.8).toFixed(2)}deg`);
    stage.style.setProperty('--p3d-bx', `${(-nx * 14).toFixed(1)}px`);
    stage.style.setProperty('--p3d-by', `${(-ny * 8).toFixed(1)}px`);
    stage.style.setProperty('--p3d-mx', `${(nx * 10).toFixed(1)}px`);
    stage.style.setProperty('--p3d-my', `${(ny * 6).toFixed(1)}px`);
  };

  const handleMouseLeave = () => {
    const stage = stage3dRef.current;
    if (!stage) return;
    stage.style.setProperty('--p3d-rx', '0deg');
    stage.style.setProperty('--p3d-ry', '0deg');
    stage.style.setProperty('--p3d-bx', '0px');
    stage.style.setProperty('--p3d-by', '0px');
    stage.style.setProperty('--p3d-mx', '0px');
    stage.style.setProperty('--p3d-my', '0px');
  };

  return (
    <div
      ref={bannerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="parallax-perspective relative w-full overflow-hidden border border-cyan-500/25 bg-[#01070a]"
    >
      {/* Animated sweeping top luminous edge */}
      <div aria-hidden="true" className="cinema-scan-edge z-20" />

      <div
        ref={stage3dRef}
        className="parallax-3d-stage relative w-full min-h-[300px] sm:min-h-[340px] flex flex-col justify-between"
      >
        {/* PLANE 0: Deep Scroll-Scrubbed + Living Ken Burns Parallax Backdrop */}
        <div aria-hidden="true" className="parallax-plane-back pointer-events-none absolute inset-0">
          <div ref={imgRef} className="w-full h-full will-change-transform">
            <img
              src={imageSrc}
              alt={imageAlt}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = WORLD_TREE_CONTROL_CENTER_IMG;
              }}
              className="cinema-ken-burns w-full h-full object-cover object-center opacity-56 select-none"
            />
          </div>
        </div>

        {/* PLANE 1: Volumetric God-Ray, Aurora Veil & Mid-Depth Orbital Rings */}
        <div
          ref={midRingRef}
          aria-hidden="true"
          className="parallax-plane-mid pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="cinema-aurora-veil absolute inset-0 opacity-50" />
          <div className="cinema-godray absolute -inset-y-12 left-[16%] w-[42%] blur-3xl" />
          <div className="parallax-orbit-ring w-[420px] h-[420px] right-[-80px] top-1/2 -translate-y-1/2 opacity-65" />
          <div className="parallax-orbit-ring parallax-orbit-ring-gold w-[290px] h-[290px] right-[-15px] top-1/2 -translate-y-1/2 opacity-55" />
        </div>

        {/* Measured Contrast Scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#01070a] via-[#01070a]/72 to-[#01070a]/28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#01070a]/94 via-[#01070a]/56 to-[#01070a]/74"
        />

        {/* PLANE 2 & 3: Foreground Copy + Specular 3D Tilt Endpoint Console */}
        <div className="relative z-10 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-6 items-center">
          <div className="space-y-3.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300 tabular-nums">
              <span className={accentClass}>{elevation}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-200">{stratumName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-300/90">{repoTag}</span>
            </div>

            <h2
              id={headingId}
              className="font-heraldic text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#f2dfb9] tracking-wide text-balance drop-shadow-[0_2px_14px_rgba(1,7,10,0.9)]"
            >
              {title}
            </h2>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
              {description}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {onFocusMode && (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playClick();
                    onFocusMode();
                  }}
                  className="px-4 py-2 min-h-[40px] bg-[#f2bd62] hover:bg-[#f7cd81] text-[#01070a] font-mono text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Focus Mode</span>
                </button>
              )}

              {realm && hubLaunch && (
                <button
                  type="button"
                  onClick={() => hubLaunch.openRealmLaunch(realm)}
                  className="px-4 py-2 min-h-[40px] border bg-[#031015]/85 hover:bg-white/[0.06] text-[#eefcfd] font-mono text-xs inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={{
                    borderColor: `color-mix(in srgb, ${realm.color} 72%, transparent)`
                  }}
                >
                  <span>Realm Endpoints</span>
                  <ArrowRight className="w-3.5 h-3.5" style={{ color: realm.color }} />
                </button>
              )}
            </div>
          </div>

          {realm && hubLaunch && (
            <SpatialTiltCard maxTiltDeg={6} liftPx={3} className="hidden lg:block">
              <RealmEndpointConsole realm={realm} onLaunch={hubLaunch.openRealmLaunch} />
            </SpatialTiltCard>
          )}
        </div>

        {/* Interactive Mode Switcher Bar */}
        {actions && (
          <div className="relative z-10 px-6 sm:px-8 py-4 border-t border-cyan-500/15 bg-[#01070a]/72 backdrop-blur-sm flex flex-wrap items-center justify-between gap-3">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};
