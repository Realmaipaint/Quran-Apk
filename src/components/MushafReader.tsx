import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Type,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Copy,
  Share2,
  Download,
  BookOpen,
  Layers,
  Languages,
  Sparkles,
  Crosshair,
} from 'lucide-react';
import type { AppSettings, Ayah, Lang, RiwayahId, Surah, ThemeMode, TranslationCode } from '../lib/types';
import { tt } from '../lib/i18n';
import {
  RECITERS,
  hizbInfo,
  recOf,
  toAr,
} from '../lib/quranLib';
import { RIWAYAT, inspectAyahRiwayahMarks, riwayahOf, riwayahReciterOf } from '../lib/riwayat';
import { TajweedLegendBar, TajweedText } from '../lib/tajweed';
import { SurahCalligraphy } from './SurahCalligraphy';
import { ActionSheet } from './ActionSheet';

interface MushafReaderProps {
  open: boolean;
  page: number;
  highlightAyah: number | null;
  playingAyah: number;
  isPlaying: boolean;
  hifzMode: boolean;
  settings: AppSettings;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  riwayahTexts: string[] | null;
  pages: Array<[number, number]>;
  bookmarks: number[];
  translation: string[] | null;
  downloadedCounts: Record<string, number>;
  riwayahDownloadedCounts?: Record<string, number>;
  riwayahSurahSaved: (reciterId: string, surahNumber: number) => boolean;
  surahDownloadedCount: (reciterId: string, surahNumber: number) => number;
  onClose: () => void;
  onPageChange: (newPage: number, dirAnim: 'pg-l' | 'pg-r' | 'pg-f') => void;
  onToggleHifz: () => void;
  onOpenRiwayat: () => void;
  onSelectRiwayah: (riwayahId: RiwayahId, reciterId: string, keepOpen?: boolean) => void;
  onOpenTajweedBook: () => void;
  onOpenNahwu: (surahNum: number, ayahInSurah: number) => void;
  onUpdateSettings: (patch: Partial<AppSettings>, reloadTranslation?: TranslationCode) => void;
  onPlayFrom: (ayahNum: number, endAyahNum?: number) => void;
  onTogglePlay: () => void;
  onPrevAyah: () => void;
  onNextAyah: () => void;
  onToggleBookmark: (ayahNum: number) => void;
  onDownloadSurah: (surahNum: number) => void;
  onSleepTimer: (mins: number) => void;
  onToast: (msg: string) => void;
}

