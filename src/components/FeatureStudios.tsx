import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Volume2,
  CheckCircle2,
  RotateCcw,
  BookOpen,
  Sparkles,
  Award,
  Sun,
  Moon,
  HelpCircle,
} from 'lucide-react';
import type { Ayah, Lang, Surah } from '../lib/types';
import { TAJWEED_RULES, TajweedText } from '../lib/tajweed';
import { shortArabicSurahName, toAr } from '../lib/quranLib';

export type FeatureStudioId = null | 'tajweed_guide' | 'adhkar' | 'hifz_quiz' | 'tafsir_hub';

interface FeatureStudiosProps {
  active: FeatureStudioId;
  onClose: () => void;
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  tajweedTexts: string[] | null;
  translation: string[] | null;
  onPlayAyah: (ayahNum: number, endNum?: number) => void;
  onOpenReader: (page: number, ayahNum: number) => void;
}

interface AdhkarItem {
  id: string;
  cat: 'morning' | 'evening' | 'sleep';
  arabic: string;
  sourceAr: string;
  sourceEn: string;
  target: number;
}

const ADHKAR_LIST: AdhkarItem[] = [
  {
    id: 'kursi',
    cat: 'morning',
    arabic:
      'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ',
    sourceAr: 'آية الكرسي — البقرة ٢٥٥',
    sourceEn: 'Ayat al-Kursi — Al-Baqarah 255',
    target: 1,
  },
  {
    id: 'sayyid',
    cat: 'morning',
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    sourceAr: 'سيد الاستغفار — رواه البخاري',
    sourceEn: 'Sayyid al-Istighfar — Al-Bukhari',
    target: 1,
  },
  {
    id: 'bismillah_harm',
    cat: 'morning',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    sourceAr: 'ثلاث مرات صباحاً ومساءً — أبو داود والترمذي',
    sourceEn: '3× morning & evening — Abu Dawud',
    target: 3,
  },
  {
    id: 'raditu',
    cat: 'morning',
    arabic:
      'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
    sourceAr: 'ثلاث مرات — أحمد وأبو داود',
    sourceEn: '3× — Ahmad & Abu Dawud',
    target: 3,
  },
  {
    id: 'asbahna',
    cat: 'morning',
    arabic:
      'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
    sourceAr: 'أذكار الصباح — رواه مسلم',
    sourceEn: 'Morning Remembrance — Muslim',
    target: 1,
  },
  {
    id: 'amsayna',
    cat: 'evening',
    arabic:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ',
    sourceAr: 'أذكار المساء — رواه مسلم',
    sourceEn: 'Evening Remembrance — Muslim',
    target: 1,
  },
  {
    id: 'hasbi',
    cat: 'evening',
    arabic: 'حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ ۖ عَلَيْهِ تَوَكَّلْتُ ۖ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
    sourceAr: 'سبع مرات — التوبة ١٢٩',
    sourceEn: '7× — At-Tawbah 129',
    target: 7,
  },
  {
    id: 'subhan_bihamdih',
    cat: 'evening',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ',
    sourceAr: 'ثلاث مرات — رواه مسلم',
    sourceEn: '3× — Sahih Muslim',
    target: 3,
  },
  {
    id: 'bismik_sleep',
    cat: 'sleep',
    arabic: 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ',
    sourceAr: 'أذكار النوم — متفق عليه',
    sourceEn: 'Before Sleep — Bukhari & Muslim',
    target: 1,
  },
  {
    id: 'quran_dua',
    cat: 'sleep',
    arabic: 'اللَّهُمَّ ارْحَمْنِي بِالْقُرْآنِ وَاجْعَلْهُ لِي إِمَامًا وَنُورًا وَهُدًى وَرَحْمَةً',
    sourceAr: 'دعاء ختم القرآن وتدبره',
    sourceEn: 'Du’a for Qur’an Light & Mercy',
    target: 1,
  },
];

// Representative ayah indices for Tajweed examples
const TAJWEED_SAMPLE_AYAH: Record<string, number> = {
  g: 6222, // Al-Ikhlas / Al-Nas
  f: 6235,
  q: 6222,
  n: 7,
  i: 6208,
  a: 6204,
  u: 6225,
  h: 2,
};

