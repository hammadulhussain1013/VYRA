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
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          fill="#EFF6FF"
          stroke="#BFDBFE"
          strokeWidth="1.25"
        />
        <path
          d="M9.5 11.5L18 26.5L26.5 11.5"
          stroke="#2563EB"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13.75 11.5L18 19L22.25 11.5"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="11.5" r="1.5" fill="#0B1F3A" />
      </svg>
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span className="text-base font-semibold tracking-[0.14em] text-[#0B1F3A]">
            VYRA
          </span>
          <span className="text-[10px] font-medium tracking-wide text-[#5B6B82] mt-0.5">
            Your photos, your business.
          </span>
        </div>
      )}
    </div>
  );
}
