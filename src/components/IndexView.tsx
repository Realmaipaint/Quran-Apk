import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Settings,
  Search,
  Download,
  Check,
  Trash2,
  BookOpen,
  Bookmark,
  Layers,
} from 'lucide-react';
import type { Ayah, DownloadJob, IndexTab, Lang, RiwayahId, Surah } from '../lib/types';
import { tt } from '../lib/i18n';
import {
  ARABIC_SURAH_TRANSLATIONS,
  normalizeArabic,
  recOf,
  shortArabicSurahName,
  toAr,
} from '../lib/quranLib';
import { RIWAYAT, getContinuousHafsReciter, riwayahOf, riwayahReciterOf } from '../lib/riwayat';
import { TajweedText } from '../lib/tajweed';
import { SurahCalligraphy } from './SurahCalligraphy';

interface IndexViewProps {
  lang: Lang;
  tab: IndexTab;
  onTabChange: (tab: IndexTab) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  tajweedEnabled: boolean;
  riwayahId: RiwayahId;
  riwayahReciterId: string;
  riwayahSurahSaved?: (reciterId: string, surahNumber: number) => boolean;
  riwayahDownloadedCounts?: Record<string, number>;
  dlJob?: DownloadJob | null;
  onOpenRiwayat: () => void;
  pages: Array<[number, number]>;
  juzStarts: number[];
  hizbStarts: number[];
  bookmarks: number[];
  translation: string[] | null;
  reciterId: string;
  downloadedAyahs: Set<number>;
  onBackHome: () => void;
  onOpenSettings: () => void;
  onOpenReader: (page: number, ayahNum?: number) => void;
  onDownloadSurah: (surahNumber: number) => void;
  onRemoveBookmark: (ayahNum: number) => void;
  onToast: (msg: string) => void;
}

