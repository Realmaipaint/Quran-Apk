import React, { useMemo } from 'react';
import type { Lang } from '../lib/types';
import { tt } from '../lib/i18n';

interface SplashScreenProps {
  visible: boolean;
  exiting: boolean;
  message: string;
  busy: boolean;
  retry: boolean;
  lang: Lang;
  onRetry: () => void;
}

const ORBIT_DOTS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * 2 * Math.PI;
  const cx = (80 + 92 * Math.cos(angle)).toFixed(1);
  const cy = (80 + 92 * Math.sin(angle)).toFixed(1);
  return {
    cx,
    cy,
    r: i % 3 === 0 ? 2.6 : 1.8,
    delay: `${(1.1 + i * 0.06).toFixed(2)}s`,
  };
});

export const SplashScreen: React.FC<SplashScreenProps> = ({
  visible,
  exiting,
  message,
  busy,
  retry,
  lang,
  onRetry,
}) => {
  const dustParticles = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        left: `${((i * 37 + 13) % 94) + 3}%`,
        size: `${(3 + ((i * 19) % 5)).toFixed(1)}px`,
        delay: `${((i * 0.31) % 4.5).toFixed(2)}s`,
        duration: `${(4 + ((i * 0.43) % 3.8)).toFixed(2)}s`,
      })),
    []
  );

  if (!visible) return null;

  const titleText = lang === 'ar' ? 'القرآن الكريم' : "Al-Qur'an";

  return (
    <div id="splash" className={exiting ? 'out' : ''}>
      <div className="sp-fx" aria-hidden="true">
        <svg className="sp-star s1" viewBox="-100 -100 200 200">
          <g fill="none" stroke="currentColor" strokeWidth="1.2">
            <rect x="-62" y="-62" width="124" height="124" />
            <rect x="-62" y="-62" width="124" height="124" transform="rotate(45)" />
            <circle r="44" />
            <circle r="86" strokeDasharray="2 6" />
          </g>
        </svg>
        <svg className="sp-star s2" viewBox="-100 -100 200 200">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="-62" y="-62" width="124" height="124" />
            <rect x="-62" y="-62" width="124" height="124" transform="rotate(45)" />
            <circle r="70" />
          </g>
        </svg>
        <div className="sp-dust">
          {dustParticles.map((p) => (
            <i
              key={p.id}
              style={{
                left: p.left,
                width: p.size,
                height: p.size,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </div>
      </div>

      <div className="sp-mark" aria-hidden="true">
        <div className="sp-glow" />
        <div className="sp-pulse" />
        <div className="sp-pulse p2" />
        <svg className="sp-logo" viewBox="0 0 160 160" width="190" height="190">
          <g className="lg-orbit" fill="#C69B2C">
            {ORBIT_DOTS.map((d, idx) => (
              <circle
                key={idx}
                className="orb-d"
                style={{ animationDelay: d.delay }}
                cx={d.cx}
                cy={d.cy}
                r={d.r}
              />
            ))}
          </g>
          <image className="lg-disc" href="./logo.svg" x="6" y="6" width="148" height="148" />
          <g transform="translate(146 22)">
            <path className="spark sk1" d="M0-8L2.4-2.4 8 0 2.4 2.4 0 8-2.4 2.4-8 0-2.4-2.4Z" fill="#C69B2C" />
          </g>
          <g transform="translate(14 124)">
            <path className="spark sk2" d="M0-6L1.8-1.8 6 0 1.8 1.8 0 6-1.8 1.8-6 0-1.8-1.8Z" fill="#C69B2C" />
          </g>
          <g transform="translate(138 138)">
            <path className="spark sk3" d="M0-5L1.5-1.5 5 0 1.5 1.5 0 5-1.5 1.5-5 0-1.5-1.5Z" fill="#0B5B1B" />
          </g>
        </svg>
      </div>

      <h1 className="sp-name" aria-label={titleText}>
        {lang === 'ar' ? (
          <span style={{ animationDelay: '1.05s' }}>{titleText}</span>
        ) : (
          titleText.split('').map((ch, i) => (
            <span key={i} style={{ animationDelay: `${(1.05 + i * 0.07).toFixed(2)}s` }}>
              {ch}
            </span>
          ))
        )}
      </h1>

      <p id="sp-msg">{message}</p>
      {busy && (
        <div className="sp-bar-wrap">
          <i />
        </div>
      )}
      {retry && (
        <button
          id="sp-retry"
          onClick={onRetry}
          className="mt-2 px-6 py-2.5 rounded-full bg-[var(--green)] text-[var(--on-green)] font-medium text-sm active:scale-95 transition-transform"
        >
          {tt(lang, 'try_again')}
        </button>
      )}
    </div>
  );
};
