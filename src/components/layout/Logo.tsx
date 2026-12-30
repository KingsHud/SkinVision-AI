import React from 'react';

interface LogoProps {
  size?: number;
}

// A dermatoscope lens: outer glass, inner ring, focus point
const Logo: React.FC<LogoProps> = ({ size = 40 }) => (
  <span
    className="relative inline-flex flex-shrink-0 items-center justify-center rounded-full"
    style={{ width: size, height: size }}
    aria-hidden="true"
  >
    <svg viewBox="0 0 40 40" width={size} height={size}>
      <defs>
        <linearGradient id="sv-logo-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5EEAD4" />
          <stop offset="0.55" stopColor="#12A07B" />
          <stop offset="1" stopColor="#08604A" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill="url(#sv-logo-fill)" />
      <circle cx="20" cy="20" r="11.5" fill="none" stroke="#ECFDF5" strokeWidth="2.4" opacity="0.95" />
      <circle cx="20" cy="20" r="4.2" fill="#ECFDF5" />
      <path d="M8.5 14.5a13 13 0 0 1 7-7" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.7" />
    </svg>
  </span>
);

export default Logo;
