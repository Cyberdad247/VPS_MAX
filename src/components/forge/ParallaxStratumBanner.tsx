import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
import { useHubLaunch } from '../hub/HubLaunchContext';
import { RealmEndpointConsole } from '../hub/RealmEndpointConsole';
import {
  WORLD_TREE_CONTROL_CENTER_IMG,
  getHubRealmByChapter,
  type HubRealm
} from '../hub/realmHubData';
import type { WorldTreeChapterId } from '../../types/forgeTypes';

gsap.registerPlugin(ScrollTrigger);

const HEADING_TO_CHAPTER: Record<string, Exclude<WorldTreeChapterId, 'hero' | 'nexus'>> = {
  'heading-apex': 'apex',
  'heading-brains': 'brains',
  'heading-ouroboros': 'ouroboros',
  'heading-rivers': 'rivers'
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
  actions
}) => {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const hubLaunch = useHubLaunch();

  const chapterKey = HEADING_TO_CHAPTER[headingId];
  const realm: HubRealm | null = chapterKey ? getHubRealmByChapter(chapterKey) : null;

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !bannerRef.current || !imgRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        imgRef.current,
        { yPercent: -8, scale: 1.12 },
        {
          yPercent: 8,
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
    }, bannerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={bannerRef}
      className="relative w-full min-h-[340px] sm:min-h-[390px] lg:min-h-[430px] overflow-hidden border border-cyan-500/25 bg-[#01070a] flex flex-col justify-between"
    >
      <img
        ref={imgRef}
        src={imageSrc}
        alt={imageAlt}
        loading="lazy"
        onError={(e) => {
          e.currentTarget.src = WORLD_TREE_CONTROL_CENTER_IMG;
        }}
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-50 select-none will-change-transform"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#01070a] via-[#01070a]/75 to-[#01070a]/35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#01070a]/95 via-[#01070a]/60 to-[#01070a]/75"
      />

      {/* Main Split Grid: Editorial Realm Header + Chamfered Endpoint Console */}
      <div className="relative z-10 p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-8 items-center">
        <div className="space-y-4 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-300 tabular-nums">
            {realm && (
              <>
                <span className="tracking-[0.22em] text-[#6fe0f3]">
                  REALM {realm.index} · CAMELOT-VPS
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className={accentClass}>{elevation}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-200">{stratumName}</span>
          </div>

          <div className="space-y-2">
            <h2
              id={headingId}
              className="font-heraldic text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#f2dfb9] tracking-wide text-balance drop-shadow-[0_2px_12px_rgba(1,7,10,0.9)]"
            >
              {title}
            </h2>
            <p className="font-mono text-[11px] tracking-[0.18em] text-cyan-300/90 uppercase">
              {repoTag}
            </p>
          </div>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
            {description}
          </p>

          {realm && hubLaunch && (
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => hubLaunch.openRealmLaunch(realm)}
                className="px-4 py-2.5 min-h-[42px] border bg-[#031015]/85 hover:bg-white/[0.06] text-[#eefcfd] font-mono text-[11px] tracking-[0.16em] inline-flex items-center gap-4 transition-colors cursor-pointer"
                style={{
                  borderColor: `color-mix(in srgb, ${realm.color} 72%, transparent)`
                }}
              >
                <span>ENTER INTERFACE</span>
                <ArrowRight className="w-3.5 h-3.5" style={{ color: realm.color }} />
              </button>

              <button
                type="button"
                onClick={hubLaunch.jumpToNexus}
                className="py-1.5 font-mono text-[10px] tracking-[0.16em] text-[#9ab1b5] hover:text-cyan-200 border-b border-[#597078] hover:border-cyan-300 transition-colors cursor-pointer"
              >
                VIEW NEXUS MAP
              </button>
            </div>
          )}
        </div>

        {realm && hubLaunch && (
          <RealmEndpointConsole realm={realm} onLaunch={hubLaunch.openRealmLaunch} />
        )}
      </div>

      {/* Chapter Mode Selector Bar */}
      {actions && (
        <div className="relative z-10 px-6 sm:px-8 lg:px-10 pb-5 pt-2 border-t border-cyan-500/15 bg-[#01070a]/55 flex flex-wrap items-center justify-between gap-3">
          {actions}
        </div>
      )}
    </div>
  );
};