export const IndexView: React.FC<IndexViewProps> = ({
  lang,
  tab,
  onTabChange,
  searchQuery,
  onSearchQueryChange,
  surahs,
  ayahs,
  tajweedTexts,
  tajweedEnabled,
  riwayahId,
  riwayahReciterId,
  riwayahSurahSaved,
  riwayahDownloadedCounts = {},
  dlJob = null,
  onOpenRiwayat,
  pages,
  juzStarts,
  hizbStarts,
  bookmarks,
  translation,
  reciterId,
  downloadedAyahs,
  onBackHome,
  onOpenSettings,
  onOpenReader,
  onDownloadSurah,
  onRemoveBookmark,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [pageFilter, setPageFilter] = useState('');

  // Normalized Arabic ayahs cached in memory for instant search
  const normalizedAyahs = useMemo(
    () => ayahs.map((y) => normalizeArabic(y.x)),
    [ayahs]
  );

  // Order of the 3 signature pills: in RTL [page, sura, juz] renders visually left-to-right as [الجزء | السورة | الصفحة] matching the screenshot!
  const mainPills: Array<{ id: IndexTab; label: string }> = isAr
    ? [
        { id: 'page', label: tt(lang, 'tab_page') },
        { id: 'sura', label: tt(lang, 'tab_sura') },
        { id: 'juz', label: tt(lang, 'tab_juz') },
      ]
    : [
        { id: 'juz', label: tt(lang, 'tab_juz') },
        { id: 'sura', label: tt(lang, 'tab_sura') },
        { id: 'page', label: tt(lang, 'tab_page') },
      ];

  const surahFiltered = useMemo(() => {
    const q = searchQuery.trim();
    if (!q || tab !== 'sura') return surahs;
    const qNorm = normalizeArabic(q);
    const qLower = q.toLowerCase();
    return surahs.filter(
      (s) =>
        String(s.n) === q ||
        s.en.toLowerCase().includes(qLower) ||
        s.tr.toLowerCase().includes(qLower) ||
        normalizeArabic(s.name).includes(qNorm)
    );
  }, [surahs, searchQuery, tab]);

  const verseResults = useMemo(() => {
    if (tab !== 'find') return [];
    const q = searchQuery.trim();
    if (q.length < 2) return [];
    const isArQuery = /[\u0600-\u06FF]/.test(q);
    const res: number[] = [];
    if (isArQuery) {
      const qn = normalizeArabic(q);
      for (let i = 0; i < normalizedAyahs.length && res.length < 60; i++) {
        if (normalizedAyahs[i].includes(qn)) res.push(i);
      }
    } else if (translation) {
      const ql = q.toLowerCase();
      for (let i = 0; i < translation.length && res.length < 60; i++) {
        if ((translation[i] || '').toLowerCase().includes(ql)) res.push(i);
      }
    }
    return res;
  }, [tab, searchQuery, normalizedAyahs, translation]);

  const pageRows = useMemo(() => {
    const list: Array<{ page: number; ayah: Ayah; surah: Surah }> = [];
    const q = pageFilter.trim();
    for (let p = 1; p <= 604; p++) {
      const range = pages[p];
      if (!range) continue;
      const first = ayahs[range[0]];
      const surah = surahs[first.s - 1];
      if (q && !String(p).includes(q) && !normalizeArabic(surah.name).includes(normalizeArabic(q)) && !surah.en.toLowerCase().includes(q.toLowerCase())) {
        continue;
      }
      list.push({ page: p, ayah: first, surah });
    }
    return list;
  }, [pages, ayahs, surahs, pageFilter]);

  const surahDownloadCount = (s: Surah) => {
    let count = 0;
    for (let n = s.start; n < s.start + s.count; n++) {
      if (downloadedAyahs.has(n)) count++;
    }
    return count;
  };

  return (
    <div className="min-h-full flex flex-col bg-[var(--tint)]">
      {/* Signature Mint-Green Gradient Header Matching Reference Screenshot */}
      <header
        className="mint-header px-4 pb-5"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onBackHome}
            aria-label={tt(lang, 'back_home')}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors active:scale-95"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>

          <img
            src="./logo.svg"
            alt="القرآن الكريم"
            className="h-14 w-auto object-contain select-none"
          />

          <button
            onClick={onOpenSettings}
            aria-label={tt(lang, 'settings_title')}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors active:scale-95"
          >
            <Settings className="w-[22px] h-[22px]" />
          </button>
        </div>

        {/* Exact 3 Rounded Pills: الصفحة | السورة | الجزء */}
        <div className="max-w-md mx-auto grid grid-cols-3 gap-2.5 mt-3">
          {mainPills.map((pill) => {
            const active = tab === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => onTabChange(pill.id)}
                className={`min-h-[42px] rounded-full text-[15px] font-bold transition-all whitespace-nowrap px-3 active:scale-95 ${
                  active ? 'pill-active' : 'pill-inactive hover:bg-white/65'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Rounded Warm Cream Sheet Container */}
      <div className="flex-1 bg-[var(--bg)] rounded-t-[28px] -mt-2 px-3.5 sm:px-5 pt-4 pb-24">
        <div className="max-w-4xl mx-auto">
          {/* Compact Search + Hizb & Bookmarks quick access */}
          <div className="flex items-center gap-2 mb-3.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--mute)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={tab === 'page' ? pageFilter : searchQuery}
                onChange={(e) => {
                  if (tab === 'page') setPageFilter(e.target.value);
                  else onSearchQueryChange(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim().length >= 2 && tab !== 'page') {
                    onTabChange('find');
                  }
                }}
                placeholder={tt(lang, 'search_placeholder')}
                className="w-full min-h-[42px] rounded-2xl bg-[var(--card)] border border-[var(--line)] ps-10 pe-3 text-sm text-[var(--ink)] placeholder:text-[var(--mute)] focus:outline-none focus:border-[var(--green)]"
              />
            </div>

            <button
              onClick={() => onTabChange(tab === 'hizb' ? 'sura' : 'hizb')}
              title={tt(lang, 'tab_hizb')}
              className={`min-h-[42px] px-3 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'hizb'
                  ? 'bg-[var(--green)] text-[var(--on-green)] border-transparent'
                  : 'bg-[var(--card)] text-[var(--green2)] border-[var(--line)] hover:bg-[var(--mint)]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>{tt(lang, 'tab_hizb')}</span>
            </button>

            <button
              onClick={() => onTabChange(tab === 'bm' ? 'sura' : 'bm')}
              title={tt(lang, 'tab_bm')}
              className={`min-h-[42px] px-3 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'bm'
                  ? 'bg-[var(--green)] text-[var(--on-green)] border-transparent'
                  : 'bg-[var(--card)] text-[var(--green2)] border-[var(--line)] hover:bg-[var(--mint)]'
              }`}
            >
              <Bookmark className="w-4 h-4" />
              {bookmarks.length > 0 && (
                <span className="tabular-nums">{isAr ? toAr(bookmarks.length) : bookmarks.length}</span>
              )}
            </button>
          </div>

          {/* Canonical Riwayat, Reciters & Surahs Quick Switcher Strip */}
          {(() => {
            const useRiwMode =
              riwayahId !== 'hafs' || (!!riwayahReciterId && riwayahReciterId !== 'hafs.alafasy');
            const contRec = !useRiwMode ? getContinuousHafsReciter(reciterId) : null;
            const activeRiwId = useRiwMode ? riwayahReciterId : contRec?.id || '';
            const savedSurahsCount = activeRiwId ? riwayahDownloadedCounts[activeRiwId] || 0 : 0;
            return (
              <button
                onClick={onOpenRiwayat}
                className="w-full mb-3 surah-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:border-[var(--green)]/40 transition-colors"
              >
                <div className="text-start min-w-0">
                  <div className="font-bold text-[var(--green2)] truncate">
                    {isAr ? `الرواية: ${riwayahOf(riwayahId).ar}` : `Riwayah: ${riwayahOf(riwayahId).en}`}
                  </div>
                  <div className="text-[11px] text-[var(--mute)] truncate">
                    {!useRiwMode
                      ? isAr
                        ? `القارئ: ${recOf(reciterId).ar}`
                        : recOf(reciterId).en
                      : isAr
                      ? `القارئ: ${riwayahReciterOf(riwayahId, riwayahReciterId).ar}`
                      : riwayahReciterOf(riwayahId, riwayahReciterId).en}
                    {savedSurahsCount > 0 && (
                      <span className="text-[var(--green)] font-bold">
                        {isAr
                          ? ` · محفوظ ${toAr(savedSurahsCount)}/١١٤`
                          : ` · ${savedSurahsCount}/114 saved`}
                      </span>
                    )}
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[var(--mint)] text-[var(--green2)] font-bold text-[11px] shrink-0">
                  {isAr ? `الروايات والقرّاء (${toAr(RIWAYAT.length)}) ▾` : `${RIWAYAT.length} Riwayat & Reciters ▾`}
                </span>
              </button>
            );
          })()}

          {tab === 'sura' && searchQuery.trim().length >= 2 && (
            <div className="mb-3 flex justify-end">
              <button
                onClick={() => onTabChange('find')}
                className="text-xs font-semibold text-[var(--green)] hover:underline flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{tt(lang, 'search_all_verses')}</span>
              </button>
            </div>
          )}

          {/* SURAH LIST — Exact design from reference image */}
          {tab === 'sura' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {surahFiltered.map((s) => {
                const startAyah = ayahs[s.start - 1];
                const useRiwAudio =
                  riwayahId !== 'hafs' || (!!riwayahReciterId && riwayahReciterId !== 'hafs.alafasy');
                const contRec = !useRiwAudio ? getContinuousHafsReciter(reciterId) : null;
                const dlCount = surahDownloadCount(s);
                const riwSaved = useRiwAudio
                  ? !!riwayahSurahSaved?.(riwayahReciterId, s.n)
                  : contRec
                  ? !!riwayahSurahSaved?.(contRec.id, s.n)
                  : false;
                const dlState =
                  riwSaved || (!useRiwAudio && dlCount >= s.count)
                    ? 'done'
                    : !useRiwAudio && dlCount > 0
                    ? 'part'
                    : '';
                const revLabel =
                  lang === 'ar'
                    ? ARABIC_SURAH_TRANSLATIONS[s.type] || tt(lang, 'makkah')
                    : s.type === 'Meccan'
                    ? tt(lang, 'makkah')
                    : tt(lang, 'madinah');

                return (
                  <div
                    key={s.n}
                    className="surah-card cv-card rounded-[18px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 hover:border-[var(--green)]/40 transition-colors"
                  >
                    <button
                      onClick={() => onOpenReader(startAyah.p, s.start)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-3 text-start"
                    >
                      {/* Number Badge + Surah Title/Meta */}
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {isAr ? toAr(s.n) : s.n}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-[var(--green2)] truncate">
                            {isAr ? shortArabicSurahName(s.name) : s.en}
                          </div>
                          <div className="text-[11.5px] text-[var(--mute)] flex items-center gap-1.5 mt-0.5 truncate">
                            <span className="truncate">
                              {lang === 'en'
                                ? s.tr
                                : `${revLabel} · ${isAr ? toAr(s.count) : s.count}${tt(lang, 'verses_count')}`}
                            </span>
                            <BookOpen className="w-3.5 h-3.5 shrink-0 opacity-75" />
                            <span className="tabular-nums shrink-0">
                              {isAr ? toAr(startAyah.p) : startAyah.p}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Ornate Calligraphic Surah Name matching screenshot */}
                      <div className="shrink-0 flex items-center">
                        <SurahCalligraphy
                          surahNumber={s.n}
                          className="text-[31px] sm:text-[34px] text-[var(--green2)]"
                          title={s.name}
                        />
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        if (dlState === 'done') {
                          const label =
                            useRiwAudio
                              ? isAr
                                ? riwayahReciterOf(riwayahId, riwayahReciterId).ar
                                : riwayahReciterOf(riwayahId, riwayahReciterId).en
                              : isAr
                              ? recOf(reciterId).ar
                              : recOf(reciterId).en;
                          onToast(tt(lang, 'surah_cached', label));
                        } else {
                          onDownloadSurah(s.n);
                        }
                      }}
                      aria-label={`${tt(lang, 'download_surah')}${isAr ? s.name : s.en}`}
                      className={`min-w-[32px] h-8 px-1.5 rounded-full flex items-center justify-center gap-1 shrink-0 transition-colors ${
                        dlState === 'done'
                          ? 'text-[var(--green)] bg-[var(--mint)] font-bold'
                          : dlState === 'part'
                          ? 'text-[var(--gold)] bg-[var(--gold)]/10'
                          : 'text-[var(--mute)] hover:bg-[var(--mint)]'
                      } ${dlJob && (dlJob.rid === reciterId || (contRec && dlJob.rid === `riw:${contRec.id}`)) ? 'animate-pulse' : ''}`}
                    >
                      {dlState === 'done' ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* JUZ LIST */}
          {tab === 'juz' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {Array.from({ length: 30 }, (_, idx) => {
                const j = idx + 1;
                const ayIdx = juzStarts[j];
                if (ayIdx === undefined) return null;
                const a = ayahs[ayIdx];
                const s = surahs[a.s - 1];
                return (
                  <button
                    key={j}
                    onClick={() => onOpenReader(a.p, a.n)}
                    className="surah-card rounded-[18px] px-3.5 py-3 flex items-center justify-between gap-3 text-start hover:border-[var(--green)]/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {isAr ? toAr(j) : j}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold text-[var(--green2)]">
                          {tt(lang, 'juz_prefix')}
                          {isAr ? toAr(j) : j}
                        </div>
                        <div className="text-[11.5px] text-[var(--mute)] truncate mt-0.5">
                          {tt(lang, 'from_surah')}
                          {isAr ? shortArabicSurahName(s.name) : s.en} {isAr ? `${toAr(a.s)}:${toAr(a.a)}` : `${a.s}:${a.a}`}
                          {tt(lang, 'page_inline')}
                          {isAr ? toAr(a.p) : a.p}
                        </div>
                      </div>
                    </div>
                    <SurahCalligraphy
                      surahNumber={s.n}
                      className="text-[28px] text-[var(--green2)] shrink-0"
                    />
                  </button>
                );
              })}
            </div>
          )}

          {/* PAGE LIST (1–604) */}
          {tab === 'page' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {pageRows.map(({ page, ayah, surah }) => (
                <button
                  key={page}
                  onClick={() => onOpenReader(page, ayah.n)}
                  className="surah-card cv-card rounded-[18px] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-start hover:border-[var(--green)]/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {isAr ? toAr(page) : page}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--green2)] truncate">
                        {tt(lang, 'page_prefix')}
                        {isAr ? toAr(page) : page}
                      </div>
                      <div className="text-[11px] text-[var(--mute)] truncate">
                        {tt(lang, 'juz_prefix')}
                        {isAr ? toAr(ayah.j) : ayah.j} · {isAr ? shortArabicSurahName(surah.name) : surah.en}
                      </div>
                    </div>
                  </div>
                  <SurahCalligraphy
                    surahNumber={surah.n}
                    withPrefix={false}
                    className="text-[26px] text-[var(--green2)] shrink-0"
                  />
                </button>
              ))}
            </div>
          )}

          {/* HIZB LIST */}
          {tab === 'hizb' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {Array.from({ length: 60 }, (_, idx) => {
                const n = idx + 1;
                const ayIdx = hizbStarts[(n - 1) * 4 + 1];
                if (ayIdx === undefined) return null;
                const a = ayahs[ayIdx];
                const s = surahs[a.s - 1];
                return (
                  <button
                    key={n}
                    onClick={() => onOpenReader(a.p, a.n)}
                    className="surah-card cv-card rounded-[18px] px-3.5 py-3 flex items-center justify-between gap-3 text-start hover:border-[var(--green)]/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {isAr ? toAr(n) : n}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold text-[var(--green2)]">
                          {tt(lang, 'hizb_prefix')}
                          {isAr ? toAr(n) : n}
                        </div>
                        <div className="text-[11.5px] text-[var(--mute)] truncate mt-0.5">
                          {tt(lang, 'from_surah')}
                          {isAr ? shortArabicSurahName(s.name) : s.en} {isAr ? `${toAr(a.s)}:${toAr(a.a)}` : `${a.s}:${a.a}`}
                          {tt(lang, 'page_inline')}
                          {isAr ? toAr(a.p) : a.p}
                        </div>
                      </div>
                    </div>
                    <SurahCalligraphy
                      surahNumber={s.n}
                      className="text-[28px] text-[var(--green2)] shrink-0"
                    />
                  </button>
                );
              })}
            </div>
          )}

          {/* BOOKMARKS */}
          {tab === 'bm' && (
            <div>
              {bookmarks.length === 0 ? (
                <div className="surah-card rounded-2xl p-8 text-center text-sm text-[var(--mute)]">
                  {tt(lang, 'no_bookmarks')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {bookmarks.map((n) => {
                    const y = ayahs[n - 1];
                    if (!y) return null;
                    const s = surahs[y.s - 1];
                    const snippet = y.x.split(' ').slice(0, 10).join(' ');
                    return (
                      <div
                        key={n}
                        className="surah-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <button
                          onClick={() => onOpenReader(y.p, y.n)}
                          className="flex-1 min-w-0 text-start"
                        >
                          <div className="text-xs font-bold text-[var(--green2)]">
                            {isAr ? shortArabicSurahName(s.name) : s.en} ·{' '}
                            {isAr ? `${toAr(y.s)}:${toAr(y.a)}` : `${y.s}:${y.a}`}
                          </div>
                          <div className="font-quran text-xl leading-[2] text-[var(--ink)] mt-1" dir="rtl" lang="ar">
                            <TajweedText
                              text={`${snippet}…`}
                              enabled={tajweedEnabled}
                            />
                          </div>
                        </button>
                        <button
                          onClick={() => onRemoveBookmark(n)}
                          aria-label={tt(lang, 'remove')}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--mute)] hover:text-[var(--danger)] hover:bg-[var(--card2)] shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VERSE SEARCH */}
          {tab === 'find' && (
            <div>
              {searchQuery.trim().length < 2 ? (
                <div className="surah-card rounded-2xl p-8 text-center text-sm text-[var(--mute)]">
                  {tt(lang, 'search_min_chars')}
                </div>
              ) : !/[\u0600-\u06FF]/.test(searchQuery.trim()) && !translation ? (
                <div className="surah-card rounded-2xl p-8 text-center text-sm text-[var(--mute)]">
                  {tt(lang, 'search_need_tr')}
                </div>
              ) : verseResults.length === 0 ? (
                <div className="surah-card rounded-2xl p-8 text-center text-sm text-[var(--mute)]">
                  {tt(lang, 'nothing_found')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-xs text-[var(--mute)] px-1">
                    {isAr ? toAr(verseResults.length) : verseResults.length}
                    {verseResults.length >= 60 ? '+' : ''}
                    {tt(lang, 'results_count')}
                  </div>
                  {verseResults.map((idx) => {
                    const y = ayahs[idx];
                    const s = surahs[y.s - 1];
                    return (
                      <button
                        key={y.n}
                        onClick={() => onOpenReader(y.p, y.n)}
                        className="w-full surah-card rounded-2xl px-4 py-3 text-start hover:border-[var(--green)]/40 transition-colors"
                      >
                        <div className="text-xs font-bold text-[var(--green2)]">
                          {isAr ? shortArabicSurahName(s.name) : s.en} ·{' '}
                          {isAr ? `${toAr(y.s)}:${toAr(y.a)}` : `${y.s}:${y.a}`}
                        </div>
                        <div className="font-quran text-xl leading-[2.05] text-[var(--ink)] mt-1" dir="rtl" lang="ar">
                          <TajweedText
                            text={y.x}
                            taggedText={riwayahId === 'hafs' ? tajweedTexts?.[y.n - 1] : undefined}
                            enabled={tajweedEnabled}
                          />
                        </div>
                        {translation && !/[\u0600-\u06FF]/.test(searchQuery.trim()) && (
                          <div className="text-xs text-[var(--mute)] mt-1">{translation[idx]}</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
