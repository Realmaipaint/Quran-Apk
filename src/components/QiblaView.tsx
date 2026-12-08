import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, MapPin } from 'lucide-react';
import type { Lang, LocationData } from '../lib/types';
import { tt } from '../lib/i18n';
import { distanceKm, qiblaBearing, toAr } from '../lib/quranLib';
import kaabaPhoto from '../assets/images/holy_kaaba_photo_1796717654322.jpg';

interface QiblaViewProps {
  lang: Lang;
  location: LocationData | null;
  onBackHome: () => void;
  onOpenLocation: () => void;
  onToast: (msg: string) => void;
}

const DIR_KEYS = ['dir_N', 'dir_NE', 'dir_E', 'dir_SE', 'dir_S', 'dir_SW', 'dir_W', 'dir_NW'];

export const QiblaView: React.FC<QiblaViewProps> = ({
  lang,
  location,
  onBackHome,
  onOpenLocation,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [heading, setHeading] = useState<number | null>(null);
  const [compassStatus, setCompassStatus] = useState<string>('');
  const [aligned, setAligned] = useState(false);
  const handlerRef = useRef<((e: DeviceOrientationEvent) => void) | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const alignedRef = useRef(false);

  const stopCompass = () => {
    if (handlerRef.current) {
      window.removeEventListener('deviceorientationabsolute' as any, handlerRef.current, true);
      window.removeEventListener('deviceorientation', handlerRef.current, true);
      handlerRef.current = null;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  useEffect(() => {
    return () => stopCompass();
  }, []);

  const bearing = location ? qiblaBearing(location.lat, location.lng) : 0;
  const km = location ? Math.round(distanceKm(location.lat, location.lng)) : 0;
  const dirLabel = tt(lang, DIR_KEYS[Math.round(bearing / 45) % 8]);

  const startCompass = () => {
    const enable = () => {
      stopCompass();
      let smoothHeading: number | null = null;
      const handler = (e: DeviceOrientationEvent) => {
        const anyEvt = e as any;
        let hd: number | null = null;
        if (typeof anyEvt.webkitCompassHeading === 'number' && !isNaN(anyEvt.webkitCompassHeading)) {
          hd = anyEvt.webkitCompassHeading;
        } else if (e.alpha != null && (e.absolute === true || e.type === 'deviceorientationabsolute')) {
          hd = (360 - e.alpha) % 360;
        }
        if (hd == null) return;
        const ang = (screen.orientation && screen.orientation.angle) || 0;
        hd = (hd + ang) % 360;
        if (smoothHeading == null) smoothHeading = hd;
        else {
          const d = ((hd - smoothHeading + 540) % 360) - 180;
          smoothHeading = (smoothHeading + d * 0.25 + 360) % 360;
        }
        setHeading(smoothHeading);
        const diff = Math.abs(((bearing - smoothHeading + 540) % 360) - 180);
        const ok = diff < 4;
        setAligned(ok);
        if (ok) {
          setCompassStatus(tt(lang, 'facing_qibla'));
          if (!alignedRef.current && navigator.vibrate) navigator.vibrate(40);
        } else {
          const turnDir = ((bearing - smoothHeading + 360) % 360) > 180 ? tt(lang, 'left') : tt(lang, 'right');
          setCompassStatus(tt(lang, 'turn_dir', turnDir, Math.round(diff)));
        }
        alignedRef.current = ok;
      };

      handlerRef.current = handler;
      window.addEventListener('deviceorientationabsolute' as any, handler, true);
      window.addEventListener('deviceorientation', handler, true);
      setCompassStatus(tt(lang, 'finding_compass'));
      timerRef.current = window.setTimeout(() => {
        if (smoothHeading == null) {
          setCompassStatus(tt(lang, 'no_compass', Math.round(bearing)));
        }
      }, 3000);
    };

    const DOE = DeviceOrientationEvent as any;
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DOE.requestPermission === 'function') {
      DOE.requestPermission().then(
        (r: string) => {
          if (r === 'granted') enable();
          else onToast(tt(lang, 'compass_denied'));
        },
        () => onToast(tt(lang, 'compass_err'))
      );
    } else {
      enable();
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--tint)]">
      <header
        className="mint-header px-4 pb-5"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onBackHome}
            aria-label={tt(lang, 'back_home')}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>
          <h1 className="text-base font-bold text-[var(--green2)]">{tt(lang, 'qibla_label')}</h1>
          <span className="w-11" />
        </div>
      </header>

      <div className="flex-1 bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-6 pb-24">
        <div className="max-w-lg mx-auto">
          {!location ? (
            <div className="surah-card rounded-2xl p-8 text-center">
              <div className="w-24 h-24 rounded-full overflow-hidden mx-auto border-2 border-[var(--gold)] shadow-md">
                <img src={kaabaPhoto} alt="الكعبة المشرفة" className="w-full h-full object-cover" />
              </div>
              <p className="text-sm text-[var(--mute)] mt-3 mb-5">{tt(lang, 'set_loc_qibla')}</p>
              <button
                onClick={onOpenLocation}
                className="min-h-[44px] px-6 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-semibold inline-flex items-center gap-2"
              >
                <MapPin className="w-4 h-4" />
                <span>{tt(lang, 'get_location')}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <svg
                className="w-[min(76vw,300px)] h-[min(76vw,300px)]"
                viewBox="0 0 300 300"
                aria-label={tt(lang, 'qibla_compass')}
              >
                <defs>
                  <clipPath id="kaabaCenterClip">
                    <circle cx="150" cy="150" r="24" />
                  </clipPath>
                  <clipPath id="kaabaPointerClip">
                    <circle cx="150" cy="74" r="14" />
                  </clipPath>
                </defs>
                <circle cx="150" cy="150" r="144" fill="var(--paper)" stroke="var(--gold)" strokeWidth="5" />
                <circle cx="150" cy="150" r="100" fill="none" stroke="var(--line)" strokeWidth="1" />
                <g transform={heading !== null ? `rotate(${(-heading).toFixed(1)} 150 150)` : undefined}>
                  {Array.from({ length: 36 }, (_, idx) => {
                    const a = idx * 10;
                    const big = a % 90 === 0;
                    const mid = a % 30 === 0;
                    return (
                      <line
                        key={a}
                        x1="150"
                        y1="14"
                        x2="150"
                        y2={big ? 32 : mid ? 28 : 22}
                        stroke={big ? 'var(--green)' : 'var(--mute)'}
                        strokeWidth={big ? 2.5 : 1.2}
                        transform={`rotate(${a} 150 150)`}
                      />
                    );
                  })}
                  {[
                    ['N', 0],
                    ['E', 90],
                    ['S', 180],
                    ['W', 270],
                  ].map(([lbl, deg]) => (
                    <text
                      key={lbl}
                      x="150"
                      y="58"
                      textAnchor="middle"
                      fontSize="17"
                      fontWeight="600"
                      fill={lbl === 'N' ? 'var(--danger)' : 'var(--ink)'}
                      transform={`rotate(${deg} 150 150)`}
                    >
                      {lbl}
                    </text>
                  ))}
                  <g transform={`rotate(${bearing} 150 150)`}>
                    <line x1="150" y1="126" x2="150" y2="88" stroke="var(--gold)" strokeWidth="2.5" />
                    <circle cx="150" cy="74" r="15.5" fill="var(--gold)" />
                    <image
                      href={kaabaPhoto}
                      x="136"
                      y="60"
                      width="28"
                      height="28"
                      preserveAspectRatio="xMidYMid slice"
                      clipPath="url(#kaabaPointerClip)"
                    />
                  </g>
                </g>
                <circle cx="150" cy="150" r="26" fill="var(--gold)" />
                <image
                  href={kaabaPhoto}
                  x="126"
                  y="126"
                  width="48"
                  height="48"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath="url(#kaabaCenterClip)"
                />
                <path d="M150 0l-10 18h20z" fill={aligned ? 'var(--green)' : 'var(--gold)'} />
              </svg>

              <div className="mt-3 rounded-2xl bg-[var(--mint)] px-5 py-3 flex items-center gap-3.5 border border-[var(--gold)]/30">
                <div className="w-12 h-12 rounded-xl overflow-hidden border border-[var(--gold)] shrink-0 shadow-sm">
                  <img src={kaabaPhoto} alt="الكعبة المشرفة" className="w-full h-full object-cover" />
                </div>
                <div className="text-start">
                  <div className="text-xs text-[var(--ink)]">{tt(lang, 'qibla_direction')}</div>
                  <div className="text-2xl font-bold text-[var(--green)] tabular-nums leading-tight">
                    {isAr ? `${toAr(Math.round(bearing))}°` : `${Math.round(bearing)}°`}
                  </div>
                  <div className="text-xs font-medium text-[var(--ink)]">{dirLabel}</div>
                </div>
              </div>

              <div
                className={`text-xs mt-2.5 text-center ${
                  aligned ? 'text-[var(--green)] font-bold' : 'text-[var(--mute)]'
                }`}
              >
                {compassStatus ||
                  `${location.name} · ${isAr ? toAr(km) : km.toLocaleString()}${tt(lang, 'km_to_kaaba')}`}
              </div>

              <div className="w-full grid grid-cols-2 gap-2.5 mt-4">
                <button
                  onClick={onOpenLocation}
                  className="min-h-[44px] rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4" />
                  <span>{tt(lang, 'get_location')}</span>
                </button>
                <button
                  onClick={startCompass}
                  className="min-h-[44px] rounded-full border border-[var(--line)] bg-[var(--card)] text-[var(--green2)] text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Compass className="w-4 h-4" />
                  <span>{tt(lang, 'compass_btn')}</span>
                </button>
              </div>

              <p className="text-xs text-[var(--mute)] text-center mt-4 leading-relaxed">
                {tt(lang, 'qibla_hint')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