export const FeatureStudios: React.FC<FeatureStudiosProps> = ({
  active,
  onClose,
  lang,
  surahs,
  ayahs,
  tajweedTexts,
  translation,
  onPlayAyah,
  onOpenReader,
}) => {
  const isAr = lang === 'ar';

  // Adhkar state
  const [dhikrTab, setDhikrTab] = useState<'morning' | 'evening' | 'sleep'>('morning');
  const [dhikrProgress, setDhikrProgress] = useState<Record<string, number>>({});

  // Hifz Quiz state
  const [quizSurah, setQuizSurah] = useState(78); // An-Naba default (Juz Amma)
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
      if (cand && cand.n !== correctAyah.n && cand.n !== promptAyah.n && !distractors.some((d) => d.n === cand.n)) {
        distractors.push(cand);
      }
    }
    const options = [correctAyah, ...distractors].sort((a, b) => ((a.n + quizSeed) % 11) - ((b.n + quizSeed) % 11));
    return { surah: s, promptAyah, correctAyah, options };
  }, [ayahs, quizSeed, quizSurah, surahs]);

  if (!active) return null;

  const titles: Record<Exclude<FeatureStudioId, null>, string> = {
    tajweed_guide: isAr ? 'دليل أحكام التجويد الكامل' : 'Complete Tajweed Rules Guide',
    adhkar: isAr ? 'أذكار الصباح والمساء وحصن المسلم' : 'Morning & Evening Adhkar',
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
          {/* 1. Interactive Tajweed Rules Atlas */}
          {active === 'tajweed_guide' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[var(--mint)] border border-[var(--line)] p-3.5 text-xs text-[var(--green2)] leading-relaxed flex items-start gap-2">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'جميع أحكام التجويد مفعلة ومُلونة في كل صفحات المصحف وآية اليوم والبحث والمصحح الصوتي. اضغط على «استمع» لسماع تطبيق عملي لكل حكم.'
                    : 'All Tajweed rules are color-coded across the Mushaf, Verse of the Day, and Voice Corrector.'}
                </span>
              </div>

              {TAJWEED_RULES.map((rule) => {
                const sampleAyahNum = TAJWEED_SAMPLE_AYAH[rule.code] || 1;
                const sampleAyah = ayahs[sampleAyahNum - 1];
                return (
                  <div key={rule.code} className="surah-card rounded-2xl p-4 space-y-2.5">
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
                      <button
                        onClick={() => onPlayAyah(sampleAyahNum, sampleAyahNum)}
                        className="px-3 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-semibold flex items-center gap-1"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'استمع' : 'Listen'}</span>
                      </button>
                    </div>

                    <p className="text-xs text-[var(--mute)] leading-relaxed">
                      {isAr ? rule.descAr : rule.descEn}
                    </p>

                    <div className="rounded-xl bg-[var(--paper)] border border-[var(--paper-line)] px-3.5 py-2 text-center">
                      <div className="font-quran text-2xl leading-[2]" dir="rtl" lang="ar">
                        <TajweedText
                          text={rule.example}
                          enabled
                        />
                      </div>
                      {sampleAyah && (
                        <div className="text-[11px] text-[var(--mute)] mt-0.5">
                          {isAr
                            ? `${shortArabicSurahName(surahs[sampleAyah.s - 1].name)} · آية ${toAr(sampleAyah.a)}`
                            : `${surahs[sampleAyah.s - 1].en} ${sampleAyah.s}:${sampleAyah.a}`}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. Adhkar Studio */}
          {active === 'adhkar' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['morning', isAr ? 'الصباح' : 'Morning', Sun],
                    ['evening', isAr ? 'المساء' : 'Evening', Moon],
                    ['sleep', isAr ? 'النوم والقرآن' : 'Sleep & Du’a', Sparkles],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    onClick={() => setDhikrTab(id)}
                    className={`min-h-[42px] rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      dhikrTab === id ? 'pill-active' : 'pill-inactive'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {ADHKAR_LIST.filter((d) => d.cat === dhikrTab).map((item) => {
                  const doneCount = dhikrProgress[item.id] || 0;
                  const completed = doneCount >= item.target;
                  return (
                    <div
                      key={item.id}
                      className={`surah-card rounded-2xl p-4 transition-all ${
                        completed ? 'border-[var(--green)] bg-[var(--mint)]/40' : ''
                      }`}
                    >
                      <p className="font-quran text-2xl leading-[2.15] text-right text-[var(--ink)]" dir="rtl" lang="ar">
                        {item.arabic}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[var(--line)]">
                        <span className="text-[11px] text-[var(--mute)]">
                          {isAr ? item.sourceAr : item.sourceEn}
                        </span>
                        <div className="flex items-center gap-2">
                          {doneCount > 0 && (
                            <button
                              onClick={() => setDhikrProgress((p) => ({ ...p, [item.id]: 0 }))}
                              className="w-8 h-8 rounded-full border border-[var(--line)] flex items-center justify-center text-[var(--mute)]"
                              aria-label="Reset"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (navigator.vibrate) navigator.vibrate(10);
                              setDhikrProgress((p) => ({
                                ...p,
                                [item.id]: Math.min(item.target, (p[item.id] || 0) + 1),
                              }));
                            }}
                            className={`min-h-[36px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 tabular-nums transition-transform active:scale-95 ${
                              completed
                                ? 'bg-[var(--mint)] text-[var(--green2)]'
                                : 'bg-[var(--green)] text-[var(--on-green)]'
                            }`}
                          >
                            {completed && <CheckCircle2 className="w-3.5 h-3.5" />}
                            <span>
                              {isAr
                                ? `${toAr(doneCount)} / ${toAr(item.target)}`
                                : `${doneCount} / ${item.target}`}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Hifz & Continuation Quiz */}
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
                    {isAr ? `${toAr(quizScore.right)}/${toAr(quizScore.total)}` : `${quizScore.right}/${quizScore.total}`}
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

          {/* 4. Tafsir Explorer */}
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
