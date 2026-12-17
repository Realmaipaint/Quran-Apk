import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Languages,
  Play,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Ayah, DownloadJob, Lang, RiwayahId, Surah } from '../lib/types';
import { RIWAYAT, riwayahOf, riwayahReciterOf } from '../lib/riwayat';
import { ARABIC_SURAH_TRANSLATIONS, normalizeArabic, shortArabicSurahName, toAr } from '../lib/quranLib';
import { tt } from '../lib/i18n';
import { SurahCalligraphy } from './SurahCalligraphy';

type RiwayatSubTab = 'riwayat' | 'reciters' | 'surahs';

interface RiwayatSheetProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  activeRiwayah: RiwayahId;
  activeRiwayahReciterId: string;
  riwayahDownloadedCounts: Record<string, number>;
  riwayahSurahSaved: (reciterId: string, surahNumber: number) => boolean;
  dlJob: DownloadJob | null;
  onSelectRiwayah: (riwayahId: RiwayahId, reciterId: string, keepOpen?: boolean) => void;
  onOpenSurahInRiwayah: (riwayahId: RiwayahId, reciterId: string, surah: Surah, autoPlay?: boolean) => void;
  onDownloadFullRiwayah: (riwayahId: RiwayahId, reciterId: string) => void;
  onDownloadRiwayahSurah: (riwayahId: RiwayahId, reciterId: string, surahNumber: number) => void;
  onDeleteRiwayahAudio: (reciterId: string) => void;
  onCancelDownload: () => void;
}

