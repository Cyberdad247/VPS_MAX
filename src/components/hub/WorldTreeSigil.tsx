import React from 'react';

interface WorldTreeSigilProps {
  className?: string;
}

export const WorldTreeSigil: React.FC<WorldTreeSigilProps> = ({
  className = 'w-10 h-10'
}) => (
  <svg
    viewBox="0 0 80 80"
    aria-hidden="true"
    className={`fill-none stroke-[#e6bd72] [stroke-width:1.35] drop-shadow-[0_0_8px_rgba(231,182,91,0.32)] shrink-0 ${className}`}
  >
    <circle cx="40" cy="40" r="35" />
    <path d="M40 66V32m0 9L22 24m18 8 15-18M39 51 18 39m23 8 22-25M19 63h42" />
    <circle cx="40" cy="13" r="3" />
    <circle cx="20" cy="23" r="3" />
    <circle cx="16" cy="39" r="3" />
    <circle cx="57" cy="15" r="3" />
    <circle cx="64" cy="22" r="3" />
  </svg>
);
