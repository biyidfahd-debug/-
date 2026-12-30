import React, { useId, useEffect, useState } from 'react';
import { FinancialThemeState } from '../utils/financialTheme';

interface DynamicBrandIconProps {
  theme: FinancialThemeState;
  size?: number;
  className?: string;
  interactiveBeat?: number;
}

/**
 * Live expressive animated budget-envelope app icon fusing the app's core
 * envelope-budgeting & balance-bars principle with variable facial animations
 * driven by the user's real financial situation.
 */
export const DynamicBrandIcon: React.FC<DynamicBrandIconProps> = ({
  theme,
  size = 34,
  className = '',
  interactiveBeat = 0,
}) => {
  const uid = useId().replace(/:/g, '');
  const [beat, setBeat] = useState(0);

  // Cycle variable micro-expressions every ~3s (faster on urgent tiers)
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const intervalMs =
      theme.tier === 'critical'
        ? 2200
        : theme.tier === 'caution'
        ? 2600
        : theme.tier === 'prosperous'
        ? 2900
        : 3400;
    const id = window.setInterval(() => {
      setBeat((prev) => (prev + 1) % 3);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [theme.tier]);

  const activePose = (beat + interactiveBeat) % 3;
  const pct = Math.max(4, Math.min(100, theme.clampedRemainingPct));
  const ringRadius = 214;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = ringCircumference * (1 - pct / 100);

  // Financial card + 3 bars + coin height reflect current balance strength
  const barScale = Math.max(0.16, Math.min(1, theme.healthScore / 100));
  const cardTopY = Math.round(154 + (98 - 154) * barScale);
  const barBaseY = cardTopY + 106;
  const bar1H = Math.round(18 + 30 * barScale);
  const bar2H = Math.round(24 + 46 * barScale);
  const bar3H = Math.round(16 + 64 * barScale);

  const envTopColor =
    theme.tier === 'critical'
      ? '#FFF1F2'
      : theme.tier === 'caution'
      ? '#FFFBEB'
      : theme.tier === 'moderate'
      ? '#F0F9FF'
      : '#FFFFFF';
  const envBottomColor =
    theme.tier === 'critical'
      ? '#FECDD3'
      : theme.tier === 'caution'
      ? '#FDE68A'
      : theme.tier === 'moderate'
      ? '#DBEAFE'
      : '#E2E8F0';

  const faceMotionClass =
    theme.tier === 'prosperous'
      ? 'fin-icon-face-prosperous'
      : theme.tier === 'balanced'
      ? 'fin-icon-face-balanced'
      : theme.tier === 'moderate'
      ? 'fin-icon-face-moderate'
      : theme.tier === 'caution'
      ? 'fin-icon-face-caution'
      : 'fin-icon-face-critical';

  // Eye gaze shifts for thoughtful / caution micro-expressions
  const eyeShiftX =
    theme.tier === 'moderate'
      ? activePose === 1
        ? 7
        : activePose === 2
        ? -7
        : 0
      : theme.tier === 'caution'
      ? activePose === 1
        ? 6
        : activePose === 2
        ? -6
        : 0
      : 0;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      aria-hidden="true"
      style={
        {
          '--fin-face-duration': `${theme.motionDurationMs}ms`,
          '--fin-face-amp': `${theme.motionAmpPx}px`,
          '--fin-face-tilt': `${theme.motionTiltDeg}deg`,
        } as React.CSSProperties
      }
      className={`shrink-0 transition-transform duration-300 select-none ${className}`}
    >
      <defs>
        <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={theme.iconVaultFrom} />
          <stop offset="52%" stopColor={theme.iconVaultMid} />
          <stop offset="100%" stopColor={theme.iconVaultTo} />
        </linearGradient>
        <linearGradient id={`${uid}-card`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={theme.iconCardFrom} />
          <stop offset="100%" stopColor={theme.iconCardTo} />
        </linearGradient>
        <linearGradient id={`${uid}-env`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={envTopColor} />
          <stop offset="100%" stopColor={envBottomColor} />
        </linearGradient>
        <linearGradient id={`${uid}-seal`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={theme.iconSealFrom} />
          <stop offset="100%" stopColor={theme.iconSealTo} />
        </linearGradient>
      </defs>

      {/* Rounded App Icon Base */}
      <rect width="512" height="512" rx="116" fill={`url(#${uid}-bg)`} />

      {/* Live Financial Health Ring Gauge */}
      <circle
        cx="256"
        cy="256"
        r={ringRadius}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.16"
        strokeWidth="14"
      />
      <circle
        cx="256"
        cy="256"
        r={ringRadius}
        fill="none"
        stroke={theme.iconRingStroke}
        strokeWidth="16"
        strokeLinecap="round"
        strokeDasharray={ringCircumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 256 256)"
        style={{
          transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1), stroke 500ms ease',
        }}
      />

      {/* Living Expressive Budget-Envelope Character */}
      <g className={faceMotionClass}>
        {/* Peeking Budget Card with Dynamic Strength Bars */}
        <rect
          x="128"
          y={cardTopY}
          width="256"
          height="162"
          rx="28"
          fill={`url(#${uid}-card)`}
          stroke="#FFFFFF"
          strokeOpacity="0.32"
          strokeWidth="4"
          style={{ transition: 'y 500ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
        <rect
          x="164"
          y={barBaseY - bar1H}
          width="26"
          height={bar1H}
          rx="8"
          fill="#FFFFFF"
          fillOpacity="0.82"
          style={{ transition: 'y 500ms ease, height 500ms ease' }}
        />
        <rect
          x="204"
          y={barBaseY - bar2H}
          width="26"
          height={bar2H}
          rx="8"
          fill="#FFFFFF"
          fillOpacity="0.92"
          style={{ transition: 'y 500ms ease, height 500ms ease' }}
        />
        <rect
          x="244"
          y={barBaseY - bar3H}
          width="26"
          height={bar3H}
          rx="8"
          fill="#FFFFFF"
          style={{ transition: 'y 500ms ease, height 500ms ease' }}
        />

        {/* Peeking Coin / Status Seal on the Financial Card */}
        {theme.tier === 'prosperous' && (
          <g className="fin-icon-sparkle">
            <circle cx="342" cy={cardTopY + 34} r="26" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="5" />
            <circle cx="342" cy={cardTopY + 34} r="14" fill="none" stroke="#FEF3C7" strokeWidth="4" />
          </g>
        )}
        {theme.tier === 'balanced' && (
          <g>
            <circle cx="342" cy={cardTopY + 34} r="22" fill={`url(#${uid}-seal)`} stroke="#FFFFFF" strokeWidth="4" />
            <path
              d={`M332 ${cardTopY + 34} L339 ${cardTopY + 41} L353 ${cardTopY + 26}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
        {theme.tier === 'moderate' && (
          <g>
            <circle cx="342" cy={cardTopY + 34} r="20" fill={`url(#${uid}-seal)`} stroke="#FFFFFF" strokeWidth="4" />
            <path
              d={`M332 ${cardTopY + 34} Q338 ${cardTopY + 27} 343 ${cardTopY + 34} T352 ${cardTopY + 34}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Envelope Pocket Body + Crease Flap */}
        <rect
          x="96"
          y="196"
          width="320"
          height="206"
          rx="40"
          fill={`url(#${uid}-env)`}
          stroke="#FFFFFF"
          strokeWidth="6"
        />
        <path
          d="M112 212 L256 266 L400 212"
          fill="none"
          stroke={theme.primaryHex}
          strokeOpacity="0.28"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 1. PROSPEROUS: Joyful eyes, wink beat, rosy cheeks & celebratory stars */}
        {theme.tier === 'prosperous' && (
          <g>
            <path
              d="M180 262 Q204 242 226 258"
              fill="none"
              stroke="#0F172A"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M286 258 Q308 242 332 262"
              fill="none"
              stroke="#0F172A"
              strokeWidth="10"
              strokeLinecap="round"
            />

            {activePose === 0 ? (
              <g>
                <path
                  d="M184 296 Q205 270 226 296"
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="13"
                  strokeLinecap="round"
                />
                <path
                  d="M286 296 Q307 270 328 296"
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="13"
                  strokeLinecap="round"
                />
              </g>
            ) : activePose === 1 ? (
              <g>
                <path
                  d="M184 296 Q205 270 226 296"
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="13"
                  strokeLinecap="round"
                />
                <circle cx="307" cy="294" r="16" fill="#0F172A" />
                <circle cx="313" cy="287" r="5.5" fill="#FFFFFF" />
              </g>
            ) : (
              <g className="fin-icon-eye-blink">
                <circle cx="205" cy="294" r="16" fill="#0F172A" />
                <circle cx="307" cy="294" r="16" fill="#0F172A" />
                <circle cx="211" cy="287" r="5.5" fill="#FFFFFF" />
                <circle cx="313" cy="287" r="5.5" fill="#FFFFFF" />
              </g>
            )}

            <ellipse cx="168" cy="318" rx="18" ry="10" fill="#FB7185" opacity="0.58" />
            <ellipse cx="344" cy="318" rx="18" ry="10" fill="#FB7185" opacity="0.58" />

            <path
              d="M206 332 Q256 382 306 332 Z"
              fill="#FFFFFF"
              stroke="#0F172A"
              strokeWidth="10"
              strokeLinejoin="round"
            />
            <path d="M222 350 Q256 368 290 350" fill="#FB7185" />

            <polygon
              points="108,140 115,157 132,164 115,171 108,188 101,171 84,164 101,157"
              fill="#FBBF24"
              className="fin-icon-sparkle"
            />
            <polygon
              points="402,136 408,150 422,156 408,162 402,176 396,162 382,156 396,150"
              fill="#34D399"
              className="fin-icon-sparkle"
            />
          </g>
        )}

        {/* 2. BALANCED: Friendly calm eyes with blink & warm smile */}
        {theme.tier === 'balanced' && (
          <g>
            <path
              d="M180 264 Q203 252 226 262"
              fill="none"
              stroke="#0F172A"
              strokeWidth="9.5"
              strokeLinecap="round"
            />
            <path
              d="M286 262 Q309 252 332 264"
              fill="none"
              stroke="#0F172A"
              strokeWidth="9.5"
              strokeLinecap="round"
            />

            {activePose === 2 ? (
              <g>
                <path
                  d="M187 296 Q205 276 223 296"
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d="M289 296 Q307 276 325 296"
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              <g className="fin-icon-eye-blink">
                <ellipse cx="205" cy="296" rx="14.5" ry="18" fill="#0F172A" />
                <ellipse cx="307" cy="296" rx="14.5" ry="18" fill="#0F172A" />
                <circle cx="211" cy="288" r="5.5" fill="#FFFFFF" />
                <circle cx="313" cy="288" r="5.5" fill="#FFFFFF" />
              </g>
            )}

            <ellipse cx="170" cy="320" rx="16" ry="9" fill="#FB7185" opacity="0.42" />
            <ellipse cx="342" cy="320" rx="16" ry="9" fill="#FB7185" opacity="0.42" />

            <path
              d={
                activePose === 1
                  ? 'M206 336 Q256 378 306 336'
                  : 'M210 338 Q256 374 302 338'
              }
              fill="none"
              stroke="#0F172A"
              strokeWidth="12"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* 3. MODERATE: Thoughtful eyes scanning left/right, raised brow & wavy mouth */}
        {theme.tier === 'moderate' && (
          <g>
            <path
              d="M178 266 L228 270"
              fill="none"
              stroke="#0F172A"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d="M284 256 Q309 240 334 258"
              fill="none"
              stroke="#0F172A"
              strokeWidth="10"
              strokeLinecap="round"
            />

            <g className="fin-icon-eye-blink">
              <ellipse cx={205 + eyeShiftX} cy="298" rx="14.5" ry="17" fill="#0F172A" />
              <ellipse cx={307 + eyeShiftX} cy="298" rx="14.5" ry="17" fill="#0F172A" />
              <circle cx={210 + eyeShiftX} cy="291" r="5" fill="#FFFFFF" />
              <circle cx={312 + eyeShiftX} cy="291" r="5" fill="#FFFFFF" />
            </g>

            <path
              d={
                activePose === 2
                  ? 'M220 344 L292 344'
                  : 'M214 344 Q238 332 258 344 T300 342'
              }
              fill="none"
              stroke="#0F172A"
              strokeWidth="11"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* 4. CAUTION: Worried brows, darting attentive eyes, tense mouth & sweat drop */}
        {theme.tier === 'caution' && (
          <g>
            <path
              d="M178 270 L228 254"
              fill="none"
              stroke="#0F172A"
              strokeWidth="11"
              strokeLinecap="round"
            />
            <path
              d="M334 270 L284 254"
              fill="none"
              stroke="#0F172A"
              strokeWidth="11"
              strokeLinecap="round"
            />

            <circle cx="205" cy="298" r="17" fill="#FFFFFF" stroke="#0F172A" strokeWidth="6.5" />
            <circle cx="307" cy="298" r="17" fill="#FFFFFF" stroke="#0F172A" strokeWidth="6.5" />
            <circle cx={205 + eyeShiftX} cy="298" r="8" fill="#0F172A" />
            <circle cx={307 + eyeShiftX} cy="298" r="8" fill="#0F172A" />

            <path
              d={
                activePose === 1
                  ? 'M216 350 Q256 334 296 350'
                  : 'M210 350 Q234 334 256 348 Q278 362 302 346'
              }
              fill="none"
              stroke="#0F172A"
              strokeWidth="11"
              strokeLinecap="round"
            />

            <path
              d="M378 228 Q390 250 378 266 Q366 250 378 228 Z"
              fill="#38BDF8"
              stroke="#0284C7"
              strokeWidth="3.5"
              className="fin-icon-sweat"
            />
          </g>
        )}

        {/* 5. CRITICAL: Alarmed brows, wide alert eyes, urgent mouth, sweat drop & SOS badge */}
        {theme.tier === 'critical' && (
          <g>
            <path
              d="M176 254 L230 272"
              fill="none"
              stroke="#0F172A"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M336 254 L282 272"
              fill="none"
              stroke="#0F172A"
              strokeWidth="12"
              strokeLinecap="round"
            />

            <circle cx="205" cy="300" r="18" fill="#FFFFFF" stroke="#0F172A" strokeWidth="6.5" />
            <circle cx="307" cy="300" r="18" fill="#FFFFFF" stroke="#0F172A" strokeWidth="6.5" />
            <circle cx="205" cy="300" r="7.5" fill="#0F172A" />
            <circle cx="307" cy="300" r="7.5" fill="#0F172A" />

            {activePose === 1 ? (
              <ellipse cx="256" cy="350" rx="20" ry="13" fill="#0F172A" />
            ) : (
              <path
                d="M208 360 Q256 326 304 360"
                fill="none"
                stroke="#0F172A"
                strokeWidth="12"
                strokeLinecap="round"
              />
            )}

            <path
              d="M378 226 Q390 248 378 264 Q366 248 378 226 Z"
              fill="#38BDF8"
              stroke="#0284C7"
              strokeWidth="3.5"
              className="fin-icon-sweat"
            />
            <g className="fin-icon-sparkle">
              <circle cx="134" cy="176" r="24" fill="#FB7185" stroke="#FFFFFF" strokeWidth="4" />
              <line x1="134" y1="164" x2="134" y2="180" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
              <circle cx="134" cy="189" r="3.5" fill="#FFFFFF" />
            </g>
          </g>
        )}
      </g>
    </svg>
  );
};