export const RiwayatSheet: React.FC<RiwayatSheetProps> = ({
  open,
  onClose,
  lang,
  surahs,
  ayahs,
  activeRiwayah,
  activeRiwayahReciterId,
  riwayahDownloadedCounts,
  riwayahSurahSaved,
  dlJob,
  onSelectRiwayah,
  onOpenSurahInRiwayah,
  onDownloadFullRiwayah,
  onDownloadRiwayahSurah,
  onDeleteRiwayahAudio,
  onCancelDownload,
}) => {
  const isAr = lang === 'ar';
  const [subTab, setSubTab] = useState<RiwayatSubTab>('riwayat');
  const [query, setQuery] = useState('');
  const [showAllReciters, setShowAllReciters] = useState(false);

  const activeRw = riwayahOf(activeRiwayah);
  const activeRec = riwayahReciterOf(activeRiwayah, activeRiwayahReciterId);
  const activeDlCount = riwayahDownloadedCounts[activeRec.id] || 0;
  const isDownloadingActive = dlJob?.rid === `riw:${activeRec.id}`;

  const pills: Array<{ id: RiwayatSubTab; label: string }> = isAr
    ? [
        { id: 'surahs', label: 'السور (١١٤)' },
        { id: 'reciters', label: 'القرّاء' },
        { id: 'riwayat', label: `الروايات (${toAr(RIWAYAT.length)})` },
      ]
    : [
        { id: 'riwayat', label: `${RIWAYAT.length} Riwayat` },
        { id: 'reciters', label: 'Reciters' },
        { id: 'surahs', label: '114 Surahs' },
      ];

  const filteredRiwayat = useMemo(() => {
    const q = query.trim();
    if (!q || subTab !== 'riwayat') return RIWAYAT;
    const qNorm = normalizeArabic(q);
    const ql = q.toLowerCase();
    return RIWAYAT.filter(
      (rw) =>
        normalizeArabic(rw.ar).includes(qNorm) ||
        normalizeArabic(rw.imamAr).includes(qNorm) ||
        rw.en.toLowerCase().includes(ql) ||
        rw.reciters.some(
          (r) => normalizeArabic(r.ar).includes(qNorm) || r.en.toLowerCase().includes(ql)
        )
    );
  }, [query, subTab]);

  const allRecitersList = useMemo(() => {
    const items = RIWAYAT.flatMap((rw) => rw.reciters.map((rec) => ({ rw, rec })));
    const q = query.trim();
    if (!q || subTab !== 'reciters') return items;
    const qNorm = normalizeArabic(q);
    const ql = q.toLowerCase();
    return items.filter(
      ({ rw, rec }) =>
        normalizeArabic(rec.ar).includes(qNorm) ||
        rec.en.toLowerCase().includes(ql) ||
        normalizeArabic(rw.ar).includes(qNorm) ||
        rw.en.toLowerCase().includes(ql)
    );
  }, [query, subTab]);

  const filteredSurahs = useMemo(() => {
    const q = query.trim();
    if (!q || subTab !== 'surahs') return surahs;
    const qNorm = normalizeArabic(q);
    const ql = q.toLowerCase();
    return surahs.filter(
      (s) =>
        String(s.n) === q ||
        s.en.toLowerCase().includes(ql) ||
        s.tr.toLowerCase().includes(ql) ||
        normalizeArabic(s.name).includes(qNorm)
    );
  }, [surahs, query, subTab]);

  if (!open) return null;

  const searchPlaceholder =
    subTab === 'riwayat'
      ? isAr
        ? 'ابحث عن رواية أو إمام أو قارئ...'
        : 'Search Riwayah, Imam or reciter...'
      : subTab === 'reciters'
      ? isAr
        ? 'ابحث عن اسم القارئ أو الرواية...'
        : 'Search reciter or Riwayah...'
      : tt(lang, 'search_placeholder');

  return (
    <div
      className="fixed inset-0 z-[80] bg-[var(--tint)] flex flex-col overflow-hidden"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Signature Mint-Green Gradient Header Matching Asalin Qur'an */}
      <header
        className="mint-header px-4 pb-5 shrink-0"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onClose}
            aria-label={tt(lang, 'back')}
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
            onClick={() => onOpenSurahInRiwayah(activeRw.id, activeRec.id, surahs[0], false)}
            title={isAr ? 'فتح المصحف' : 'Open Mushaf'}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors active:scale-95"
          >
            <BookOpen className="w-5 h-5" />
          </button>
        </div>

        <div className="max-w-4xl mx-auto text-center mt-1">
          <p className="text-sm font-bold text-[var(--green2)]">
            {isAr
              ? `القراءات العشر المتواترة (${toAr(RIWAYAT.length)} رواية) والقرّاء والسور`
              : `10 Qira'at (${RIWAYAT.length} Canonical Riwayat), Reciters & Surahs`}
          </p>
        </div>

        {/* Exact 3 Rounded Pills matching Asalin Qur'an: الروايات (١٢) | القرّاء | السور (١١٤) */}
        <div className="max-w-md mx-auto grid grid-cols-3 gap-2.5 mt-3">
          {pills.map((pill) => {
            const active = subTab === pill.id;
            return (
              <button
                key={pill.id}
                onClick={() => {
                  setSubTab(pill.id);
                  setQuery('');
                }}
                className={`min-h-[42px] rounded-full text-[14px] font-bold transition-all whitespace-nowrap px-2.5 active:scale-95 ${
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
      <div className="flex-1 bg-[var(--bg)] rounded-t-[28px] -mt-2 px-3.5 sm:px-5 pt-4 pb-24 overflow-y-auto clean-scroll">
        <div className="max-w-4xl mx-auto space-y-3.5">
          {/* Active Riwayah + Shaykh Status Banner */}
          <div className="surah-card rounded-[20px] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--card)]">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[var(--mute)] flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-[var(--green)]" />
                <span>{isAr ? 'الرواية والقارئ المحددان الآن:' : 'Active Riwayah & Shaykh:'}</span>
              </div>
              <div className="text-sm font-bold text-[var(--green2)] mt-0.5 truncate">
                {isAr ? `${activeRw.ar} · ${activeRec.ar}` : `${activeRw.en} · ${activeRec.en}`}
              </div>
              {(activeRw.usulNoteAr || activeRw.usulNoteEn) && (
                <div className="text-[11px] text-[var(--ink)]/80 mt-0.5 leading-snug">
                  ◈ {isAr ? activeRw.usulNoteAr : activeRw.usulNoteEn}
                </div>
              )}
              <div className="text-[11px] text-[var(--mute)] mt-0.5 flex items-center gap-2 tabular-nums">
                <span>
                  {isAr
                    ? `السور المحفوظة: ${toAr(activeDlCount)} / ١١٤`
                    : `Saved: ${activeDlCount} / 114 surahs`}
                </span>
                <span>·</span>
                <span className="text-[var(--green)] font-semibold">
                  {isAr ? 'تلاوة صوتية متواصلة ✓' : 'Continuous Audio ✓'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {subTab !== 'surahs' && (
                <button
                  onClick={() => {
                    setSubTab('surahs');
                    setQuery('');
                  }}
                  className="min-h-[36px] px-3.5 rounded-full bg-[var(--mint)] text-[var(--green2)] text-xs font-bold flex items-center gap-1.5 hover:opacity-90"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تصفح السور (١١٤)' : 'Browse 114 Surahs'}</span>
                </button>
              )}

              {activeDlCount > 0 && (
                <button
                  onClick={() => onDeleteRiwayahAudio(activeRec.id)}
                  aria-label="Delete"
                  className="min-h-[36px] px-2.5 rounded-full border border-[var(--line)] text-[var(--danger)] flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}

              {isDownloadingActive ? (
                <button
                  onClick={onCancelDownload}
                  className="min-h-[36px] px-3.5 rounded-full border border-[var(--line)] text-xs font-bold text-[var(--green)]"
                >
                  {isAr ? 'إيقاف التحميل' : 'Stop'}
                </button>
              ) : (
                <button
                  disabled={activeDlCount >= 114}
                  onClick={() => onDownloadFullRiwayah(activeRw.id, activeRec.id)}
                  className="min-h-[36px] px-3.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {activeDlCount >= 114 ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {activeDlCount >= 114
                      ? isAr
                        ? 'مكتمل بدون نت'
                        : 'Offline Ready'
                      : isAr
                      ? 'تحميل ١١٤ سورة'
                      : 'Download All 114'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Search Input matching Asalin Qur'an */}
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--mute)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full min-h-[42px] rounded-2xl bg-[var(--card)] border border-[var(--line)] ps-10 pe-3 text-sm text-[var(--ink)] placeholder:text-[var(--mute)] focus:outline-none focus:border-[var(--green)]"
            />
          </div>

          {/* TAB 1: 12 MAJOR RIWAYAT (Organized cleanly like IndexView cards) */}
          {subTab === 'riwayat' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredRiwayat.map((rw, idx) => {
                const isSelected = rw.id === activeRiwayah;
                const rec =
                  (isSelected ? rw.reciters.find((r) => r.id === activeRiwayahReciterId) : null) ||
                  rw.defaultReciter;
                const dlSurahs = riwayahDownloadedCounts[rec.id] || 0;

                return (
                  <div
                    key={rw.id}
                    className={`surah-card cv-card rounded-[18px] px-3.5 py-3 flex flex-col justify-between gap-2.5 transition-all ${
                      isSelected ? 'border-2 border-[var(--green)] bg-[var(--mint)]/35' : ''
                    }`}
                  >
                    <button
                      onClick={() => {
                        onSelectRiwayah(rw.id, rec.id, true);
                        setSubTab('reciters');
                        setShowAllReciters(false);
                        setQuery('');
                      }}
                      className="w-full text-start flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {isAr ? toAr(idx + 1) : idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-[var(--green2)] truncate flex items-center gap-1.5">
                            <span className="truncate">{isAr ? rw.ar : rw.en}</span>
                            {isSelected && <Check className="w-4 h-4 text-[var(--green)] shrink-0" />}
                          </div>
                          <div className="text-[11.5px] text-[var(--mute)] truncate mt-0.5">
                            {isAr ? rw.imamAr : rw.imamEn}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <span className="px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-[var(--green2)] text-[11px] font-bold">
                          {isAr ? `${toAr(rw.reciters.length)} قرّاء` : `${rw.reciters.length} reciters`}
                        </span>
                        <span className="text-[10.5px] text-[var(--mute)] tabular-nums">
                          {isAr ? `${toAr(dlSurahs)}/١١٤ محفوظة` : `${dlSurahs}/114 saved`}
                        </span>
                      </div>
                    </button>

                    <div className="text-[11.5px] text-[var(--ink)]/80 leading-relaxed line-clamp-2">
                      {isAr ? rw.summaryAr : rw.summaryEn}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
                      <button
                        onClick={() => {
                          onSelectRiwayah(rw.id, rec.id, true);
                          setSubTab('reciters');
                          setShowAllReciters(false);
                          setQuery('');
                        }}
                        className="flex-1 min-h-[34px] rounded-xl bg-[var(--mint)] text-[var(--green2)] text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90"
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>{isAr ? `القرّاء (${toAr(rw.reciters.length)})` : 'Reciters'}</span>
                      </button>

                      <button
                        onClick={() => {
                          onSelectRiwayah(rw.id, rec.id, true);
                          setSubTab('surahs');
                          setQuery('');
                        }}
                        className="flex-1 min-h-[34px] rounded-xl bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{isAr ? 'السور (١١٤)' : '114 Surahs'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: RECITERS / MALAMAI */}
          {subTab === 'reciters' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="text-xs font-bold text-[var(--green2)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>
                    {showAllReciters
                      ? isAr
                        ? `جميع القرّاء عبر ${toAr(RIWAYAT.length)} رواية متواترة`
                        : `All Reciters Across ${RIWAYAT.length} Riwayat`
                      : isAr
                      ? `قرّاء رواية: ${activeRw.ar}`
                      : `Reciters for ${activeRw.en}`}
                  </span>
                </div>
                <button
                  onClick={() => setShowAllReciters((v) => !v)}
                  className="px-3 py-1 rounded-full bg-[var(--mint)] text-[var(--green2)] text-[11px] font-bold"
                >
                  {showAllReciters
                    ? isAr
                      ? `قرّاء ${activeRw.ar} فقط`
                      : 'Active Riwayah Only'
                    : isAr
                    ? 'عرض جميع القرّاء'
                    : 'Show All Reciters'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {(showAllReciters || query.trim()
                  ? allRecitersList
                  : activeRw.reciters.map((rec) => ({ rw: activeRw, rec }))
                ).map(({ rw, rec }, idx) => {
                  const isRecSelected = rw.id === activeRiwayah && rec.id === activeRec.id;
                  const dlSurahs = riwayahDownloadedCounts[rec.id] || 0;
                  const isDl = dlJob?.rid === `riw:${rec.id}`;

                  return (
                    <div
                      key={`${rw.id}-${rec.id}`}
                      className={`surah-card cv-card rounded-[18px] px-3.5 py-3 flex flex-col justify-between gap-2.5 ${
                        isRecSelected ? 'border-2 border-[var(--green)] bg-[var(--mint)]/35' : ''
                      }`}
                    >
                      <button
                        onClick={() => {
                          onSelectRiwayah(rw.id, rec.id, true);
                          setSubTab('surahs');
                          setQuery('');
                        }}
                        className="w-full text-start flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {isAr ? toAr(idx + 1) : idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[15px] font-bold text-[var(--green2)] truncate flex items-center gap-1.5">
                              <span className="truncate">{isAr ? rec.ar : rec.en}</span>
                              {isRecSelected && <Check className="w-4 h-4 text-[var(--green)] shrink-0" />}
                            </div>
                            <div className="text-[11.5px] text-[var(--mute)] truncate mt-0.5">
                              {isAr ? rw.ar : rw.en} ·{' '}
                              {isAr ? `محفوظ ${toAr(dlSurahs)}/١١٤` : `${dlSurahs}/114 saved`}
                            </div>
                          </div>
                        </div>

                        <Headphones className="w-5 h-5 text-[var(--green)] shrink-0" />
                      </button>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--line)]">
                        <button
                          onClick={() => {
                            onSelectRiwayah(rw.id, rec.id, true);
                            setSubTab('surahs');
                            setQuery('');
                          }}
                          className="flex-1 min-h-[34px] rounded-xl bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center justify-center gap-1"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>{isAr ? 'فتح السور (١١٤)' : 'Open 114 Surahs'}</span>
                        </button>

                        {isDl ? (
                          <button
                            onClick={onCancelDownload}
                            className="min-h-[34px] px-3 rounded-xl border border-[var(--line)] text-xs font-bold text-[var(--green)]"
                          >
                            {isAr ? 'إيقاف' : 'Stop'}
                          </button>
                        ) : (
                          <button
                            disabled={dlSurahs >= 114}
                            onClick={() => onDownloadFullRiwayah(rw.id, rec.id)}
                            className="min-h-[34px] px-3 rounded-xl bg-[var(--mint)] text-[var(--green2)] text-xs font-bold flex items-center gap-1 disabled:opacity-50"
                          >
                            {dlSurahs >= 114 ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>{dlSurahs >= 114 ? (isAr ? 'مكتمل' : 'Saved') : isAr ? 'تحميل الكل' : 'Download'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: ALL 114 SURAHS IN ACTIVE RIWAYAH & RECITER (Identical layout to Asalin Qur'an!) */}
          {subTab === 'surahs' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredSurahs.map((s) => {
                const startAyah = ayahs[s.start - 1];
                const saved = riwayahSurahSaved(activeRec.id, s.n);
                const revLabel =
                  lang === 'ar'
                    ? ARABIC_SURAH_TRANSLATIONS[s.type] || tt(lang, 'makkah')
                    : s.type === 'Meccan'
                    ? tt(lang, 'makkah')
                    : tt(lang, 'madinah');

                return (
                  <div
                    key={s.n}
                    className="surah-card cv-card rounded-[18px] px-3.5 py-2.5 flex items-center justify-between gap-2 hover:border-[var(--green)]/40 transition-colors"
                  >
                    <button
                      onClick={() => onOpenSurahInRiwayah(activeRw.id, activeRec.id, s, false)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2.5 text-start"
                    >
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

                      <div className="shrink-0 flex items-center">
                        <SurahCalligraphy
                          surahNumber={s.n}
                          className="text-[31px] sm:text-[34px] text-[var(--green2)]"
                          title={s.name}
                        />
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onOpenSurahInRiwayah(activeRw.id, activeRec.id, s, true)}
                        aria-label={`${tt(lang, 'listen')} ${s.name}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--mint)] text-[var(--green)] hover:bg-[var(--green)] hover:text-[var(--on-green)] transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>

                      <button
                        onClick={() => onDownloadRiwayahSurah(activeRw.id, activeRec.id, s.n)}
                        aria-label={`${tt(lang, 'download_surah')}${s.name}`}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                          saved
                            ? 'text-[var(--green)] bg-[var(--mint)]'
                            : 'text-[var(--mute)] hover:bg-[var(--mint)]'
                        }`}
                      >
                        {saved ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