export const MushafReader: React.FC<MushafReaderProps> = ({
  open,
  page,
  highlightAyah,
  playingAyah,
  isPlaying,
  hifzMode,
  settings,
  surahs,
  ayahs,
  tajweedTexts,
  riwayahTexts,
  pages,
  bookmarks,
  translation,
  downloadedCounts,
  riwayahDownloadedCounts = {},
  riwayahSurahSaved,
  surahDownloadedCount,
  onClose,
  onPageChange,
  onToggleHifz,
  onOpenRiwayat,
  onSelectRiwayah,
  onOpenTajweedBook,
  onOpenNahwu,
  onUpdateSettings,
  onPlayFrom,
  onTogglePlay,
  onPrevAyah,
  onNextAyah,
  onToggleBookmark,
  onDownloadSurah,
  onSleepTimer,
  onToast,
}) => {
  const lang: Lang = settings.lang;
  const isAr = lang === 'ar';
  const [animCls, setAnimCls] = useState<'pg-l' | 'pg-r' | 'pg-f'>('pg-f');
  const [revealedAyahs, setRevealedAyahs] = useState<Set<number>>(new Set());
  const [selectedAyah, setSelectedAyah] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'none' | 'cfg' | 'reciter' | 'audioOpts' | 'jump'>('none');
  const [showTajweedLegend, setShowTajweedLegend] = useState(false);
  const [jumpVal, setJumpVal] = useState(String(page));
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number; t: number }>({ x: 0, y: 0, t: 0 });

  useEffect(() => {
    setJumpVal(String(page));
    setRevealedAyahs(new Set());
    if (bodyRef.current && (!highlightAyah || settings.ayahTracing === false)) {
      bodyRef.current.scrollTop = 0;
    }
  }, [page, highlightAyah, settings.ayahTracing]);

  useEffect(() => {
    const tracingOn = settings.ayahTracing !== false;
    const active = tracingOn ? highlightAyah || (isPlaying ? playingAyah : 0) : highlightAyah;
    if (!active || !open) return;
    if (!tracingOn && !highlightAyah) return;
    const container = bodyRef.current;
    const el = container?.querySelector(`[data-ayah="${active}"]`) as HTMLElement | null;
    if (el && container) {
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (eRect.top < cRect.top + 36 || eRect.bottom > cRect.bottom - 36) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }, [highlightAyah, playingAyah, isPlaying, page, open, settings.ayahTracing]);

  if (!open) return null;

  const pageRange = pages[page];
  if (!pageRange) return null;

  const firstAyah = ayahs[pageRange[0]];
  const headerSurah = surahs[firstAyah.s - 1];
  const hz = hizbInfo(firstAyah.h);

  const turnPage = (delta: number) => {
    const target = Math.min(604, Math.max(1, page + delta));
    if (target === page) return;
    const anim = delta > 0 ? 'pg-l' : 'pg-r';
    setAnimCls(anim);
    onPageChange(target, anim);
  };

  // Build page segments (surah headers, basmala, and continuous flow or verse-by-verse with translation)
  const items: Ayah[] = [];
  for (let i = pageRange[0]; i <= pageRange[1]; i++) {
    items.push(ayahs[i]);
  }

  const activeAyahObj = ayahs[(playingAyah || pageRange[0] + 1) - 1] || firstAyah;
  const currentSurahNum = activeAyahObj.s;
  const currentSurah = surahs[currentSurahNum - 1];
  const activeRiwayah = riwayahOf(settings.riwayah);
  const activeRiwReciter = riwayahReciterOf(settings.riwayah, settings.riwayahReciterId);
  const currentReciter = recOf(settings.reciter);
  const isHafs = settings.riwayah === 'hafs';
  const useEveryAyahHafs =
    isHafs && (!settings.riwayahReciterId || settings.riwayahReciterId === 'hafs.alafasy');
  const surahDlDone = useEveryAyahHafs
    ? surahDownloadedCount(settings.reciter, currentSurahNum)
    : riwayahSurahSaved(activeRiwReciter.id, currentSurahNum)
    ? currentSurah.count
    : 0;

  const getAyahDisplayText = (y: Ayah) => {
    if (settings.riwayah !== 'hafs' && riwayahTexts && riwayahTexts[y.n - 1]) {
      return riwayahTexts[y.n - 1];
    }
    return y.x;
  };

  const tapAyah = (n: number) => {
    if (hifzMode && !revealedAyahs.has(n) && playingAyah !== n) {
      setRevealedAyahs((prev) => new Set(prev).add(n));
      return;
    }
    setSelectedAyah(n);
  };

  const renderFlowOrRows = () => {
    const blocks: React.ReactNode[] = [];
    let flowBuffer: Ayah[] = [];

    const flushFlow = (keySuffix: number) => {
      if (!flowBuffer.length) return;
      const chunk = flowBuffer;
      flowBuffer = [];
      blocks.push(
        <p
          key={`flow-${keySuffix}`}
          className="font-quran text-[var(--ink)] leading-[2.25] text-justify"
          style={{ fontSize: 'var(--fs)', textAlignLast: 'center' }}
          dir="rtl"
          lang="ar"
        >
          {chunk.map((y) => {
            const isActive =
              settings.ayahTracing !== false &&
              playingAyah === y.n &&
              (isPlaying || highlightAyah === y.n);
            const isBm = bookmarks.includes(y.n);
            const isHidden = hifzMode && !revealedAyahs.has(y.n) && playingAyah !== y.n;
            const rwMark =
              settings.riwayahMarks && !isHafs
                ? inspectAyahRiwayahMarks(settings.riwayah, y.x, riwayahTexts?.[y.n - 1], y.s, y.a)
                : null;
            const displayStr = getAyahDisplayText(y);

            return (
              <React.Fragment key={y.n}>
                <span
                  data-ayah={y.n}
                  onClick={() => tapAyah(y.n)}
                  className={`cursor-pointer rounded-lg px-0.5 transition-colors ${
                    isActive ? 'bg-[var(--hl)] ring-1 ring-[var(--green)]/40' : ''
                  } ${isHidden ? 'hifz-hidden' : ''}`}
                >
                  {y.x &&
                    (rwMark && rwMark.diffWordIndices.length > 0 ? (
                      displayStr.split(/\s+/).map((w, wi) => {
                        const marked = rwMark.diffWordIndices.includes(wi);
                        return (
                          <React.Fragment key={wi}>
                            <span
                              className={
                                marked
                                  ? 'underline decoration-dotted decoration-[var(--gold)] bg-amber-500/15 rounded px-0.5'
                                  : ''
                              }
                              title={marked ? (isAr ? rwMark.reasonAr : rwMark.reasonEn) : undefined}
                            >
                              <TajweedText
                                text={w}
                                enabled={settings.tajweed}
                                onRuleTap={(rule) =>
                                  onToast(`${isAr ? rule.ar : rule.en}: ${isAr ? rule.descAr : rule.descEn}`)
                                }
                              />
                            </span>{' '}
                          </React.Fragment>
                        );
                      })
                    ) : (
                      <TajweedText
                        text={displayStr}
                        taggedText={isHafs ? tajweedTexts?.[y.n - 1] : undefined}
                        enabled={settings.tajweed}
                        onRuleTap={(rule) =>
                          onToast(`${isAr ? rule.ar : rule.en}: ${isAr ? rule.descAr : rule.descEn}`)
                        }
                      />
                    ))}
                  {rwMark && (
                    <span
                      className="inline-flex items-center justify-center text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/40 rounded px-1 mx-0.5 align-middle select-none"
                      title={isAr ? rwMark.reasonAr : rwMark.reasonEn}
                    >
                      ◈
                    </span>
                  )}
                  <span
                    className={`ayah-end-mark ${
                      isBm ? 'bg-[var(--gold)] !text-white !border-[var(--gold)]' : ''
                    }`}
                  >
                    {toAr(y.a)}
                  </span>
                  {y.sj && (
                    <span className="ayah-end-mark" title={tt(lang, 'sajdah')}>
                      ۩
                    </span>
                  )}
                </span>{' '}
              </React.Fragment>
            );
          })}
        </p>
      );
    };

    items.forEach((y, idx) => {
      const i = pageRange[0] + idx;
      if (y.a === 1) {
        flushFlow(i);
        const ss = surahs[y.s - 1];
        if (i !== pageRange[0]) {
          blocks.push(
            <div
              key={`sh-${ss.n}`}
              className="my-3 rounded-xl bg-[var(--mint)] border-2 border-[var(--green)] outline outline-1 outline-[var(--gold)] -outline-offset-[5px] py-2 px-3 text-center"
            >
              <div className="text-[var(--green2)]">
                <SurahCalligraphy surahNumber={ss.n} className="text-[32px]" />
              </div>
              <div className="text-[11px] text-[var(--mute)] mt-0.5">
                {ss.type === 'Meccan' ? tt(lang, 'makkah') : tt(lang, 'madinah')} ·{' '}
                {isAr ? toAr(ss.count) : ss.count}
                {tt(lang, 'verses_count')}
              </div>
            </div>
          );
        }
        if (y.s !== 1 && y.s !== 9) {
          blocks.push(
            <div
              key={`bsm-${y.s}`}
              className="font-quran text-center text-[var(--ink)] my-2 leading-[2]"
              style={{ fontSize: 'var(--fs)' }}
              dir="rtl"
              lang="ar"
            >
              بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
            </div>
          );
        }
      }

      if (translation) {
        const isActive =
          settings.ayahTracing !== false &&
          playingAyah === y.n &&
          (isPlaying || highlightAyah === y.n);
        const isBm = bookmarks.includes(y.n);
        const isHidden = hifzMode && !revealedAyahs.has(y.n) && playingAyah !== y.n;
        const rwMark =
          settings.riwayahMarks && !isHafs
            ? inspectAyahRiwayahMarks(settings.riwayah, y.x, riwayahTexts?.[y.n - 1], y.s, y.a)
            : null;
        blocks.push(
          <div
            key={`row-${y.n}`}
            className="py-2.5 border-b border-[var(--paper-line)] last:border-b-0"
          >
            <p
              data-ayah={y.n}
              onClick={() => tapAyah(y.n)}
              dir="rtl"
              lang="ar"
              className={`font-quran text-right leading-[2.15] text-[var(--ink)] cursor-pointer rounded-lg px-1 transition-colors ${
                isActive ? 'bg-[var(--hl)] ring-1 ring-[var(--green)]/40' : ''
              } ${isHidden ? 'hifz-hidden' : ''}`}
              style={{ fontSize: 'var(--fs)' }}
            >
              {rwMark && rwMark.diffWordIndices.length > 0 ? (
                getAyahDisplayText(y)
                  .split(/\s+/)
                  .map((w, wi) => {
                    const marked = rwMark.diffWordIndices.includes(wi);
                    return (
                      <React.Fragment key={wi}>
                        <span
                          className={
                            marked
                              ? 'underline decoration-dotted decoration-[var(--gold)] bg-amber-500/15 rounded px-0.5'
                              : ''
                          }
                          title={marked ? (isAr ? rwMark.reasonAr : rwMark.reasonEn) : undefined}
                        >
                          <TajweedText
                            text={w}
                            enabled={settings.tajweed}
                            onRuleTap={(rule) =>
                              onToast(`${isAr ? rule.ar : rule.en}: ${isAr ? rule.descAr : rule.descEn}`)
                            }
                          />
                        </span>{' '}
                      </React.Fragment>
                    );
                  })
              ) : (
                <TajweedText
                  text={getAyahDisplayText(y)}
                  taggedText={isHafs ? tajweedTexts?.[y.n - 1] : undefined}
                  enabled={settings.tajweed}
                  onRuleTap={(rule) =>
                    onToast(`${isAr ? rule.ar : rule.en}: ${isAr ? rule.descAr : rule.descEn}`)
                  }
                />
              )}
              {rwMark && (
                <span
                  className="inline-flex items-center justify-center text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/40 rounded px-1 mx-0.5 align-middle"
                  title={isAr ? rwMark.reasonAr : rwMark.reasonEn}
                >
                  ◈
                </span>
              )}
              <span
                className={`ayah-end-mark ${
                  isBm ? 'bg-[var(--gold)] !text-white !border-[var(--gold)]' : ''
                }`}
              >
                {toAr(y.a)}
              </span>
              {y.sj && (
                <span className="ayah-end-mark" title={tt(lang, 'sajdah')}>
                  ۩
                </span>
              )}
            </p>
            {rwMark && (
              <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 flex items-center gap-1">
                <span>◈</span>
                <span>{isAr ? rwMark.reasonAr : rwMark.reasonEn}</span>
              </div>
            )}
            {!hifzMode && (
              <p
                className={`text-xs text-[var(--mute)] mt-1.5 leading-relaxed ${
                  settings.tr === 'ar' ? 'text-right' : 'text-left'
                }`}
                dir={settings.tr === 'ar' ? 'rtl' : 'ltr'}
              >
                {translation[i] || ''}
              </p>
            )}
          </div>
        );
      } else {
        flowBuffer.push(y);
      }
    });

    flushFlow(99999);
    return blocks;
  };

  const selAyahObj = selectedAyah ? ayahs[selectedAyah - 1] : null;
  const selSurah = selAyahObj ? surahs[selAyahObj.s - 1] : null;
  const selIsBm = selectedAyah ? bookmarks.includes(selectedAyah) : false;

  return (
    <div className="fixed inset-0 z-[65] bg-[var(--tint)] flex flex-col">
      {/* Top Bar */}
      <header
        className="mint-header flex items-center gap-2 px-3 pb-2 border-b border-[var(--line)]/60"
        style={{ paddingTop: 'calc(var(--safe-t) + 8px)' }}
      >
        <button
          onClick={onClose}
          aria-label={tt(lang, 'back')}
          className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors shrink-0"
        >
          {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
        </button>

        <div className="flex-1 bg-[var(--card)] border-2 border-[var(--green)] outline outline-1 outline-[var(--gold)] -outline-offset-[5px] rounded-xl py-0.5 px-3 flex items-center justify-center min-h-[42px]">
          <SurahCalligraphy
            surahNumber={headerSurah.n}
            className="text-[28px] text-[var(--green2)]"
            title={headerSurah.name}
          />
        </div>

        <button
          onClick={onToggleHifz}
          aria-label={tt(lang, 'hifz_mode')}
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
            hifzMode
              ? 'bg-[var(--green)] text-[var(--on-green)]'
              : 'text-[var(--green2)] hover:bg-white/40'
          }`}
        >
          <Eye className="w-5 h-5" />
        </button>

        <button
          onClick={() => setSheet('cfg')}
          aria-label={tt(lang, 'reading_settings')}
          className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors shrink-0"
        >
          <Type className="w-5 h-5" />
        </button>
      </header>

      {/* Riwayat + Tajweed Book + Riwayah Markers Control Strip inside Qur'an Page */}
      <div className="max-w-3xl w-full mx-auto px-3 pt-1.5 flex items-center gap-1.5 overflow-x-auto">
        <button
          onClick={onOpenRiwayat}
          className="min-h-[32px] px-3 rounded-full bg-[var(--card)] border border-[var(--line)] text-[11px] font-bold text-[var(--green2)] flex items-center gap-1 shrink-0 hover:border-[var(--green)]/40"
        >
          <Languages className="w-3.5 h-3.5 text-[var(--green)]" />
          <span>{isAr ? `الرواية: ${activeRiwayah.ar} ▾` : `${activeRiwayah.en} ▾`}</span>
        </button>

        {!isHafs && (
          <button
            onClick={() => onUpdateSettings({ riwayahMarks: !settings.riwayahMarks })}
            className={`min-h-[32px] px-3 rounded-full border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors ${
              settings.riwayahMarks
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                : 'bg-[var(--card)] border-[var(--line)] text-[var(--mute)]'
            }`}
          >
            <span>◈</span>
            <span>{isAr ? 'علامات الرواية' : 'Riwayah Marks'}</span>
          </button>
        )}

        <button
          onClick={onOpenTajweedBook}
          className="min-h-[32px] px-3 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[11px] font-bold flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{isAr ? 'كتاب التجويد (٥٠ س)' : 'Tajweed Book (50 Q)'}</span>
        </button>

        <button
          onClick={() => onUpdateSettings({ ayahTracing: settings.ayahTracing === false })}
          className={`min-h-[32px] px-3 rounded-full border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors ${
            settings.ayahTracing !== false
              ? 'bg-[var(--mint)] border-[var(--green)]/40 text-[var(--green2)]'
              : 'bg-[var(--card)] border-[var(--line)] text-[var(--mute)]'
          }`}
          title={tt(lang, 'ayah_tracing_label')}
        >
          <Crosshair className="w-3.5 h-3.5 text-[var(--green)]" />
          <span>
            {settings.ayahTracing !== false ? tt(lang, 'ayah_tracing_on') : tt(lang, 'ayah_tracing_off')}
          </span>
        </button>

        <button
          onClick={() => setShowTajweedLegend((v) => !v)}
          className={`min-h-[32px] px-3 rounded-full border text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors ${
            showTajweedLegend || settings.tajweed
              ? 'bg-[var(--mint)] border-[var(--green)]/40 text-[var(--green2)]'
              : 'bg-[var(--card)] border-[var(--line)] text-[var(--mute)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--green)]" />
          <span>{isAr ? 'أحكام التجويد' : 'Tajweed'}</span>
        </button>
      </div>

      {showTajweedLegend && (
        <div className="max-w-3xl w-full mx-auto px-3 pt-2">
          <div className="surah-card rounded-2xl p-2.5">
            <div className="flex items-center justify-between mb-1.5 px-1">
              <span className="text-[11px] font-bold text-[var(--green2)]">
                {isAr ? 'ألوان أحكام التجويد (اضغط على أي حكم للتفاصيل)' : 'Tajweed Color Rules'}
              </span>
              <button
                onClick={() => onUpdateSettings({ tajweed: !settings.tajweed })}
                className="text-[11px] font-bold text-[var(--green)] underline"
              >
                {settings.tajweed ? (isAr ? 'إخفاء التلوين' : 'Disable') : isAr ? 'تفعيل التلوين' : 'Enable'}
              </button>
            </div>
            <TajweedLegendBar lang={lang} />
          </div>
        </div>
      )}

      {/* Info Ribbon + Live Tracing Indicator (always RTL like an authentic Mushaf) */}
      <div
        dir="rtl"
        className="flex items-center justify-between px-4 py-1.5 text-xs font-medium text-[var(--ink)] max-w-3xl w-full mx-auto gap-2"
      >
        <span>
          {tt(lang, 'juz_prefix')}
          {isAr ? toAr(firstAyah.j) : firstAyah.j}
        </span>
        {settings.ayahTracing !== false && isPlaying && playingAyah > 0 ? (
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-[var(--green2)] text-[11px] font-bold tabular-nums">
            {isAr
              ? `تتبع الآية ${toAr(activeAyahObj.a)}`
              : `Tracing ${activeAyahObj.s}:${activeAyahObj.a}`}
          </span>
        ) : (
          <span>
            {tt(lang, 'hizb_prefix')}
            {isAr ? toAr(hz.hizb) : hz.hizb} · {isAr ? `${toAr(hz.part)}/٤` : `${hz.part}/4`}
          </span>
        )}
        <span>
          {tt(lang, 'page_prefix')}
          {isAr ? toAr(page) : page}
        </span>
      </div>

      {/* Scrollable Mushaf Page — always RTL page turning regardless of UI language */}
      <div
        ref={bodyRef}
        className="flex-1 overflow-y-auto clean-scroll px-3 sm:px-5 pb-4"
        onTouchStart={(e) => {
          touchRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            t: Date.now(),
          };
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touchRef.current.x;
          const dy = e.changedTouches[0].clientY - touchRef.current.y;
          if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - touchRef.current.t < 600) {
            turnPage(dx > 0 ? 1 : -1);
          }
        }}
      >
        <div dir="rtl" className={`max-w-2xl mx-auto mushaf-page p-4 sm:p-6 page ${animCls}`}>
          {renderFlowOrRows()}
        </div>

        {/* Pager — always RTL (Right = Previous Page, Left = Next Page) just like a printed Mushaf */}
        <div dir="rtl" className="max-w-2xl mx-auto flex items-center justify-between gap-3 mt-3.5">
          <button
            onClick={() => turnPage(-1)}
            disabled={page <= 1}
            aria-label={tt(lang, 'prev_page')}
            className="w-10 h-10 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            onClick={() => setSheet('jump')}
            className="min-h-[40px] px-5 rounded-full bg-[var(--card)] border border-[var(--line)] font-semibold text-xs text-[var(--ink)] tabular-nums"
          >
            {isAr ? `${toAr(page)} / ٦٠٤` : `${page} / 604`}
          </button>

          <button
            onClick={() => turnPage(1)}
            disabled={page >= 604}
            aria-label={tt(lang, 'next_page')}
            className="w-10 h-10 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Audio Control Bar */}
      <div
        className="border-t border-[var(--line)] bg-[var(--nav)] backdrop-blur-md px-3 pt-2 flex items-center gap-1.5"
        style={{ paddingBottom: 'calc(8px + var(--safe-b))' }}
      >
        <div className="max-w-2xl mx-auto w-full flex items-center gap-1.5">
          <button
            onClick={onPrevAyah}
            aria-label={tt(lang, 'prev_verse')}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--ink)] hover:bg-[var(--mint)]"
          >
            <SkipBack className="w-5 h-5" />
          </button>
          <button
            onClick={onTogglePlay}
            aria-label={tt(lang, 'play_pause')}
            className="w-11 h-11 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center active:scale-95 transition-transform shrink-0"
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
          </button>
          <button
            onClick={onNextAyah}
            aria-label={tt(lang, 'next_verse')}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--ink)] hover:bg-[var(--mint)]"
          >
            <SkipForward className="w-5 h-5" />
          </button>

          <button
            onClick={() => setSheet('reciter')}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl text-start hover:bg-[var(--mint)]/70 transition-colors cursor-pointer"
          >
            <div className="text-xs font-semibold text-[var(--ink)] truncate">
              {useEveryAyahHafs
                ? isAr
                  ? currentReciter.ar
                  : currentReciter.en
                : isAr
                ? activeRiwReciter.ar
                : activeRiwReciter.en}
            </div>
            <div className="text-[10.5px] text-[var(--mute)] truncate">
              {isAr ? activeRiwayah.ar : activeRiwayah.en}
            </div>
          </button>

          <button
            onClick={() => setSheet('audioOpts')}
            aria-label={tt(lang, 'audio_options')}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--ink)] hover:bg-[var(--mint)] shrink-0"
          >
            <Repeat className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Ayah Action Sheet */}
      <ActionSheet
        open={selectedAyah !== null && !!selAyahObj && !!selSurah}
        onClose={() => setSelectedAyah(null)}
        title={
          selAyahObj && selSurah
            ? `${isAr ? selSurah.name : selSurah.en} · ${toAr(selAyahObj.a)}`
            : ''
        }
        titleRtl
      >
        {selAyahObj && selSurah && (
          <div>
            <p className="font-quran text-2xl leading-[2.1] text-right text-[var(--ink)] mb-3" dir="rtl" lang="ar">
              <TajweedText
                text={getAyahDisplayText(selAyahObj)}
                taggedText={isHafs ? tajweedTexts?.[selAyahObj.n - 1] : undefined}
                enabled={settings.tajweed}
              />
            </p>
            {!isHafs && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 mb-3 space-y-1 text-xs">
                <div className="font-bold text-amber-800 dark:text-amber-300">
                  ◈ {isAr ? activeRiwayah.ar : activeRiwayah.en}
                </div>
                {(activeRiwayah.usulNoteAr || activeRiwayah.usulNoteEn) && (
                  <div className="text-[11px] text-[var(--mute)]">
                    {isAr ? activeRiwayah.usulNoteAr : activeRiwayah.usulNoteEn}
                  </div>
                )}
                {riwayahTexts?.[selAyahObj.n - 1] && riwayahTexts[selAyahObj.n - 1] !== selAyahObj.x && (
                  <div className="pt-1 border-t border-amber-500/20">
                    <span className="text-[10.5px] font-semibold text-[var(--mute)]">
                      {isAr ? 'مقابل حفص: ' : 'Hafs Ref: '}
                    </span>
                    <span className="font-quran text-base text-[var(--ink)]" dir="rtl">
                      {selAyahObj.x}
                    </span>
                  </div>
                )}
              </div>
            )}
            {translation && (
              <p className="text-xs text-[var(--mute)] mb-3 leading-relaxed">
                {translation[selAyahObj.n - 1] || ''}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const n = selAyahObj.n;
                  setSelectedAyah(null);
                  onPlayFrom(n);
                }}
                className="min-h-[42px] rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{tt(lang, 'listen_from_here')}</span>
              </button>
              <button
                onClick={() => {
                  const sno = selAyahObj.s;
                  const ay = selAyahObj.a;
                  setSelectedAyah(null);
                  onOpenNahwu(sno, ay);
                }}
                className="min-h-[42px] rounded-full bg-[var(--mint)] text-[var(--green2)] border border-[var(--green)]/30 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Layers className="w-4 h-4" />
                <span>{isAr ? 'إعراب الآية (النحو)' : 'Ayah I’rab (Nahwu)'}</span>
              </button>
              <button
                onClick={() => {
                  onToggleBookmark(selAyahObj.n);
                  setSelectedAyah(null);
                }}
                className="min-h-[42px] rounded-full border border-[var(--line)] text-[var(--green)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Bookmark className="w-4 h-4" />
                <span>{tt(lang, selIsBm ? 'remove_bm' : 'add_bm')}</span>
              </button>
              <button
                onClick={() => {
                  const txt =
                    `${getAyahDisplayText(selAyahObj)} ﴿${toAr(selAyahObj.a)}﴾ [${selSurah.name} ${selAyahObj.s}:${selAyahObj.a}]` +
                    (translation ? `\n${translation[selAyahObj.n - 1] || ''}` : '');
                  if (navigator.clipboard) {
                    navigator.clipboard
                      .writeText(txt)
                      .then(() => onToast(tt(lang, 'copied')))
                      .catch(() => onToast(tt(lang, 'copy_failed')));
                  } else {
                    onToast(tt(lang, 'copy_failed'));
                  }
                  setSelectedAyah(null);
                }}
                className="min-h-[42px] rounded-full border border-[var(--line)] text-[var(--green)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Copy className="w-4 h-4" />
                <span>{tt(lang, 'copy')}</span>
              </button>
              <button
                onClick={() => {
                  const txt =
                    `${getAyahDisplayText(selAyahObj)} ﴿${toAr(selAyahObj.a)}﴾ [${selSurah.name} ${selAyahObj.s}:${selAyahObj.a}]` +
                    (translation ? `\n${translation[selAyahObj.n - 1] || ''}` : '');
                  if (navigator.share) {
                    navigator.share({ text: txt }).catch(() => {});
                  } else {
                    onToast(tt(lang, 'share_unsupported'));
                  }
                  setSelectedAyah(null);
                }}
                className="min-h-[42px] rounded-full border border-[var(--line)] text-[var(--green)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>{tt(lang, 'share')}</span>
              </button>
              <button
                onClick={() => {
                  onUpdateSettings({ repeat: 0 });
                  setSelectedAyah(null);
                  onPlayFrom(selAyahObj.n, selAyahObj.n);
                  onToast(tt(lang, 'repeating_one'));
                }}
                className="min-h-[42px] rounded-full border border-[var(--line)] text-[var(--green)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Repeat className="w-4 h-4" />
                <span>{tt(lang, 'repeat_verse')}</span>
              </button>
              <button
                onClick={() => {
                  setSelectedAyah(null);
                  onDownloadSurah(selAyahObj.s);
                }}
                className="min-h-[42px] rounded-full border border-[var(--line)] text-[var(--green)] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{tt(lang, 'dl_surah_btn')}</span>
              </button>
            </div>
          </div>
        )}
      </ActionSheet>

      {/* Reading Settings Sheet */}
      <ActionSheet
        open={sheet === 'cfg'}
        onClose={() => setSheet('none')}
        title={tt(lang, 'reading_settings')}
      >
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs font-semibold text-[var(--mute)] mb-1.5">
              <span>{tt(lang, 'text_size')}</span>
              <span className="tabular-nums">{settings.fs}px</span>
            </div>
            <input
              type="range"
              min={18}
              max={40}
              value={settings.fs}
              onChange={(e) => onUpdateSettings({ fs: Number(e.target.value) })}
              className="w-full accent-[var(--green)]"
            />
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--mute)] mb-1.5">
              {tt(lang, 'translation_label')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[var(--mint)] rounded-2xl">
              {(['off', 'ar', 'en', 'ha'] as TranslationCode[]).map((code) => {
                const labelMap: Record<TranslationCode, string> = {
                  off: tt(lang, 'tr_none'),
                  ar: tt(lang, 'tr_ar'),
                  en: tt(lang, 'tr_en'),
                  ha: tt(lang, 'tr_ha'),
                };
                return (
                  <button
                    key={code}
                    onClick={() => onUpdateSettings({ tr: code }, code)}
                    className={`min-h-[34px] rounded-xl text-xs font-medium px-2 transition-colors ${
                      settings.tr === code
                        ? 'bg-[var(--green)] text-[var(--on-green)]'
                        : 'text-[var(--green2)]'
                    }`}
                  >
                    {labelMap[code]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--mute)] mb-1.5">
              {tt(lang, 'theme_label')}
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--mint)] rounded-2xl">
              {(['light', 'sepia', 'dark'] as ThemeMode[]).map((th) => (
                <button
                  key={th}
                  onClick={() => onUpdateSettings({ theme: th })}
                  className={`min-h-[34px] rounded-xl text-xs font-medium px-2 transition-colors ${
                    settings.theme === th
                      ? 'bg-[var(--green)] text-[var(--on-green)]'
                      : 'text-[var(--green2)]'
                  }`}
                >
                  {tt(lang, `theme_${th}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-[var(--ink)]">
              {isAr ? 'تلوين أحكام التجويد في المصحف' : 'Tajweed Color Rules'}
            </span>
            <button
              role="switch"
              aria-checked={settings.tajweed}
              onClick={() => onUpdateSettings({ tajweed: !settings.tajweed })}
              className={`w-11 h-6 rounded-full relative transition-colors ${
                settings.tajweed ? 'bg-[var(--green)]' : 'bg-[var(--line)]'
              }`}
            >
              <span
                className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.tajweed ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                }`}
              />
            </button>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs font-semibold text-[var(--ink)]">
              {tt(lang, 'ayah_tracing_label')}
            </span>
            <button
              role="switch"
              aria-checked={settings.ayahTracing !== false}
              onClick={() => onUpdateSettings({ ayahTracing: settings.ayahTracing === false })}
              className={`w-11 h-6 rounded-full relative transition-colors ${
                settings.ayahTracing !== false ? 'bg-[var(--green)]' : 'bg-[var(--line)]'
              }`}
            >
              <span
                className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.ayahTracing !== false ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                }`}
              />
            </button>
          </div>
        </div>
      </ActionSheet>

      {/* Unified Riwayah & Reciter Switcher Sheet */}
      <ActionSheet
        open={sheet === 'reciter'}
        onClose={() => setSheet('none')}
        title={isAr ? 'الرواية والقارئ' : 'Riwayah & Reciter'}
      >
        <div className="space-y-4">
          {/* All Canonical Riwayat Quick Switcher Pills */}
          <div>
            <div className="text-xs font-bold text-[var(--green2)] mb-2">
              {isAr
                ? `اختر الرواية (${toAr(RIWAYAT.length)} رواية متواترة):`
                : `Select Riwayah (${RIWAYAT.length} Canonical):`}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[210px] overflow-y-auto clean-scroll pe-1">
              {RIWAYAT.map((rw) => {
                const activeRw = rw.id === settings.riwayah;
                return (
                  <button
                    key={rw.id}
                    onClick={() => {
                      onSelectRiwayah(rw.id, rw.defaultReciter.id, true);
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11.5px] font-bold text-start transition-colors border ${
                      activeRw
                        ? 'bg-[var(--green)] text-[var(--on-green)] border-transparent'
                        : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--mint)]'
                    }`}
                  >
                    <div className="truncate">{isAr ? rw.ar : rw.en}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reciters for the Active Riwayah */}
          <div>
            <div className="text-xs font-bold text-[var(--green2)] mb-1.5">
              {isAr ? `قرّاء رواية ${activeRiwayah.ar}:` : `Reciters (${activeRiwayah.en}):`}
            </div>
            <div className="divide-y divide-[var(--line)]">
              {isHafs ? (
                <>
                  {RECITERS.map((r) => {
                    const cnt = downloadedCounts[r.id] || 0;
                    const on = useEveryAyahHafs && r.id === settings.reciter;
                    return (
                      <button
                        key={r.id}
                        onClick={() => {
                          onUpdateSettings({
                            reciter: r.id,
                            riwayahReciterId: 'hafs.alafasy',
                          });
                          setSheet('none');
                        }}
                        className="w-full min-h-[52px] py-2 flex items-center gap-3 text-start"
                      >
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            on ? 'border-[var(--green)]' : 'border-[var(--line)]'
                          }`}
                        >
                          {on && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-semibold text-[var(--ink)] truncate">
                            {isAr ? r.ar : r.en}
                          </div>
                          <div className="text-xs text-[var(--mute)] truncate">
                            {isAr ? r.en : r.ar}
                          </div>
                        </div>
                        {cnt > 0 && (
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-[var(--green2)]">
                            {cnt >= 6236 ? tt(lang, 'downloaded') : `${Math.round((100 * cnt) / 6236)}%`}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {/* Additional full-surah Hafs reciters from mp3quran.net */}
                  {activeRiwayah.reciters
                    .filter(
                      (rc) =>
                        ![
                          'hafs.alafasy',
                          'hafs.sudais',
                          'hafs.shuraim',
                          'hafs.abdulbasit',
                          'hafs.husary',
                          'hafs.minshawi',
                          'hafs.muaiqly',
                          'hafs.hudhaify',
                          'hafs.ajmi',
                          'hafs.ayyoub',
                          'hafs.shatri',
                          'hafs.hanirifai',
                          'hafs.basfar',
                          'hafs.jibreel',
                          'hafs.ayman',
                          'hafs.akhdar',
                          'hafs.husary_mujawwad',
                          'hafs.minshawi_mujawwad',
                        ].includes(rc.id)
                    )
                    .map((rc) => {
                      const on = settings.riwayahReciterId === rc.id;
                      const dlS = riwayahDownloadedCounts[rc.id] || 0;
                      return (
                        <button
                          key={rc.id}
                          onClick={() => {
                            onUpdateSettings({ riwayahReciterId: rc.id });
                            setSheet('none');
                          }}
                          className="w-full min-h-[52px] py-2 flex items-center gap-3 text-start"
                        >
                          <span
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              on ? 'border-[var(--green)]' : 'border-[var(--line)]'
                            }`}
                          >
                            {on && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-[var(--ink)] truncate">
                              {isAr ? rc.ar : rc.en}
                            </div>
                            <div className="text-xs text-[var(--mute)] truncate">
                              {isAr ? rc.en : rc.ar}
                            </div>
                          </div>
                          {dlS > 0 && (
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-[var(--green2)]">
                              {dlS}/114
                            </span>
                          )}
                        </button>
                      );
                    })}
                </>
              ) : (
                activeRiwayah.reciters.map((rc) => {
                  const on = rc.id === settings.riwayahReciterId;
                  const dlS = riwayahDownloadedCounts[rc.id] || 0;
                  return (
                    <button
                      key={rc.id}
                      onClick={() => {
                        onUpdateSettings({ riwayahReciterId: rc.id });
                        setSheet('none');
                      }}
                      className="w-full min-h-[52px] py-2 flex items-center gap-3 text-start"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          on ? 'border-[var(--green)]' : 'border-[var(--line)]'
                        }`}
                      >
                        {on && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink)] truncate">
                          {isAr ? rc.ar : rc.en}
                        </div>
                        <div className="text-xs text-[var(--mute)] truncate">
                          {isAr ? activeRiwayah.ar : activeRiwayah.en}
                        </div>
                      </div>
                      {dlS > 0 && (
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-[var(--green2)]">
                          {dlS}/114
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <button
            onClick={() => {
              setSheet('none');
              onOpenRiwayat();
            }}
            className="w-full min-h-[42px] rounded-full bg-[var(--mint)] text-[var(--green2)] border border-[var(--green)]/30 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Languages className="w-4 h-4" />
            <span>
              {isAr
                ? `فتح مكتبة القراءات العشر (${toAr(RIWAYAT.length)} رواية) والسور`
                : `Open All ${RIWAYAT.length} Riwayat & 114 Surahs Hub`}
            </span>
          </button>
        </div>
      </ActionSheet>

      {/* Audio Options Sheet */}
      <ActionSheet
        open={sheet === 'audioOpts'}
        onClose={() => setSheet('none')}
        title={tt(lang, 'audio_options')}
      >
        <div className="space-y-4">
          <div>
            <div className="text-xs font-semibold text-[var(--mute)] mb-1.5">{tt(lang, 'speed')}</div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[var(--mint)] rounded-full">
              {[0.75, 1, 1.25, 1.5].map((rate) => (
                <button
                  key={rate}
                  onClick={() => onUpdateSettings({ rate })}
                  className={`min-h-[34px] rounded-full text-xs font-semibold ${
                    settings.rate === rate
                      ? 'bg-[var(--green)] text-[var(--on-green)]'
                      : 'text-[var(--green2)]'
                  }`}
                >
                  {rate}×
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--mute)] mb-1.5">
              {tt(lang, 'repeat_each_verse')}
            </div>
            <div className="grid grid-cols-5 gap-1 p-1 bg-[var(--mint)] rounded-full">
              {[1, 2, 3, 5, 0].map((rep) => (
                <button
                  key={rep}
                  onClick={() => onUpdateSettings({ repeat: rep })}
                  className={`min-h-[34px] rounded-full text-xs font-semibold ${
                    settings.repeat === rep
                      ? 'bg-[var(--green)] text-[var(--on-green)]'
                      : 'text-[var(--green2)]'
                  }`}
                >
                  {rep === 0 ? '∞' : rep}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between min-h-[44px]">
              <span className="text-sm text-[var(--ink)]">{tt(lang, 'loop_seq')}</span>
              <button
                role="switch"
                aria-checked={settings.loop}
                onClick={() => onUpdateSettings({ loop: !settings.loop })}
                className={`w-11 h-6 rounded-full relative transition-colors ${
                  settings.loop ? 'bg-[var(--green)]' : 'bg-[var(--line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.loop ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between min-h-[44px]">
              <span className="text-sm text-[var(--ink)]">{tt(lang, 'continue_next_surah')}</span>
              <button
                role="switch"
                aria-checked={settings.next}
                onClick={() => onUpdateSettings({ next: !settings.next })}
                className={`w-11 h-6 rounded-full relative transition-colors ${
                  settings.next ? 'bg-[var(--green)]' : 'bg-[var(--line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.next ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between min-h-[44px]">
              <span className="text-sm text-[var(--ink)]">{tt(lang, 'ayah_tracing_label')}</span>
              <button
                role="switch"
                aria-checked={settings.ayahTracing !== false}
                onClick={() => onUpdateSettings({ ayahTracing: settings.ayahTracing === false })}
                className={`w-11 h-6 rounded-full relative transition-colors ${
                  settings.ayahTracing !== false ? 'bg-[var(--green)]' : 'bg-[var(--line)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.ayahTracing !== false ? (isAr ? '-translate-x-5' : 'translate-x-5') : ''
                  }`}
                />
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[var(--mute)] mb-1.5">
              {tt(lang, 'sleep_timer')}
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[var(--mint)] rounded-full">
              {[0, 15, 30, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setSleepMinutes(m);
                    onSleepTimer(m);
                    onToast(m ? tt(lang, 'sleep_set', m) : tt(lang, 'sleep_off'));
                  }}
                  className={`min-h-[34px] rounded-full text-xs font-semibold ${
                    sleepMinutes === m
                      ? 'bg-[var(--green)] text-[var(--on-green)]'
                      : 'text-[var(--green2)]'
                  }`}
                >
                  {m === 0 ? tt(lang, 'off') : `${m}m`}
                </button>
              ))}
            </div>
          </div>

          <div className="surah-card rounded-2xl p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--ink)] truncate">
                {isAr ? currentSurah.name : currentSurah.en}
              </div>
              <div className="text-xs text-[var(--mute)]">
                {useEveryAyahHafs
                  ? isAr
                    ? currentReciter.ar
                    : currentReciter.en
                  : isAr
                  ? activeRiwReciter.ar
                  : activeRiwReciter.en}{' '}
                · {surahDlDone}/{currentSurah.count}
                {tt(lang, 'verses_short')}
              </div>
            </div>
            {surahDlDone >= currentSurah.count ? (
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[var(--mint)] text-[var(--green2)]">
                {tt(lang, 'downloaded')}
              </span>
            ) : (
              <button
                onClick={() => {
                  setSheet('none');
                  onDownloadSurah(currentSurahNum);
                }}
                className="min-h-[36px] px-3.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{tt(lang, 'download')}</span>
              </button>
            )}
          </div>
        </div>
      </ActionSheet>

      {/* Page Jump Sheet */}
      <ActionSheet
        open={sheet === 'jump'}
        onClose={() => setSheet('none')}
        title={tt(lang, 'go_to_page')}
      >
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={604}
            value={jumpVal}
            onChange={(e) => setJumpVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const v = Math.min(604, Math.max(1, Number(jumpVal) || 1));
                setSheet('none');
                setAnimCls('pg-f');
                onPageChange(v, 'pg-f');
              }
            }}
            className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--ink)]"
          />
          <button
            onClick={() => {
              const v = Math.min(604, Math.max(1, Number(jumpVal) || 1));
              setSheet('none');
              setAnimCls('pg-f');
              onPageChange(v, 'pg-f');
            }}
            className="min-h-[42px] px-5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-semibold"
          >
            {tt(lang, 'go')}
          </button>
        </div>
      </ActionSheet>
    </div>
  );
};
