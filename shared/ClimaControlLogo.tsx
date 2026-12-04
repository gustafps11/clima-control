import React from 'react';

interface ClimaControlLogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
  inverted?: boolean;
}

export const ClimaControlLogo: React.FC<ClimaControlLogoProps> = ({
  size = 40,
  showText = true,
  subtitle = 'HVAC Gestão & Campo',
  inverted = false,
}) => {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Logo ClimaControl"
      >
        <defs>
          <linearGradient id="climaShieldGrad" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>

        {/* Escudo Azul */}
        <path
          d="M32 4L10 13.5V30.5C10 45.2 19.4 58.3 32 62C44.6 58.3 54 45.2 54 30.5V13.5L32 4Z"
          fill="url(#climaShieldGrad)"
          stroke="#93C5FD"
          strokeWidth="2"
        />

        {/* Floco de Neve Estilizado */}
        <g stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round">
          <line x1="26" y1="20" x2="26" y2="42" />
          <line x1="16.5" y1="25.5" x2="35.5" y2="36.5" />
          <line x1="16.5" y1="36.5" x2="35.5" y2="25.5" />
          <path d="M23.5 22.5L26 25L28.5 22.5" />
          <path d="M23.5 39.5L26 37L28.5 39.5" />
        </g>

        {/* Seta Ascendente Azul Celeste */}
        <path
          d="M33 41L41 33L45 37L51 23"
          stroke="#38BDF8"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M44.5 23H51V29.5"
          stroke="#38BDF8"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showText && (
        <div className="flex flex-col leading-tight">
          <span
            className={`text-lg font-extrabold tracking-tight ${
              inverted ? 'text-white' : 'text-[#1E3A8A]'
            }`}
          >
            Clima<span className={inverted ? 'text-[#7DD3FC]' : 'text-[#0284C7]'}>Control</span>
          </span>
          {subtitle && (
            <span
              className={`text-[11px] font-medium ${
                inverted ? 'text-blue-200' : 'text-slate-500'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
