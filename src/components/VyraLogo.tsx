import React, { useId } from 'react';

interface VyraLogoProps {
  className?: string;
  showWordmark?: boolean;
}

/**
 * VYRA mark: a split-blade V.
 * Two folded ribbon blades meet at a negative-space notch and stop
 * short of a shared point, so the silhouette stays readable at 16px.
 * Left blade runs cyan into violet, right blade violet into pink,
 * with a light facet on the left fold and a shadow facet on the right.
 */
export function VyraLogo({ className = 'h-8 w-8', showWordmark = true }: VyraLogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const leftId = `vyra-blade-left-${uid}`;
  const rightId = `vyra-blade-right-${uid}`;

  return (
    <div className="group inline-flex select-none items-center gap-3">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`vyra-logo-mark ${className} transition-transform duration-500 ease-out group-hover:scale-105`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={leftId} x1="4" y1="6" x2="20" y2="33" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="58%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#8B72FF" />
          </linearGradient>
          <linearGradient id={rightId} x1="20" y1="33" x2="36" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8B72FF" />
            <stop offset="55%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
        </defs>

        {/* Left blade */}
        <path d="M4 6H13L20 23L17.2 33L4 6Z" fill={`url(#${leftId})`} />
        {/* Right blade */}
        <path d="M36 6H27L20 23L22.8 33L36 6Z" fill={`url(#${rightId})`} />

        {/* Fold facets: light catching the left fold, shadow on the right */}
        <path d="M8.6 6H13L20 23L17.2 33L12.4 19.6L8.6 6Z" fill="#FFFFFF" opacity="0.10" />
        <path d="M31.4 6H27L20 23L22.8 33L27.6 19.6L31.4 6Z" fill="#0B0618" opacity="0.16" />

        {/* Inner edge highlight along the notch */}
        <path
          d="M13 6L20 23L27 6"
          stroke="#FFFFFF"
          strokeOpacity="0.35"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className="inline-flex items-baseline gap-1.5">
          <span className="text-base font-semibold tracking-[0.18em] text-[#F5F5F7]">
            VYRA
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 translate-y-[-1px] rounded-full bg-gradient-to-r from-[#22D3EE] via-[#8B72FF] to-[#F472B6]"
          />
        </span>
      )}
    </div>
  );
}
