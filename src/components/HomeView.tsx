import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Headphones,
  Compass,
  CircleDot,
  MapPin,
  Play,
  Settings,
  Search,
  BookText,
  Languages,
  Sparkles,
  ScrollText,
  Layers,
  Award,
  BookMarked,
} from 'lucide-react';
import type { Ayah, Lang, LocationData, ReadProgress, RiwayahId, Surah } from '../lib/types';
import { tt } from '../lib/i18n';
import { dayAyahNumber, nextPrayer, prayerTimes, shortArabicSurahName, toAr } from '../lib/quranLib';
import type { PrayerKey } from '../lib/quranLib';
import { RIWAYAT, riwayahOf } from '../lib/riwayat';
import { TajweedText } from '../lib/tajweed';
import { SurahCalligraphy } from './SurahCalligraphy';
import type { FeatureStudioId } from './FeatureStudios';

import quranPhoto1 from '../assets/images/open_quran_emerald_1796665946847.jpg';
import quranPhoto2 from '../assets/images/open_quran_lantern_1796665946421.jpg';
import quranPhoto3 from '../assets/images/open_quran_masjid_1796665947528.jpg';

const HERO_QURAN_IMAGES = [
  { src: quranPhoto1, alt: 'مصحف مفتوح بإضاءة زمردية' },
  { src: quranPhoto2, alt: 'مصحف كريم مع فانوس مضيء' },
  { src: quranPhoto3, alt: 'مصحف شريف في رحاب المسجد' },
];

