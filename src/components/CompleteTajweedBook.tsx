import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Search,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { Ayah, Lang, Surah } from '../lib/types';
import { TAJWEED_BOOK_CHAPTERS, TAJWEED_50_QA } from '../lib/tajweedBookData';
import { TajweedLegendBar, TajweedText } from '../lib/tajweed';
import { shortArabicSurahName, toAr } from '../lib/quranLib';

type BookTab = 'book' | 'qa50' | 'quiz50';

interface CompleteTajweedBookProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  playingAyah: number;
  isPlaying: boolean;
  onPlayAyah: (ayahNum: number, endNum?: number) => void;
  onOpenReader: (page: number, ayahNum: number) => void;
}

export const CompleteTajweedBook: React.FC<CompleteTajweedBookProps> = ({
  open,
  onClose,
  lang,
  surahs,
  ayahs,
  tajweedTexts,
  playingAyah,
  isPlaying,
  onPlayAyah,
  onOpenReader,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<BookTab>('book');
  const [activeChapterId, setActiveChapterId] = useState<string>(TAJWEED_BOOK_CHAPTERS[0].id);
  const [qaQuery, setQaQuery] = useState('');
  const [expandedQa, setExpandedQa] = useState<Record<number, boolean>>({ 1: true });
  const [showAllQa, setShowAllQa] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizSelected, setQuizSelected] = useState<Record<number, number>>({});

  const filteredQa = useMemo(() => {
    const q = qaQuery.trim().toLowerCase();
    if (!q) return TAJWEED_50_QA;
    return TAJWEED_50_QA.filter(
      (item) =>
        item.qAr.includes(q) ||
        item.aAr.includes(q) ||
        item.categoryAr.includes(q) ||
        item.qEn.toLowerCase().includes(q) ||
        item.aEn.toLowerCase().includes(q) ||
        String(item.id) === q
    );
  }, [qaQuery]);

  if (!open) return null;

  const activeChapter =
    TAJWEED_BOOK_CHAPTERS.find((c) => c.id === activeChapterId) || TAJWEED_BOOK_CHAPTERS[0];

  const quizScore = Object.entries(quizSelected).reduce((acc, [idStr, choice]) => {
    const item = TAJWEED_50_QA.find((q) => q.id === Number(idStr));
    return acc + (item && item.correctIdx === choice ? 1 : 0);
  }, 0);
  const currentQ = TAJWEED_50_QA[quizIdx] || TAJWEED_50_QA[0];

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
              {isAr ? 'كتاب التجويد الكامل و٥٠ سؤالاً' : 'Complete Tajweed Book & 50 Q&A'}
            </h2>
            <p className="text-[11px] text-[var(--green2)]/80">
              {isAr
                ? 'المنهج الشامل للأحكام + بنك الـ ٥٠ سؤالاً وجواباً'
                : '8 Comprehensive Chapters · 50 Scholarly Q&A'}
            </p>
          </div>
          <span className="w-11" />
        </div>

        <div className="max-w-lg mx-auto grid grid-cols-3 gap-2 mt-3">
          {(
            [
              ['book', isAr ? 'الكتاب الكامل' : 'Tajweed Book', BookOpen],
              ['qa50', isAr ? '٥٠ سؤال وجواب' : '50 Q&A', HelpCircle],
              ['quiz50', isAr ? 'اختبار (٥٠)' : '50 Quiz', Award],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`min-h-[40px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all px-2 ${
                tab === id ? 'pill-active' : 'pill-inactive'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-5 pb-20">
        <div className="max-w-4xl mx-auto space-y-4">
          {tab === 'book' && (
            <>
              <div className="surah-card rounded-2xl p-3">
                <div className="text-xs font-bold text-[var(--green2)] mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--green)]" />
                  <span>{isAr ? 'دليل ألوان التجويد في المصحف' : 'Mushaf Tajweed Color Key'}</span>
                </div>
                <TajweedLegendBar lang={lang} />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {TAJWEED_BOOK_CHAPTERS.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => setActiveChapterId(ch.id)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold shrink-0 border transition-colors ${
                      activeChapterId === ch.id
                        ? 'bg-[var(--green)] text-[var(--on-green)] border-transparent'
                        : 'bg-[var(--card)] text-[var(--green2)] border-[var(--line)]'
                    }`}
                  >
                    {isAr ? `${toAr(ch.num)}. ${ch.titleAr}` : `${ch.num}. ${ch.titleEn}`}
                  </button>
                ))}
              </div>

              <div className="surah-card rounded-2xl p-4 space-y-1.5 bg-[var(--mint)]/45">
                <h3 className="text-base font-bold text-[var(--green2)]">
                  {isAr
                    ? `الباب ${toAr(activeChapter.num)}: ${activeChapter.titleAr}`
                    : `Chapter ${activeChapter.num}: ${activeChapter.titleEn}`}
                </h3>
                <p className="text-xs text-[var(--mute)] leading-relaxed">{activeChapter.summaryAr}</p>
              </div>

              {activeChapter.sections.map((sec, idx) => {
                const ay = ayahs[sec.ayahNum - 1];
                const sr = ay ? surahs[ay.s - 1] : null;
                const activeAudio = ay && playingAyah === ay.n && isPlaying;
                return (
                  <div key={idx} className="surah-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[var(--ink)]">
                          {isAr ? sec.headingAr : sec.headingEn}
                        </h4>
                        {sec.lettersAr && (
                          <div className="text-xs font-bold text-[var(--green)] mt-1">
                            {isAr ? 'الحروف: ' : 'Letters: '}
                            {sec.lettersAr}
                          </div>
                        )}
                      </div>
                      {ay && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => onPlayAyah(ay.n, ay.n)}
                            className="min-h-[34px] px-3 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isAr ? 'استمع' : 'Listen'}</span>
                          </button>
                          <button
                            onClick={() => onOpenReader(ay.p, ay.n)}
                            className="min-h-[34px] px-3 rounded-full border border-[var(--line)] text-xs font-semibold text-[var(--green2)]"
                          >
                            {isAr ? 'المصحف' : 'Open'}
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[var(--ink)]/90 leading-relaxed">
                      {isAr ? sec.bodyAr : sec.bodyEn}
                    </p>

                    {ay && sr && (
                      <div
                        className={`rounded-xl bg-[var(--paper)] border px-3.5 py-2.5 text-center transition-all ${
                          activeAudio
                            ? 'border-[var(--green)] bg-[var(--hl)] ring-2 ring-[var(--green)]/40'
                            : 'border-[var(--paper-line)]'
                        }`}
                      >
                        <p className="font-quran text-2xl leading-[2.1] text-[var(--ink)]" dir="rtl" lang="ar">
                          <TajweedText
                            text={ay.x}
                            taggedText={tajweedTexts?.[ay.n - 1]}
                            enabled
                          />{' '}
                          <span className="ayah-end-mark">{toAr(ay.a)}</span>
                        </p>
                        <div className="text-[11px] text-[var(--mute)] mt-1">
                          {isAr
                            ? `سورة ${shortArabicSurahName(sr.name)} · آية ${toAr(ay.a)}`
                            : `${sr.en} ${ay.s}:${ay.a}`}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {tab === 'qa50' && (
            <>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--mute)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                  <input
                    type="search"
                    value={qaQuery}
                    onChange={(e) => setQaQuery(e.target.value)}
                    placeholder={isAr ? 'ابحث في الـ ٥٠ سؤالاً (المد، القلقلة، النون...)' : 'Search 50 Tajweed Q&A...'}
                    className="w-full min-h-[42px] rounded-2xl bg-[var(--card)] border border-[var(--line)] ps-10 pe-3 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--green)]"
                  />
                </div>
                <button
                  onClick={() => setShowAllQa((v) => !v)}
                  className="min-h-[42px] px-3 rounded-2xl bg-[var(--mint)] text-[var(--green2)] border border-[var(--line)] text-xs font-bold shrink-0"
                >
                  {showAllQa ? (isAr ? 'طيّ الكل' : 'Collapse') : isAr ? 'إظهار الكل' : 'Expand All'}
                </button>
              </div>

              <div className="space-y-2.5">
                {filteredQa.map((item) => {
                  const isOpen = showAllQa || !!expandedQa[item.id];
                  const ay = item.ayahNum ? ayahs[item.ayahNum - 1] : null;
                  return (
                    <div key={item.id} className="surah-card rounded-2xl p-3.5 space-y-2">
                      <button
                        onClick={() => {
                          if (showAllQa) {
                            setShowAllQa(false);
                            setExpandedQa({ [item.id]: false });
                          } else {
                            setExpandedQa((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                          }
                        }}
                        className="w-full text-start flex items-start gap-3"
                      >
                        <span className="w-7 h-7 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                          {isAr ? toAr(item.id) : item.id}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[11px] font-bold text-[var(--green)]">
                            {isAr ? item.categoryAr : item.categoryEn}
                          </div>
                          <div className="text-sm font-bold text-[var(--ink)] mt-0.5 leading-snug">
                            {isAr ? item.qAr : item.qEn}
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-[var(--mute)] shrink-0 mt-1 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="rounded-xl bg-[var(--mint)]/55 border border-[var(--line)] p-3 text-xs sm:text-sm text-[var(--ink)] leading-relaxed space-y-1.5">
                          <div>
                            <span className="font-bold text-[var(--green2)]">
                              {isAr ? 'الجواب: ' : 'Answer: '}
                            </span>
                            <span>{isAr ? item.aAr : item.aEn}</span>
                          </div>
                          {!isAr && (
                            <p className="text-[11px] text-[var(--mute)] text-right" dir="rtl">
                              {item.aAr}
                            </p>
                          )}
                          {ay && (
                            <div className="mt-2 pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2">
                              <span className="font-quran text-lg text-[var(--ink)]" dir="rtl">
                                <TajweedText
                                  text={ay.x}
                                  taggedText={tajweedTexts?.[ay.n - 1]}
                                  enabled
                                />
                              </span>
                              <button
                                onClick={() => onPlayAyah(ay.n, ay.n)}
                                className="px-2.5 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[11px] font-bold flex items-center gap-1 shrink-0"
                              >
                                <Volume2 className="w-3 h-3" />
                                <span>{isAr ? 'استمع' : 'Listen'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'quiz50' && currentQ && (
            <div className="space-y-4">
              <div className="surah-card rounded-2xl p-3.5 flex items-center justify-between">
                <div className="text-xs font-bold text-[var(--green2)] tabular-nums">
                  {isAr
                    ? `السؤال ${toAr(quizIdx + 1)} من ٥٠`
                    : `Question ${quizIdx + 1} of 50`}
                </div>
                <div className="text-xs font-bold px-3 py-1 rounded-full bg-[var(--mint)] text-[var(--green2)] tabular-nums">
                  {isAr
                    ? `النتيجة: ${toAr(quizScore)} / ${toAr(Object.keys(quizSelected).length)}`
                    : `Score: ${quizScore} / ${Object.keys(quizSelected).length}`}
                </div>
              </div>

              <div className="mushaf-page p-5 space-y-2">
                <div className="text-[11px] font-bold text-[var(--green)]">
                  {isAr ? currentQ.categoryAr : currentQ.categoryEn}
                </div>
                <h3 className="text-base font-bold text-[var(--ink)] leading-relaxed">
                  {isAr ? currentQ.qAr : currentQ.qEn}
                </h3>
                {!isAr && (
                  <p className="text-xs text-[var(--mute)]" dir="rtl">
                    {currentQ.qAr}
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                {currentQ.optionsAr.map((opt, idx) => {
                  const chosen = quizSelected[currentQ.id];
                  const answered = chosen !== undefined;
                  const isRight = idx === currentQ.correctIdx;
                  const isMine = chosen === idx;
                  let cls = 'surah-card hover:border-[var(--green)]/40';
                  if (answered) {
                    if (isRight) cls = 'bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-600';
                    else if (isMine) cls = 'bg-red-50 dark:bg-red-950/40 border-2 border-red-500';
                  }
                  return (
                    <button
                      key={idx}
                      disabled={answered}
                      onClick={() =>
                        setQuizSelected((prev) => ({ ...prev, [currentQ.id]: idx }))
                      }
                      className={`w-full rounded-2xl p-3.5 text-start flex items-center justify-between gap-2 transition-all ${cls}`}
                    >
                      <span className="text-sm font-semibold text-[var(--ink)]">{opt}</span>
                      {answered && isRight && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                      {answered && isMine && !isRight && <XCircle className="w-5 h-5 text-red-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {quizSelected[currentQ.id] !== undefined && (
                <div className="rounded-2xl bg-[var(--mint)]/70 border border-[var(--line)] p-3.5 text-xs text-[var(--ink)] leading-relaxed">
                  <b>{isAr ? 'التوضيح: ' : 'Explanation: '}</b>
                  {isAr ? currentQ.aAr : currentQ.aEn}
                </div>
              )}

              <div className="flex items-center justify-between gap-2.5">
                <button
                  disabled={quizIdx <= 0}
                  onClick={() => setQuizIdx((i) => Math.max(0, i - 1))}
                  className="flex-1 min-h-[42px] rounded-full border border-[var(--line)] text-xs font-bold text-[var(--green2)] disabled:opacity-40"
                >
                  {isAr ? 'السؤال السابق' : 'Previous'}
                </button>
                <button
                  disabled={quizIdx >= TAJWEED_50_QA.length - 1}
                  onClick={() => setQuizIdx((i) => Math.min(TAJWEED_50_QA.length - 1, i + 1))}
                  className="flex-1 min-h-[42px] rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold disabled:opacity-40"
                >
                  {isAr ? 'السؤال التالي' : 'Next'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
