import React from 'react';

interface VyraLogoProps {
  className?: string;
  showWordmark?: boolean;
}

export function VyraLogo({ className = 'h-8 w-8', showWordmark = true }: VyraLogoProps) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="vyra-logo-gradient" x1="8" y1="10" x2="28" y2="28">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="55%" stopColor="#8B72FF" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
        </defs>
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          fill="#191B20"
          stroke="#30313A"
          strokeWidth="1.25"
        />
        <path
          d="M9.5 11L18 26L26.5 11"
          stroke="url(#vyra-logo-gradient)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="text-base font-semibold tracking-[0.14em] text-[#F5F5F7]">
          VYRA
        </span>
      )}
    </div>
  );
}