interface HomeViewProps {
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  tajweedEnabled: boolean;
  riwayahId: RiwayahId;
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
  onOpenRiwayat: () => void;
  onOpenTajweedBook: () => void;
  onOpenShatibiyyah: () => void;
  onOpenNahwu: () => void;
  onOpenFeature: (id: FeatureStudioId) => void;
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
  tajweedTexts,
  tajweedEnabled,
  riwayahId,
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
  onOpenRiwayat,
  onOpenTajweedBook,
  onOpenShatibiyyah,
  onOpenNahwu,
  onOpenFeature,
  onPlayAyah,
}) => {
  const isAr = lang === 'ar';
  const [photoIdx, setPhotoIdx] = useState(0);

  // Auto-cycle real Open Qur'an photos smoothly every 4.5 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhotoIdx((prev) => (prev + 1) % HERO_QURAN_IMAGES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const lastAyah = ayahs[(lastAyahNum || 1) - 1] || ayahs[0];
  const lastSurah = surahs[lastAyah.s - 1];
  const pct = Math.min(100, Math.round((100 * readProgress.all.length) / 604));

  const dayN = dayAyahNumber();
  const dayAyah = ayahs[dayN - 1] || ayahs[0];
  const daySurah = surahs[dayAyah.s - 1];
  const activeRw = riwayahOf(riwayahId);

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
          {/* Top Grid: Continue Reading Hero (with Animated Cycling Open Qur'an Photos) + Quick Actions */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Hero Continue Reading */}
            <div className="md:col-span-7 rounded-2xl bg-[var(--green)] text-[var(--on-green)] p-4 flex flex-col justify-between overflow-hidden">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium opacity-90 flex items-center gap-1.5 flex-wrap">
                    <span>
                      {isAr ? `سورة ${shortArabicSurahName(lastSurah.name)}` : lastSurah.en} ·{' '}
                      {tt(lang, 'ayah_word')} {isAr ? toAr(lastAyah.a) : lastAyah.a} ·{' '}
                      {tt(lang, 'page_word')} {isAr ? toAr(lastAyah.p) : lastAyah.p}
                    </span>
                  </div>
                  <div className="mt-1">
                    <SurahCalligraphy
                      surahNumber={lastSurah.n}
                      className="text-[32px] text-[var(--on-green)]"
                    />
                  </div>
                  <button
                    onClick={onOpenRiwayat}
                    className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-semibold transition-colors"
                  >
                    <Languages className="w-3 h-3" />
                    <span>{isAr ? `رواية: ${activeRw.ar}` : activeRw.en}</span>
                  </button>
                </div>

                {/* Animated Cycling Real Open Qur'an Picture Frame */}
                <div
                  onClick={() => setPhotoIdx((p) => (p + 1) % HERO_QURAN_IMAGES.length)}
                  className="relative w-[112px] h-[84px] sm:w-[132px] sm:h-[96px] rounded-2xl overflow-hidden border-2 border-[var(--gold)]/80 shadow-lg shrink-0 cursor-pointer hero-float bg-[#073710]"
                >
                  {HERO_QURAN_IMAGES.map((img, idx) => (
                    <img
                      key={img.src}
                      src={img.src}
                      alt={img.alt}
                      className={`absolute inset-0 w-full h-full object-cover transition-all duration-1000 ease-in-out ${
                        idx === photoIdx ? 'opacity-100 scale-100' : 'opacity-0 scale-110'
                      }`}
                    />
                  ))}
                  <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/45 to-transparent flex items-end justify-center pb-1 gap-1">
                    {HERO_QURAN_IMAGES.map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1 rounded-full transition-all ${
                          idx === photoIdx ? 'w-3 bg-[var(--gold)]' : 'w-1 bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                </div>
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

          {/* Riwayat, Tajweed Book, Shatibiyyah & Nahwu Center */}
          <section>
            <div className="flex items-center justify-between mb-2 px-1">
              <h2 className="text-[13px] font-bold text-[var(--ink)]">
                {isAr ? 'الروايات والمتون وعلوم القرآن' : 'Riwayat, Tajweed Book, Shatibiyyah & Nahwu'}
              </h2>
              <button
                onClick={onOpenRiwayat}
                className="text-xs font-bold text-[var(--green)] hover:underline"
              >
                {isAr ? `${toAr(RIWAYAT.length)} رواية كاملة ‹` : `${RIWAYAT.length} Riwayat ›`}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {[
                {
                  id: 'riwayat',
                  title: isAr ? `${toAr(RIWAYAT.length)} رواية كاملة` : `${RIWAYAT.length} Riwayat`,
                  sub: isAr ? 'القراءات العشر المتواترة' : 'All 10 Qira’at + Audio',
                  Icon: Languages,
                  onClick: onOpenRiwayat,
                },
                {
                  id: 'tajweed_book',
                  title: isAr ? 'كتاب التجويد الكامل' : 'Tajweed Book',
                  sub: isAr ? 'الشرح + ٥٠ سؤالاً' : 'Chapters + 50 Q&A',
                  Icon: BookText,
                  onClick: onOpenTajweedBook,
                },
                {
                  id: 'shatibiyyah',
                  title: isAr ? 'متن الشاطبية' : 'Ash-Shatibiyyah',
                  sub: isAr ? 'المتن كاملاً بالصوت' : 'Full Poem + Reciter',
                  Icon: ScrollText,
                  onClick: onOpenShatibiyyah,
                },
                {
                  id: 'nahwu',
                  title: isAr ? 'نحو وإعراب القرآن' : 'Qur’an Nahwu',
                  sub: isAr ? 'إعراب السور الـ ١١٤' : 'All 114 Surahs I’rab',
                  Icon: Layers,
                  onClick: onOpenNahwu,
                },
                {
                  id: 'tajweed',
                  title: isAr ? 'دليل التجويد العملي' : 'Tajweed Guide',
                  sub: isAr ? 'أمثلة بالصوت والتتبع' : 'Rules & Audio',
                  Icon: Sparkles,
                  onClick: () => onOpenFeature('tajweed_guide'),
                },
                {
                  id: 'hifz_quiz',
                  title: isAr ? 'اختبار الحفظ' : 'Hifz Quiz',
                  sub: isAr ? 'تثبيت المتشابهات' : 'Verse Test',
                  Icon: Award,
                  onClick: () => onOpenFeature('hifz_quiz'),
                },
                {
                  id: 'tafsir_hub',
                  title: isAr ? 'واحة التفسير' : 'Tafsir Hub',
                  sub: isAr ? 'التفسير الميسر' : 'Meanings',
                  Icon: BookMarked,
                  onClick: () => onOpenFeature('tafsir_hub'),
                },
              ].map(({ id, title, sub, Icon, onClick }) => (
                <button
                  key={id}
                  onClick={onClick}
                  className="surah-card rounded-2xl p-3 flex flex-col items-start gap-1.5 text-start hover:border-[var(--green)]/40 active:scale-[0.98] transition-all"
                >
                  <span className="w-8 h-8 rounded-full bg-[var(--mint)] text-[var(--green)] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="text-xs font-bold text-[var(--green2)] truncate w-full">{title}</div>
                  <div className="text-[10.5px] text-[var(--mute)] truncate w-full">{sub}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Bottom Grid: Prayer Times + Verse of the Day (with Tajweed colors) */}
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

            {/* Verse of the Day with Full Tajweed Highlighting */}
            <section>
              <div className="flex items-center justify-between mb-2 px-1">
                <h2 className="text-[13px] font-bold text-[var(--ink)]">{tt(lang, 'verse_of_day')}</h2>
                <button
                  onClick={() => onOpenFeature('tajweed_guide')}
                  className="text-[11px] font-semibold text-[var(--green)] hover:underline"
                >
                  {isAr ? 'مُلوّنة بالتجويد' : 'Tajweed Colored'}
                </button>
              </div>
              <div className="surah-card rounded-2xl p-4">
                <p
                  className="font-quran text-[23px] leading-[2.1] text-center text-[var(--ink)]"
                  dir="rtl"
                  lang="ar"
                >
                  <TajweedText
                    text={dayAyah.x}
                    taggedText={tajweedTexts?.[dayAyah.n - 1]}
                    enabled={tajweedEnabled}
                  />{' '}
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
