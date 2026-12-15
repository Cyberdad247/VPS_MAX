import React, { useRef } from 'react';

interface SpatialTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTiltDeg?: number;
  liftPx?: number;
  onClick?: () => void;
  ariaLabel?: string;
}

export const SpatialTiltCard: React.FC<SpatialTiltCardProps> = ({
  children,
  className = '',
  maxTiltDeg = 7,
  liftPx = 4,
  onClick,
  ariaLabel
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

    const rx = (0.5 - py) * (maxTiltDeg * 2);
    const ry = (px - 0.5) * (maxTiltDeg * 2);

    el.style.setProperty('--tilt-rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--tilt-ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--tilt-ty', `${(-liftPx).toFixed(1)}px`);
    el.style.setProperty('--tilt-tz', '18px');
    el.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--tilt-glare', '1');
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--tilt-ty', '0px');
    el.style.setProperty('--tilt-tz', '0px');
    el.style.setProperty('--tilt-glare', '0');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      ref={cardRef}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`spatial-tilt-card overflow-hidden ${onClick ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400' : ''} ${className}`}
    >
      <div aria-hidden="true" className="spatial-tilt-sheen" />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
