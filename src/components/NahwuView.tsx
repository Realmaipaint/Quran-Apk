import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { Ayah, Lang, Surah } from '../lib/types';
import {
  NAHWU_CHAPTERS,
  analyzeAyahNahwuOffline,
  ensureQuranMorphology,
  type WordIrab,
} from '../lib/nahwuData';
import { TajweedText } from '../lib/tajweed';
import { shortArabicSurahName, toAr } from '../lib/quranLib';

interface NahwuViewProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  initialSurah?: number;
  initialAyah?: number;
  onPlayAyah: (ayahNum: number, endNum?: number) => void;
  onOpenReader: (page: number, ayahNum: number) => void;
}

export const NahwuView: React.FC<NahwuViewProps> = ({
  open,
  onClose,
  lang,
  surahs,
  ayahs,
  tajweedTexts,
  initialSurah,
  initialAyah,
  onPlayAyah,
  onOpenReader,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<'irab' | 'grammar'>('irab');
  const [surahNum, setSurahNum] = useState(initialSurah || 1);
  const [ayahInSurah, setAyahInSurah] = useState(initialAyah || 1);
  const [morphReady, setMorphReady] = useState(false);
  const [morphMap, setMorphMap] = useState<Map<string, WordIrab[]> | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialSurah && initialSurah >= 1 && initialSurah <= 114) {
      setSurahNum(initialSurah);
      setAyahInSurah(initialAyah && initialAyah >= 1 ? initialAyah : 1);
      setTab('irab');
    }
    let alive = true;
    ensureQuranMorphology().then((map) => {
      if (!alive) return;
      if (map) {
        setMorphMap(map);
        setMorphReady(true);
      }
    });
    return () => {
      alive = false;
    };
  }, [open, initialSurah, initialAyah]);

  const selectedSurah = surahs[surahNum - 1] || surahs[0];
  const selectedAyah = useMemo(() => {
    const idx = selectedSurah.start - 1 + Math.min(ayahInSurah - 1, selectedSurah.count - 1);
    return ayahs[idx] || ayahs[0];
  }, [ayahInSurah, ayahs, selectedSurah]);

  const wordTokens = useMemo(() => {
    const key = `${selectedAyah.s}:${selectedAyah.a}`;
    const exact = morphMap?.get(key);
    if (exact && exact.length > 0) return exact;
    return analyzeAyahNahwuOffline(selectedAyah.x);
  }, [morphMap, selectedAyah]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[78] bg-[var(--tint)] flex flex-col overflow-hidden"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <header
        className="mint-header px-4 pb-4 shrink-0"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onClose}
            aria-label={isAr ? 'رجوع' : 'Back'}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>
          <div className="text-center">
            <h2 className="text-base font-bold text-[var(--green2)]">
              {isAr ? 'نحو وإعراب القرآن الكريم الكامل' : 'Complete Qur’an Nahwu & I’rab'}
            </h2>
            <p className="text-[11px] text-[var(--green2)]/80">
              {isAr
                ? 'إعراب كل آيات السور الـ ١١٤ كلمةً بكلمة + قواعد النحو القرآني'
                : 'All 114 Surahs Word-by-Word I’rab + Complete Arabic Syntax'}
            </p>
          </div>
          <span className="w-11" />
        </div>

        <div className="max-w-md mx-auto grid grid-cols-2 gap-2 mt-3">
          <button
            onClick={() => setTab('irab')}
            className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${
              tab === 'irab' ? 'pill-active' : 'pill-inactive'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isAr ? 'إعراب الآيات (١١٤ سورة)' : 'Ayah I’rab (114 Surahs)'}</span>
          </button>
          <button
            onClick={() => setTab('grammar')}
            className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${
              tab === 'grammar' ? 'pill-active' : 'pill-inactive'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{isAr ? 'قواعد النحو القرآني' : 'Qur’an Grammar Book'}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-5 pb-20">
        <div className="max-w-4xl mx-auto space-y-4">
          {tab === 'irab' && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={surahNum}
                  onChange={(e) => {
                    setSurahNum(Number(e.target.value));
                    setAyahInSurah(1);
                  }}
                  className="min-h-[42px] px-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs font-bold text-[var(--ink)]"
                >
                  {surahs.map((s) => (
                    <option key={s.n} value={s.n}>
                      {isAr ? `${toAr(s.n)}. ${s.name}` : `${s.n}. ${s.en}`}
                    </option>
                  ))}
                </select>

                <select
                  value={ayahInSurah}
                  onChange={(e) => setAyahInSurah(Number(e.target.value))}
                  className="min-h-[42px] px-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs font-bold text-[var(--ink)]"
                >
                  {Array.from({ length: selectedSurah.count }, (_, idx) => idx + 1).map((aNum) => (
                    <option key={aNum} value={aNum}>
                      {isAr ? `الآية ${toAr(aNum)}` : `Ayah ${aNum}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mushaf-page p-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-[var(--mute)]">
                  <span className="font-bold text-[var(--green2)]">
                    {isAr
                      ? `سورة ${shortArabicSurahName(selectedSurah.name)} · آية ${toAr(selectedAyah.a)}`
                      : `${selectedSurah.en} ${selectedAyah.s}:${selectedAyah.a}`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onPlayAyah(selectedAyah.n, selectedAyah.n)}
                      className="px-3 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'استمع' : 'Listen'}</span>
                    </button>
                    <button
                      onClick={() => onOpenReader(selectedAyah.p, selectedAyah.n)}
                      className="px-3 py-1 rounded-full border border-[var(--line)] text-xs font-semibold text-[var(--green2)]"
                    >
                      {isAr ? 'المصحف' : 'Mushaf'}
                    </button>
                  </div>
                </div>

                <p className="font-quran text-2xl sm:text-[28px] leading-[2.2] text-center text-[var(--ink)]" dir="rtl">
                  <TajweedText
                    text={selectedAyah.x}
                    taggedText={tajweedTexts?.[selectedAyah.n - 1]}
                    enabled
                  />{' '}
                  <span className="ayah-end-mark">{toAr(selectedAyah.a)}</span>
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--paper-line)]">
                  <button
                    disabled={ayahInSurah <= 1}
                    onClick={() => setAyahInSurah((a) => Math.max(1, a - 1))}
                    className="text-xs font-bold text-[var(--green)] disabled:opacity-40"
                  >
                    {isAr ? '‹ الآية السابقة' : '‹ Prev Ayah'}
                  </button>
                  <span className="text-[11px] text-[var(--mute)]">
                    {morphReady
                      ? isAr
                        ? 'مُعرب القرآن الصرفي الكامل ✓'
                        : 'Full Qur’an Morphology Ready ✓'
                      : isAr
                      ? 'المحلل النحوي السريع'
                      : 'Instant Arabic I’rab'}
                  </span>
                  <button
                    disabled={ayahInSurah >= selectedSurah.count}
                    onClick={() => setAyahInSurah((a) => Math.min(selectedSurah.count, a + 1))}
                    className="text-xs font-bold text-[var(--green)] disabled:opacity-40"
                  >
                    {isAr ? 'الآية التالية ›' : 'Next Ayah ›'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {wordTokens.map((tok) => (
                  <div
                    key={tok.wordIndex}
                    className="surah-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[var(--mint)] text-[var(--green2)] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {isAr ? toAr(tok.wordIndex) : tok.wordIndex}
                      </span>
                      <div className="min-w-0">
                        <div className="font-quran text-2xl text-[var(--ink)] leading-tight" dir="rtl">
                          {tok.arabic}
                        </div>
                        <div className="text-xs text-[var(--mute)] mt-1 leading-relaxed">
                          {tok.detailAr}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-end space-y-0.5">
                      <div className="text-xs font-bold text-[var(--green)]">{tok.posAr}</div>
                      {tok.rootAr && (
                        <div className="text-[11px] text-[var(--mute)]">
                          {isAr ? `الجذر: ${tok.rootAr}` : `Root: ${tok.rootAr}`}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'grammar' && (
            <div className="space-y-3">
              {NAHWU_CHAPTERS.map((ch) => {
                const ay = ayahs[ch.ayahNum - 1];
                return (
                  <div key={ch.id} className="surah-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center justify-center shrink-0">
                          {isAr ? toAr(ch.num) : ch.num}
                        </span>
                        <h3 className="text-sm font-bold text-[var(--green2)]">
                          {isAr ? ch.titleAr : ch.titleEn}
                        </h3>
                      </div>
                      {ay && (
                        <button
                          onClick={() => onPlayAyah(ay.n, ay.n)}
                          className="px-3 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isAr ? 'استمع' : 'Listen'}</span>
                        </button>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[var(--ink)]/90 leading-relaxed">
                      {isAr ? ch.bodyAr : ch.bodyEn}
                    </p>

                    {ay && (
                      <div className="rounded-xl bg-[var(--paper)] border border-[var(--paper-line)] p-3 space-y-1.5">
                        <p className="font-quran text-2xl leading-[2] text-center text-[var(--ink)]" dir="rtl">
                          <TajweedText text={ay.x} taggedText={tajweedTexts?.[ay.n - 1]} enabled />
                        </p>
                        <div className="text-xs text-[var(--green2)] font-medium leading-relaxed flex items-start gap-1.5 pt-1 border-t border-[var(--paper-line)]">
                          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--green)]" />
                          <span>{ch.exampleIrabAr}</span>
                        </div>
                      </div>
                    )}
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
