import React from 'react';
import { BookOpen, Headphones, Compass, CircleDot, MapPin, Play, Settings, Search } from 'lucide-react';
import type { Ayah, Lang, LocationData, ReadProgress, Surah } from '../lib/types';
import { tt } from '../lib/i18n';
import { dayAyahNumber, nextPrayer, prayerTimes, shortArabicSurahName, toAr } from '../lib/quranLib';
import type { PrayerKey } from '../lib/quranLib';
import { SurahCalligraphy } from './SurahCalligraphy';

interface HomeViewProps {
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  lastAyahNum: number;
  readProgress: ReadProgress;
  location: LocationData | null;
  method: string;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  onOpenReader: (page: number, ayahNum?: number, autoPlay?: boolean) => void;
  onOpenQibla: () => void;
  onOpenTasbih: () => void;
  onOpenPrayerPage: () => void;
  onOpenLocationSheet: () => void;
  onPlayAyah: (ayahNum: number, endNum?: number) => void;
}

const PRAYERS: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function fmtHHMM(d: Date): string {
  if (!Number.isFinite(d.getTime())) return '--:--';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  lang,
  surahs,
  ayahs,
  lastAyahNum,
  readProgress,
  location,
  method,
  onOpenSettings,
  onOpenSearch,
  onOpenReader,
  onOpenQibla,
  onOpenTasbih,
  onOpenPrayerPage,
  onOpenLocationSheet,
  onPlayAyah,
}) => {
  const isAr = lang === 'ar';
  const lastAyah = ayahs[(lastAyahNum || 1) - 1] || ayahs[0];
  const lastSurah = surahs[lastAyah.s - 1];
  const pct = Math.min(100, Math.round((100 * readProgress.all.length) / 604));

  const dayN = dayAyahNumber();
  const dayAyah = ayahs[dayN - 1] || ayahs[0];
  const daySurah = surahs[dayAyah.s - 1];

  const now = new Date();
  const pt = location ? prayerTimes(now, location.lat, location.lng, method) : null;
  const np = location ? nextPrayer(now, location.lat, location.lng, method) : null;

  const countdownText = (t: Date) => {
    const m = Math.max(0, Math.round((t.getTime() - now.getTime()) / 60000));
    const h = Math.floor(m / 60);
    return `${h ? h + tt(lang, 'hr_unit') : ''}${m % 60}${tt(lang, 'min_unit')}`;
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--tint)]">
      {/* Signature Mint-Green Gradient Header */}
      <header
        className="mint-header px-4 pb-6"
        style={{ paddingTop: 'calc(var(--safe-t) + 12px)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onOpenSearch}
            aria-label={tt(lang, 'tab_find')}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors active:scale-95"
          >
            <Search className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center">
            <img
              src="./logo.svg"
              alt="القرآن الكريم"
              className="h-14 w-auto object-contain select-none"
            />
          </div>

          <button
            onClick={onOpenSettings}
            aria-label={tt(lang, 'settings_title')}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors active:scale-95"
          >
            <Settings className="w-[22px] h-[22px]" />
          </button>
        </div>

        <div className="max-w-4xl mx-auto text-center mt-2">
          <p className="text-[15px] font-bold text-[var(--green2)]">{tt(lang, 'welcome')}</p>
          <p className="text-xs text-[var(--green2)]/80 mt-0.5">{tt(lang, 'read_noble')}</p>
        </div>
      </header>

      {/* Cream / Ivory Rounded Sheet */}
      <div className="flex-1 bg-[var(--bg)] rounded-t-[28px] -mt-3 px-4 pt-5 pb-24">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Top Grid: Continue Reading Hero + Quick Actions */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Hero Continue Reading */}
            <div className="md:col-span-7 rounded-2xl bg-[var(--green)] text-[var(--on-green)] p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs opacity-85">
                    {isAr ? `سورة ${shortArabicSurahName(lastSurah.name)}` : lastSurah.en} ·{' '}
                    {tt(lang, 'ayah_word')} {isAr ? toAr(lastAyah.a) : lastAyah.a} ·{' '}
                    {tt(lang, 'page_word')} {isAr ? toAr(lastAyah.p) : lastAyah.p}
                  </div>
                  <div className="mt-1">
                    <SurahCalligraphy
                      surahNumber={lastSurah.n}
                      className="text-[32px] text-[var(--on-green)]"
                    />
                  </div>
                </div>
                <svg
                  width="92"
                  height="58"
                  viewBox="0 0 120 74"
                  aria-hidden="true"
                  className="shrink-0 hero-float"
                >
                  <path d="M60 62L16 70 40 60h40l24 10z" fill="#8A5A2B" />
                  <path
                    d="M60 14C48 6 28 6 12 12v44c16-6 36-6 48 2z"
                    fill="#FCF8E3"
                    stroke="#C69B2C"
                    strokeWidth="2"
                  />
                  <path
                    d="M60 14C72 6 92 6 108 12v44c-16-6-36-6-48 2z"
                    fill="#FCF8E3"
                    stroke="#C69B2C"
                    strokeWidth="2"
                  />
                  <path d="M60 14v44" stroke="#C69B2C" strokeWidth="2" />
                  <path
                    d="M22 22c10-2 22-1 32 3M22 31c10-2 22-1 32 3M22 40c10-2 22-1 32 3M98 22c-10-2-22-1-32 3M98 31c-10-2-22-1-32 3M98 40c-10-2-22-1-32 3"
                    stroke="#0B5B1B"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="mt-3">
                <button
                  onClick={() => onOpenReader(lastAyah.p, lastAyah.n)}
                  className="w-full min-h-[44px] rounded-full bg-white/20 hover:bg-white/25 border border-white/35 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{tt(lang, 'continue_reading')}</span>
                </button>
                <div className="h-1.5 rounded-full bg-white/25 mt-3 overflow-hidden">
                  <div
                    className="h-full bg-white rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[11px] opacity-90 text-center mt-1.5 tabular-nums">
                  {tt(lang, 'progress_pct')} {isAr ? toAr(pct) : pct}%
                </div>
              </div>
            </div>

            {/* Quick 4 Tiles */}
            <div className="md:col-span-5 grid grid-cols-4 md:grid-cols-2 gap-2.5">
              {[
                {
                  key: 'read',
                  label: tt(lang, 'quran_label'),
                  Icon: BookOpen,
                  onClick: () => onOpenReader(lastAyah.p, lastAyah.n),
                },
                {
                  key: 'audio',
                  label: tt(lang, 'audio_label'),
                  Icon: Headphones,
                  onClick: () => {
                    onOpenReader(lastAyah.p, lastAyah.n);
                    onPlayAyah(lastAyah.n);
                  },
                },
                {
                  key: 'qibla',
                  label: tt(lang, 'qibla_label'),
                  Icon: Compass,
                  onClick: onOpenQibla,
                },
                {
                  key: 'tasbih',
                  label: tt(lang, 'tasbih_label'),
                  Icon: CircleDot,
                  onClick: onOpenTasbih,
                },
              ].map(({ key, label, Icon, onClick }) => (
                <button
                  key={key}
                  onClick={onClick}
                  className="surah-card rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-2 hover:border-[var(--green)]/35 active:scale-95 transition-all"
                >
                  <span className="w-10 h-10 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center">
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  <span className="text-xs font-medium text-[var(--ink)] whitespace-nowrap">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Grid: Prayer Times + Verse of the Day */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Prayer Times */}
            <section>
              <div className="flex items-center justify-between mb-2 px-1">
                <h2 className="text-[13px] font-bold text-[var(--ink)]">{tt(lang, 'prayer_times')}</h2>
                <button
                  onClick={onOpenPrayerPage}
                  className="text-xs font-medium text-[var(--green)] hover:underline"
                >
                  {tt(lang, 'view_all')}
                </button>
              </div>
              {pt && np ? (
                <div className="surah-card rounded-2xl p-3">
                  <div className="grid grid-cols-5 gap-1">
                    {PRAYERS.map((k) => {
                      const isNext = k === np.name;
                      return (
                        <div
                          key={k}
                          className={`text-center py-1.5 rounded-xl ${
                            isNext ? 'bg-[var(--mint)] text-[var(--green2)] font-semibold' : 'text-[var(--mute)]'
                          }`}
                        >
                          <div className="text-[11px]">{tt(lang, k)}</div>
                          <div className="text-xs font-bold text-[var(--ink)] mt-0.5 tabular-nums">
                            {fmtHHMM(pt[k])}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="text-[11px] text-[var(--mute)] text-center mt-2.5">
                    {tt(lang, 'next_prayer')}
                    <span className="font-semibold text-[var(--green2)]">{tt(lang, np.name)}</span> ·{' '}
                    <span className="tabular-nums">{fmtHHMM(np.time)}</span>
                    {tt(lang, 'in_time')}
                    {countdownText(np.time)}) · {location?.name}
                  </div>
                </div>
              ) : (
                <button
                  onClick={onOpenLocationSheet}
                  className="w-full min-h-[48px] rounded-2xl bg-[var(--green)] text-[var(--on-green)] font-medium text-sm flex items-center justify-center gap-2 px-4 active:scale-[0.99] transition-transform"
                >
                  <MapPin className="w-4 h-4" />
                  <span>{tt(lang, 'set_loc_prayer')}</span>
                </button>
              )}
            </section>

            {/* Verse of the Day */}
            <section>
              <div className="flex items-center justify-between mb-2 px-1">
                <h2 className="text-[13px] font-bold text-[var(--ink)]">{tt(lang, 'verse_of_day')}</h2>
              </div>
              <div className="surah-card rounded-2xl p-4">
                <p
                  className="font-quran text-[23px] leading-[2.1] text-center text-[var(--ink)]"
                  dir="rtl"
                  lang="ar"
                >
                  {dayAyah.x}{' '}
                  <span className="ayah-end-mark">{toAr(dayAyah.a)}</span>
                </p>
                <div className="text-xs text-[var(--mute)] text-center mt-1">
                  {isAr ? `سورة ${shortArabicSurahName(daySurah.name)}` : daySurah.en} ·{' '}
                  {isAr ? `${toAr(dayAyah.s)}:${toAr(dayAyah.a)}` : `${dayAyah.s}:${dayAyah.a}`}
                </div>
                <div className="flex items-center justify-center gap-2.5 mt-3.5">
                  <button
                    onClick={() => {
                      onOpenReader(dayAyah.p, dayAyah.n);
                      onPlayAyah(dayAyah.n, dayAyah.n);
                    }}
                    className="min-h-[38px] px-4 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{tt(lang, 'listen')}</span>
                  </button>
                  <button
                    onClick={() => onOpenReader(dayAyah.p, dayAyah.n)}
                    className="min-h-[38px] px-4 rounded-full border border-[var(--line)] text-[var(--green)] text-xs font-semibold hover:bg-[var(--mint)] active:scale-95 transition-all"
                  >
                    {tt(lang, 'open_page')}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
