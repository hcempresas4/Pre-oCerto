import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <svg
        width={compact ? 26 : 30}
        height={compact ? 26 : 30}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="40" height="40" rx="10" fill="#0B2545" />
        <path
          d="M11.5 13C11.5 11.343 12.843 10 14.5 10H22.879C23.675 10 24.438 10.316 25 10.879L29.621 15.5C30.184 16.062 30.5 16.825 30.5 17.621V27C30.5 28.657 29.157 30 27.5 30H14.5C12.843 30 11.5 28.657 11.5 27V13Z"
          fill="#FFFFFF"
        />
        <path
          d="M16.5 20.75L19.1 23.35L24.75 17.5"
          stroke="#059669"
          strokeWidth="2.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25.2" cy="14.2" r="1.5" fill="#1D4ED8" />
      </svg>
      <span
        className={`font-display font-bold tracking-tight text-[#0B2545] ${
          compact ? 'text-[17px]' : 'text-[19px]'
        }`}
      >
        Preço<span className="text-[#1D4ED8]">Certo</span>
      </span>
    </span>
  );
};
