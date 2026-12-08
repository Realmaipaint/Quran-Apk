import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Volume2,
  BookOpen,
  Sparkles,
  Award,
  HelpCircle,
  Square,
} from 'lucide-react';
import type { Ayah, Lang, Surah } from '../lib/types';
import { TAJWEED_RULES, TajweedText } from '../lib/tajweed';
import { shortArabicSurahName, toAr } from '../lib/quranLib';

export type FeatureStudioId = null | 'tajweed_guide' | 'hifz_quiz' | 'tafsir_hub';

interface FeatureStudiosProps {
  active: FeatureStudioId;
  onClose: () => void;
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  translation: string[] | null;
  playingAyah: number;
  isPlaying: boolean;
  onPlayAyah: (ayahNum: number, endNum?: number) => void;
  onStopAudio: () => void;
  onOpenReader: (page: number, ayahNum: number) => void;
  onOpenTajweedBook?: () => void;
}

export const FeatureStudios: React.FC<FeatureStudiosProps> = ({
  active,
  onClose,
  lang,
  surahs,
  ayahs,
  tajweedTexts,
  translation,
  playingAyah,
  isPlaying,
  onPlayAyah,
  onStopAudio,
  onOpenReader,
  onOpenTajweedBook,
}) => {
  const isAr = lang === 'ar';

  // Hifz Quiz state
  const [quizSurah, setQuizSurah] = useState(78);
  const [quizSeed, setQuizSeed] = useState(1);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState({ right: 0, total: 0 });

  // Tafsir Explorer state
  const [tafsirSurah, setTafsirSurah] = useState(1);

  const quizQuestion = useMemo(() => {
    const s = surahs[quizSurah - 1];
    if (!s || s.count < 4) return null;
    const promptOffset = (quizSeed * 7) % (s.count - 1);
    const promptAyah = ayahs[s.start - 1 + promptOffset];
    const correctAyah = ayahs[s.start - 1 + promptOffset + 1];
    const distractors: Ayah[] = [];
    for (let k = 1; k <= s.count && distractors.length < 3; k++) {
      const idx = s.start - 1 + ((promptOffset + k * 3 + 1) % s.count);
      const cand = ayahs[idx];
      if (
        cand &&
        cand.n !== correctAyah.n &&
        cand.n !== promptAyah.n &&
        !distractors.some((d) => d.n === cand.n)
      ) {
        distractors.push(cand);
      }
    }
    const options = [correctAyah, ...distractors].sort(
      (a, b) => ((a.n + quizSeed) % 11) - ((b.n + quizSeed) % 11)
    );
    return { surah: s, promptAyah, correctAyah, options };
  }, [ayahs, quizSeed, quizSurah, surahs]);

  if (!active) return null;

  const titles: Record<Exclude<FeatureStudioId, null>, string> = {
    tajweed_guide: isAr ? 'دليل أحكام التجويد الكامل' : 'Complete Tajweed Rules Guide',
    hifz_quiz: isAr ? 'اختبار الحفظ والمتشابهات' : 'Hifz & Continuation Quiz',
    tafsir_hub: isAr ? 'التدبر والتفسير الميسر' : 'Tafsir & Reflection Explorer',
  };

  return (
    <div className="fixed inset-0 z-[72] bg-[var(--tint)] flex flex-col">
      <header
        className="mint-header px-4 pb-5"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <button
            onClick={onClose}
            aria-label={isAr ? 'رجوع' : 'Back'}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>
          <h2 className="text-base font-bold text-[var(--green2)]">{titles[active]}</h2>
          <span className="w-11" />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-5 pb-12">
        <div className="max-w-3xl mx-auto">
          {/* 1. Interactive Tajweed Rules Atlas (synced 1:1 with actual played ayah) */}
          {active === 'tajweed_guide' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[var(--mint)] border border-[var(--line)] p-3.5 text-xs text-[var(--green2)] leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {isAr
                      ? 'كل حكم يعرض الآية المطابقة تماماً للتلاوة المسموعة مع تتبع مباشر أثناء الاستماع.'
                      : 'Each rule plays and highlights the exact matching Qur’an verse with live tracing.'}
                  </span>
                </div>
                {onOpenTajweedBook && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenTajweedBook();
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold shrink-0 flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{isAr ? 'كتاب التجويد + ٥٠ سؤالاً' : 'Full Book + 50 Q&A'}</span>
                  </button>
                )}
              </div>

              {TAJWEED_RULES.map((rule) => {
                const sampleAyahNum = rule.sampleAyahNum;
                const sampleAyah = ayahs[sampleAyahNum - 1];
                const isTracingThis = isPlaying && playingAyah === sampleAyahNum;
                const displayText = sampleAyah ? sampleAyah.x : rule.example;

                return (
                  <div
                    key={rule.code}
                    className={`surah-card rounded-2xl p-4 space-y-2.5 transition-all ${
                      isTracingThis ? 'ring-2 ring-[var(--green)] bg-[var(--mint)]/35' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-4 h-4 rounded-full shrink-0 ring-2 ring-white shadow-sm"
                          style={{ backgroundColor: rule.color }}
                        />
                        <h3 className="text-sm font-bold text-[var(--ink)]">
                          {isAr ? rule.ar : rule.en}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isTracingThis ? (
                          <button
                            onClick={onStopAudio}
                            className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-semibold flex items-center gap-1"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            <span>{isAr ? 'إيقاف' : 'Stop'}</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => onPlayAyah(sampleAyahNum, sampleAyahNum)}
                            className="px-3 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-semibold flex items-center gap-1"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isAr ? 'استمع' : 'Listen'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-[var(--mute)] leading-relaxed">
                      {isAr ? rule.descAr : rule.descEn}
                    </p>

                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-center transition-colors ${
                        isTracingThis
                          ? 'bg-[var(--hl)] border-[var(--green)]'
                          : 'bg-[var(--paper)] border-[var(--paper-line)]'
                      }`}
                    >
                      <div className="font-quran text-2xl leading-[2.05]" dir="rtl" lang="ar">
                        <TajweedText
                          text={displayText}
                          taggedText={tajweedTexts?.[sampleAyahNum - 1]}
                          enabled
                        />{' '}
                        {sampleAyah && (
                          <span className="ayah-end-mark">{toAr(sampleAyah.a)}</span>
                        )}
                      </div>
                      {sampleAyah && (
                        <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--mute)] mt-1">
                          <span>
                            {isAr
                              ? `${shortArabicSurahName(surahs[sampleAyah.s - 1].name)} · آية ${toAr(sampleAyah.a)}`
                              : `${surahs[sampleAyah.s - 1].en} ${sampleAyah.s}:${sampleAyah.a}`}
                          </span>
                          {isTracingThis && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[10px] font-bold">
                              {isAr ? 'جاري التلاوة والتتبع' : 'Playing'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. Hifz & Continuation Quiz */}
          {active === 'hifz_quiz' && quizQuestion && (
            <div className="space-y-4">
              <div className="surah-card rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <select
                  value={quizSurah}
                  onChange={(e) => {
                    setQuizSurah(Number(e.target.value));
                    setQuizChoice(null);
                    setQuizSeed((s) => s + 1);
                  }}
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-xs font-bold text-[var(--ink)]"
                >
                  {surahs
                    .filter((s) => s.count >= 4)
                    .map((s) => (
                      <option key={s.n} value={s.n}>
                        {isAr ? `${toAr(s.n)}. ${s.name}` : `${s.n}. ${s.en}`}
                      </option>
                    ))}
                </select>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--mint)] text-[var(--green2)] text-xs font-bold tabular-nums">
                  <Award className="w-4 h-4" />
                  <span>
                    {isAr
                      ? `${toAr(quizScore.right)}/${toAr(quizScore.total)}`
                      : `${quizScore.right}/${quizScore.total}`}
                  </span>
                </div>
              </div>

              <div className="mushaf-page p-5 text-center space-y-2">
                <div className="text-xs font-bold text-[var(--green)] flex items-center justify-center gap-1.5">
                  <HelpCircle className="w-4 h-4" />
                  <span>{isAr ? 'أكمل الآية التالية لهذه الآية:' : 'Select the next verse after:'}</span>
                </div>
                <p className="font-quran text-2xl leading-[2.15] text-[var(--ink)]" dir="rtl" lang="ar">
                  <TajweedText
                    text={quizQuestion.promptAyah.x}
                    taggedText={tajweedTexts?.[quizQuestion.promptAyah.n - 1]}
                    enabled
                  />{' '}
                  <span className="ayah-end-mark">{toAr(quizQuestion.promptAyah.a)}</span>
                </p>
                <div className="flex justify-center gap-2 pt-1">
                  <button
                    onClick={() => onPlayAyah(quizQuestion.promptAyah.n, quizQuestion.promptAyah.n)}
                    className="text-xs font-bold text-[var(--green)] flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'استماع للآية' : 'Listen'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {quizQuestion.options.map((opt) => {
                  const chosen = quizChoice !== null;
                  const isCorrect = opt.n === quizQuestion.correctAyah.n;
                  const isSelected = quizChoice === opt.n;
                  let cls = 'surah-card hover:border-[var(--green)]/40';
                  if (chosen) {
                    if (isCorrect) cls = 'bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-600';
                    else if (isSelected) cls = 'bg-red-50 dark:bg-red-950/40 border-2 border-red-500';
                  }
                  return (
                    <button
                      key={opt.n}
                      disabled={chosen}
                      onClick={() => {
                        setQuizChoice(opt.n);
                        setQuizScore((prev) => ({
                          right: prev.right + (isCorrect ? 1 : 0),
                          total: prev.total + 1,
                        }));
                      }}
                      className={`w-full rounded-2xl p-3.5 text-right transition-all ${cls}`}
                    >
                      <p className="font-quran text-xl leading-[2] text-[var(--ink)]" dir="rtl" lang="ar">
                        <TajweedText text={opt.x} taggedText={tajweedTexts?.[opt.n - 1]} enabled />
                      </p>
                    </button>
                  );
                })}
              </div>

              {quizChoice !== null && (
                <button
                  onClick={() => {
                    setQuizChoice(null);
                    setQuizSeed((s) => s + 1);
                  }}
                  className="w-full min-h-[44px] rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-bold"
                >
                  {isAr ? 'السؤال التالي' : 'Next Question'}
                </button>
              )}
            </div>
          )}

          {/* 3. Tafsir Explorer */}
          {active === 'tafsir_hub' && (
            <div className="space-y-3">
              <div className="surah-card rounded-2xl p-3 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--green)] shrink-0" />
                <select
                  value={tafsirSurah}
                  onChange={(e) => setTafsirSurah(Number(e.target.value))}
                  className="flex-1 min-h-[40px] bg-transparent text-sm font-bold text-[var(--ink)] focus:outline-none"
                >
                  {surahs.map((s) => (
                    <option key={s.n} value={s.n}>
                      {isAr ? `${toAr(s.n)}. ${s.name}` : `${s.n}. ${s.en}`}
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const s = surahs[tafsirSurah - 1];
                const slice = ayahs.slice(s.start - 1, s.start - 1 + Math.min(s.count, 50));
                return slice.map((a) => (
                  <div key={a.n} className="surah-card rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--green2)]">
                        {isAr ? `${s.name} · آية ${toAr(a.a)}` : `${s.en} ${a.s}:${a.a}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onPlayAyah(a.n, a.n)}
                          className="text-xs font-semibold text-[var(--green)] flex items-center gap-1"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isAr ? 'استماع' : 'Listen'}</span>
                        </button>
                        <button
                          onClick={() => onOpenReader(a.p, a.n)}
                          className="text-xs font-semibold text-[var(--mute)] hover:text-[var(--green)]"
                        >
                          {isAr ? 'المصحف' : 'Mushaf'}
                        </button>
                      </div>
                    </div>
                    <p className="font-quran text-2xl leading-[2.1] text-right text-[var(--ink)]" dir="rtl" lang="ar">
                      <TajweedText text={a.x} taggedText={tajweedTexts?.[a.n - 1]} enabled />
                    </p>
                    <p className="text-xs text-[var(--mute)] leading-relaxed">
                      {translation?.[a.n - 1] ||
                        (isAr
                          ? 'فعّل «التفسير الميسر» من إعدادات القراءة لعرض التفسير الكامل لكل آية.'
                          : 'Enable Arabic/English/Hausa Tafsir in Reading Settings to view full commentary.')}
                    </p>
                  </div>
                ));
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
