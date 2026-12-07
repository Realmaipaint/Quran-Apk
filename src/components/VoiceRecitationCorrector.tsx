import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  BookOpen,
  Eye,
  EyeOff,
  ShieldCheck,
  Award,
} from 'lucide-react';
import type { Ayah, Lang, RiwayahId, Surah } from '../lib/types';
import { normalizeArabic, shortArabicSurahName, toAr } from '../lib/quranLib';
import { analyzeArabicTajweed, TajweedText } from '../lib/tajweed';
import { riwayahOf } from '../lib/riwayat';

interface MistakeEntry {
  id: number;
  ayahNum: number;
  surahName: string;
  ayahInSurah: number;
  wordIndex: number;
  expectedWord: string;
  spokenWord: string;
  tajweedHint?: string;
}

interface VoiceRecitationCorrectorProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  surahs: Surah[];
  ayahs: Ayah[];
  initialAyahNum: number;
  tajweedTexts: string[] | null;
  riwayahTexts?: string[] | null;
  riwayahId: RiwayahId;
  onPlayCorrectionAyah: (ayahNum: number) => void;
  onStopCorrectionAudio: () => void;
  isAudioPlaying: boolean;
}

/**
 * Huruf Muqatta'at canonical spoken expansion so reciting "ألف لام ميم" matches "الم" accurately.
 */
const MUQATTAAT_MAP: Record<string, string[]> = {
  الم: ['الف لام ميم', 'الم'],
  المص: ['الف لام ميم صاد', 'المص'],
  الر: ['الف لام را', 'الف لام راء', 'الر'],
  المر: ['الف لام ميم را', 'الف لام ميم راء', 'المر'],
  كهيعص: ['كاف ها يا عين صاد', 'كهيعص'],
  طه: ['طا ها', 'طه'],
  طسم: ['طا سين ميم', 'طسم'],
  طس: ['طا سين', 'طس'],
  يس: ['يا سين', 'يس'],
  ص: ['صاد', 'ص'],
  حم: ['حا ميم', 'حم'],
  عسق: ['عين سين قاف', 'عسق'],
  ق: ['قاف', 'ق'],
  ن: ['نون', 'ن'],
};

const ISTIADHA_WORDS = new Set(['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم']);
const BASMALAH_WORDS = new Set(['بسم', 'الله', 'الرحمن', 'الرحمان', 'الرحيم']);

/**
 * Strips diacritics while optionally keeping dagger Alif (\u0670) so Quranic orthography rules match reliably.
 */
function stripHarakat(s: string, keepDaggerAlif: boolean): string {
  const re = keepDaggerAlif
    ? /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640\u08D3-\u08FF]/g
    : /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08D3-\u08FF]/g;
  return String(s)
    .replace(re, '')
    .replace(/[آأإٱء]/g, (ch) => (ch === 'ء' ? '' : 'ا'))
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(keepDaggerAlif ? /[^\u0621-\u064A\u0670\s]/g : /[^\u0621-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Maps common Quranic Uthmani spellings (after harakat stripping) into standard spoken Arabic forms.
 */
function expandUthmaniForm(cleanWithDagger: string): string {
  return cleanWithDagger
    .replace(/و\u0670/g, 'وا')
    .replace(/\u0670/g, 'ا')
    .replace(/صلو[ةه]/g, 'صلاه')
    .replace(/زكو[ةه]/g, 'زكاه')
    .replace(/حيو[ةه]/g, 'حياه')
    .replace(/غدو[ةه]/g, 'غداه')
    .replace(/نجو[ةه]/g, 'نجاه')
    .replace(/سموت|سموات/g, 'سماوات')
    .replace(/الرحمن/g, 'الرحمان')
    .replace(/علمين/g, 'عالمين')
    .replace(/اولئك|اولائك/g, 'اولائك')
    .replace(/ملئك/g, 'ملائك')
    .replace(/ابرهيم/g, 'ابراهيم')
    .replace(/اسمعيل/g, 'اسماعيل')
    .replace(/اسحق/g, 'اسحاق')
    .replace(/سليمن/g, 'سليمان')
    .replace(/هرون/g, 'هارون')
    .replace(/لقمن/g, 'لقمان')
    .replace(/عمرن/g, 'عمران')
    .replace(/شيطن/g, 'شيطان')
    .replace(/سبحن/g, 'سبحان')
    .replace(/سلطن/g, 'سلطان')
    .replace(/فرعن/g, 'فرعون')
    .replace(/القران|قران/g, (m) => (m.startsWith('ال') ? 'القران' : 'قران'))
    .replace(/هؤلا|هولا/g, 'هاؤلاء')
    .replace(/ذلك/g, 'ذالك')
    .replace(/هذ[ها]/g, (m) => (m === 'هذا' ? 'هاذا' : 'هاذه'))
    .replace(/لكن/g, 'لاكن')
    .replace(/^اله$/g, 'الاه')
    .replace(/يايها/g, 'يا ايها')
    .replace(/\s+/g, ' ')
    .trim();
}

function getExpectedForms(rawWord: string): string[] {
  const daggerClean = stripHarakat(rawWord, true);
  const expanded = expandUthmaniForm(daggerClean);
  const skeletal = stripHarakat(rawWord, false);
  const norm = normalizeArabic(rawWord).replace(/[^\u0621-\u064A\s]/g, '').trim();

  const set = new Set<string>();
  if (expanded) set.add(expanded);
  if (skeletal) set.add(skeletal);
  if (norm) set.add(norm);
  // Also strip leading waw/fa if user breathed between conjunction and word
  if (expanded.length > 3 && (expanded.startsWith('و') || expanded.startsWith('ف'))) {
    set.add(expanded.slice(1));
  }
  if (MUQATTAAT_MAP[skeletal]) {
    for (const alt of MUQATTAAT_MAP[skeletal]) set.add(alt);
  }
  return Array.from(set);
}

function normalizeSpokenToken(s: string): string {
  return expandUthmaniForm(
    stripHarakat(
      normalizeArabic(s).replace(/[\u0610-\u061A\u06D6-\u06ED]/g, ''),
      false
    )
  );
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => i);
  for (let j = 1; j <= n; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= m; i++) {
      const tmp = dp[i];
      dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
      prev = tmp;
    }
  }
  return dp[m];
}

function matchSingleWord(expectedRaw: string, spokenRaw: string, strict: boolean): boolean {
  const spoken = normalizeSpokenToken(spokenRaw);
  if (!spoken) return false;
  const forms = getExpectedForms(expectedRaw);
  const threshold = strict ? 0.76 : 0.62;

  for (const form of forms) {
    if (!form) continue;
    if (form === spoken) return true;
    // Allow close length substring match (e.g. ASR drops a trailing vowel/aleph)
    if (
      form.length >= 3 &&
      Math.abs(form.length - spoken.length) <= 2 &&
      (spoken.includes(form) || form.includes(spoken))
    ) {
      return true;
    }
    const maxLen = Math.max(form.length, spoken.length);
    const dist = levenshtein(form, spoken);
    if (1 - dist / maxLen >= threshold) return true;
  }
  return false;
}

export const VoiceRecitationCorrector: React.FC<VoiceRecitationCorrectorProps> = ({
  open,
  onClose,
  lang,
  surahs,
  ayahs,
  initialAyahNum,
  tajweedTexts,
  riwayahTexts,
  riwayahId,
  onPlayCorrectionAyah,
  onStopCorrectionAudio,
  isAudioPlaying,
}) => {
  const isAr = lang === 'ar';
  const [selectedSurah, setSelectedSurah] = useState<number>(() => ayahs[initialAyahNum - 1]?.s || 1);
  const [currentAyahNum, setCurrentAyahNum] = useState<number>(initialAyahNum || 1);
  const [listening, setListening] = useState(false);
  const [autoCorrectAudio, setAutoCorrectAudio] = useState(true);
  const [hifzHideMode, setHifzHideMode] = useState(false);
  const [strictMode, setStrictMode] = useState(false);
  const [matchedWordCount, setMatchedWordCount] = useState(0);
  const [mistakeWordIdx, setMistakeWordIdx] = useState<number | null>(null);
  const [lastSpoken, setLastSpoken] = useState('');
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [completedAyahsCount, setCompletedAyahsCount] = useState(0);
  const [correctWordsTotal, setCorrectWordsTotal] = useState(0);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [speechActivePulse, setSpeechActivePulse] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);

  const ayahObj = ayahs[currentAyahNum - 1] || ayahs[0];
  const surahObj = surahs[ayahObj.s - 1];
  const activeAyahText = useMemo(() => {
    if (riwayahId !== 'hafs' && riwayahTexts && riwayahTexts[ayahObj.n - 1]) {
      return riwayahTexts[ayahObj.n - 1];
    }
    return ayahObj.x;
  }, [ayahObj.n, ayahObj.x, riwayahId, riwayahTexts]);

  const expectedWords = useMemo(
    () => activeAyahText.trim().split(/\s+/).filter(Boolean),
    [activeAyahText]
  );

  // Live synchronous refs so SpeechRecognition callbacks NEVER use stale closures
  const matchedRef = useRef(0);
  const ayahRef = useRef(ayahObj);
  ayahRef.current = ayahObj;
  const surahRef = useRef(surahObj);
  surahRef.current = surahObj;
  const expectedWordsRef = useRef(expectedWords);
  expectedWordsRef.current = expectedWords;
  const autoCorrectRef = useRef(autoCorrectAudio);
  autoCorrectRef.current = autoCorrectAudio;
  const strictRef = useRef(strictMode);
  strictRef.current = strictMode;

  const recognitionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pausedForCorrectionRef = useRef(false);
  const pauseFallbackTimerRef = useRef<number | null>(null);
  const listeningRef = useRef(false);
  const micConflictDisabledRef = useRef(false);
  const consumedByResultRef = useRef<Record<number, number>>({});
  const advanceTimerRef = useRef<number | null>(null);
  const retryDelayRef = useRef(180);

  const stopMeter = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setVoiceLevel(0);
  }, []);

  const stopAllListening = useCallback(() => {
    listeningRef.current = false;
    pausedForCorrectionRef.current = false;
    if (pauseFallbackTimerRef.current) {
      clearTimeout(pauseFallbackTimerRef.current);
      pauseFallbackTimerRef.current = null;
    }
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setListening(false);
    setSpeechActivePulse(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    stopMeter();
  }, [stopMeter]);

  // Ensure mic & timers clean up on unmount as well
  useEffect(() => {
    return () => {
      stopAllListening();
    };
  }, [stopAllListening]);

  useEffect(() => {
    if (open) {
      const a = ayahs[initialAyahNum - 1] || ayahs[0];
      setSelectedSurah(a.s);
      setCurrentAyahNum(a.n);
      matchedRef.current = 0;
      setMatchedWordCount(0);
      setMistakeWordIdx(null);
      setLastSpoken('');
      setStatusNote('');
      consumedByResultRef.current = {};
    } else {
      stopAllListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialAyahNum]);

  const resetAyahProgress = useCallback((nextNum: number) => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (pauseFallbackTimerRef.current) {
      clearTimeout(pauseFallbackTimerRef.current);
      pauseFallbackTimerRef.current = null;
    }
    pausedForCorrectionRef.current = false;
    matchedRef.current = 0;
    consumedByResultRef.current = {};
    setCurrentAyahNum(nextNum);
    setSelectedSurah(ayahs[nextNum - 1]?.s || 1);
    setMatchedWordCount(0);
    setMistakeWordIdx(null);
  }, [ayahs]);

  const spawnRecognitionRef = useRef<() => void>(() => {});

  const triggerCorrection = useCallback(
    (wordIdx: number, spoken: string) => {
      const words = expectedWordsRef.current;
      const curAy = ayahRef.current;
      const curSu = surahRef.current;
      const targetWord = words[wordIdx] || '';
      const tajweedSpans = analyzeArabicTajweed(targetWord).filter((s) => s.rule);
      const hint = tajweedSpans
        .map((s) => (isAr ? s.rule!.ar : s.rule!.en))
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(' • ');

      setMistakeWordIdx(wordIdx);
      setMistakes((prev) => [
        {
          id: Date.now() + Math.random(),
          ayahNum: curAy.n,
          surahName: shortArabicSurahName(curSu.name),
          ayahInSurah: curAy.a,
          wordIndex: wordIdx,
          expectedWord: targetWord,
          spokenWord: spoken,
          tajweedHint: hint || undefined,
        },
        ...prev.slice(0, 39),
      ]);

      if (autoCorrectRef.current) {
        pausedForCorrectionRef.current = true;
        try {
          recognitionRef.current?.stop();
        } catch {
          // ignore
        }
        setStatusNote(
          isAr
            ? `خطأ في «${targetWord}» — جاري تلاوة الآية للتصحيح...`
            : `Mistake at "${targetWord}" — playing correct ayah...`
        );
        onPlayCorrectionAyah(curAy.n);

        // Safety resume fallback in case offline/audio fails to start playing
        if (pauseFallbackTimerRef.current) clearTimeout(pauseFallbackTimerRef.current);
        pauseFallbackTimerRef.current = window.setTimeout(() => {
          if (pausedForCorrectionRef.current && listeningRef.current) {
            pausedForCorrectionRef.current = false;
            setStatusNote(isAr ? 'أعد قراءة الكلمة الآن...' : 'Recite the word again...');
            spawnRecognitionRef.current();
          }
        }, 5500);
      } else {
        setStatusNote(
          isAr
            ? `خطأ في «${targetWord}» — أعد قراءتها أو اسمع التصحيح`
            : `Error at "${targetWord}" — retry or hear correction`
        );
      }
    },
    [isAr, onPlayCorrectionAyah]
  );

  // Resume listening cleanly when Shaykh correction audio finishes
  const prevAudioPlayingRef = useRef(isAudioPlaying);
  useEffect(() => {
    if (isAudioPlaying && pauseFallbackTimerRef.current) {
      clearTimeout(pauseFallbackTimerRef.current);
      pauseFallbackTimerRef.current = null;
    }
    if (prevAudioPlayingRef.current && !isAudioPlaying && pausedForCorrectionRef.current) {
      pausedForCorrectionRef.current = false;
      if (listeningRef.current) {
        setStatusNote(isAr ? 'أعد قراءة الآية الآن، التطبيق يستمع لك...' : 'Recite again now, listening...');
        setTimeout(() => {
          if (listeningRef.current && !pausedForCorrectionRef.current) {
            spawnRecognitionRef.current();
          }
        }, 250);
      }
    }
    prevAudioPlayingRef.current = isAudioPlaying;
  }, [isAudioPlaying, isAr]);

  const processSpeechTokens = useCallback(
    (tokens: string[], startFromIndex: number, isFinalChunk: boolean, altTokensList: string[][] = []): number => {
      let i = startFromIndex;
      let matched = matchedRef.current;
      const words = expectedWordsRef.current;
      const strict = strictRef.current;

      const matchesWithAlternatives = (expWord: string, tokIdx: number, primaryTok: string): boolean => {
        if (matchSingleWord(expWord, primaryTok, strict)) return true;
        for (const altTokens of altTokensList) {
          const altTok = altTokens[tokIdx];
          if (altTok && matchSingleWord(expWord, altTok, strict)) return true;
        }
        return false;
      };

      while (i < tokens.length && matched < words.length) {
        const spk = tokens[i];
        const isLastInterim = !isFinalChunk && i === tokens.length - 1;
        const exp = words[matched];

        // 0. Ignore optional Isti'adha or opening Basmalah when user is at start of an ayah (not inside Fatiha 1)
        if (matched === 0 && (ayahRef.current.n !== 1)) {
          if (ISTIADHA_WORDS.has(spk) && !matchSingleWord(exp, spk, false)) {
            i++;
            setStatusNote(isAr ? 'تم التعرف على الاستعاذة — واصل تلاوة الآية...' : 'Istiadha detected — continue ayah...');
            continue;
          }
          if (ayahRef.current.a === 1 && ayahRef.current.s !== 1 && ayahRef.current.s !== 9 && BASMALAH_WORDS.has(spk) && !matchSingleWord(exp, spk, false)) {
            i++;
            setStatusNote(isAr ? 'تم التعرف على البسملة — واصل تلاوة الآية...' : 'Basmalah detected — continue ayah...');
            continue;
          }
        }

        // 1. Check multi-word Huruf Muqatta'at (e.g., "الف لام ميم" for "الم")
        const expSkeletal = stripHarakat(exp, false);
        if (MUQATTAAT_MAP[expSkeletal] && i + 1 < tokens.length) {
          let matchedMuq = false;
          for (let span = Math.min(5, tokens.length - i); span >= 2; span--) {
            const phrase = tokens.slice(i, i + span).join(' ');
            if (MUQATTAAT_MAP[expSkeletal].includes(phrase)) {
              matched++;
              i += span;
              setCorrectWordsTotal((c) => c + 1);
              setMistakeWordIdx(null);
              matchedMuq = true;
              break;
            }
          }
          if (matchedMuq) continue;
        }

        // 2. Normal single word match (checking primary + ASR alternatives)
        if (matchesWithAlternatives(exp, i, spk)) {
          matched++;
          i++;
          setCorrectWordsTotal((c) => c + 1);
          setMistakeWordIdx(null);
          setStatusNote(isAr ? 'قراءة صحيحة ✓ واصل التلاوة...' : 'Correct ✓ Keep reciting...');
          continue;
        }

        // 3. Check if 2 consecutive spoken tokens combine to match exp (e.g. ASR split "ب ما" for "بما")
        if (i + 1 < tokens.length && matchSingleWord(exp, tokens[i] + tokens[i + 1], strict)) {
          matched++;
          i += 2;
          setCorrectWordsTotal((c) => c + 1);
          setMistakeWordIdx(null);
          continue;
        }

        // 4. Check if exp + next word combined match single spoken token (e.g. "ياايها" / "مالا")
        if (matched + 1 < words.length && matchesWithAlternatives(exp + words[matched + 1], i, spk)) {
          matched += 2;
          i++;
          setCorrectWordsTotal((c) => c + 2);
          setMistakeWordIdx(null);
          continue;
        }

        // 5. Graceful tolerance if user naturally repeated the immediately preceding word (taking breath / Waqf)
        if (matched > 0 && matchesWithAlternatives(words[matched - 1], i, spk)) {
          i++;
          continue;
        }

        // 6. Wait on trailing interim token while user is mid-pronunciation
        if (isLastInterim) {
          break;
        }

        // 7. Real mistake detected (or skipped word)!
        triggerCorrection(matched, spk);
        return tokens.length;
      }

      matchedRef.current = matched;
      setMatchedWordCount(matched);

      // Completed all words in the ayah!
      if (matched >= words.length && words.length > 0 && !advanceTimerRef.current) {
        const curAy = ayahRef.current;
        setCompletedAyahsCount((c) => c + 1);
        setStatusNote(
          isAr
            ? `ما شاء الله! أتممت الآية ${toAr(curAy.a)} بنجاح ✓`
            : `Excellent! Completed Ayah ${curAy.a} ✓`
        );
        if (curAy.n < 6236) {
          advanceTimerRef.current = window.setTimeout(() => {
            advanceTimerRef.current = null;
            resetAyahProgress(curAy.n + 1);
          }, 700);
        }
      }

      return i;
    },
    [isAr, resetAyahProgress, triggerCorrection]
  );

  const attachAudioMeter = useCallback(async () => {
    if (micConflictDisabledRef.current || streamRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setVoiceLevel(Math.min(100, Math.round((avg / 120) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Non-fatal: SpeechRecognition may still work cleanly on its own
    }
  }, []);

  const spawnRecognition = useCallback(() => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec || !listeningRef.current) return;

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    consumedByResultRef.current = {};
    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onsoundstart = () => {
      retryDelayRef.current = 180;
      setSpeechActivePulse(true);
    };
    rec.onsoundend = () => setSpeechActivePulse(false);

    rec.onresult = (event: any) => {
      if (!listeningRef.current || pausedForCorrectionRef.current) return;
      retryDelayRef.current = 180;
      setSpeechActivePulse(true);

      for (let rIdx = event.resultIndex; rIdx < event.results.length; rIdx++) {
        const res = event.results[rIdx];
        const transcript = (res?.[0]?.transcript || '').trim();
        if (!transcript) continue;

        setLastSpoken(transcript);
        const tokens = normalizeSpokenToken(transcript).split(/\s+/).filter(Boolean);
        if (!tokens.length) continue;

        const altTokensList: string[][] = [];
        for (let a = 1; a < (res?.length || 0); a++) {
          const altT = (res[a]?.transcript || '').trim();
          if (altT) {
            altTokensList.push(normalizeSpokenToken(altT).split(/\s+/).filter(Boolean));
          }
        }

        const alreadyConsumed = Math.min(consumedByResultRef.current[rIdx] || 0, tokens.length);
        const nextConsumed = processSpeechTokens(tokens, alreadyConsumed, !!res.isFinal, altTokensList);
        consumedByResultRef.current[rIdx] = nextConsumed;

        if (pausedForCorrectionRef.current || matchedRef.current >= expectedWordsRef.current.length) {
          break;
        }
      }
    };

    rec.onerror = (ev: any) => {
      const err = ev?.error;
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        stopAllListening();
        setStatusNote(isAr ? 'تم رفض إذن الميكروفون.' : 'Microphone permission denied.');
      } else if (err === 'audio-capture') {
        // Android hardware lock conflict: release Web Audio MediaStream meter and retry SpeechRecognition solo
        micConflictDisabledRef.current = true;
        stopMeter();
      } else if (err === 'network') {
        retryDelayRef.current = Math.min(2500, retryDelayRef.current * 2);
        setStatusNote(isAr ? 'ضعف الاتصال بخدمة الصوت، جاري إعادة المحاولة...' : 'Voice service network hiccup, retrying...');
      }
    };

    rec.onend = () => {
      setSpeechActivePulse(false);
      if (listeningRef.current && !pausedForCorrectionRef.current) {
        const delay = retryDelayRef.current;
        setTimeout(() => {
          if (listeningRef.current && !pausedForCorrectionRef.current) {
            spawnRecognition();
          }
        }, delay);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore immediate restart race
    }
  }, [isAr, processSpeechTokens, stopAllListening, stopMeter]);

  spawnRecognitionRef.current = spawnRecognition;

  const startListening = async () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
    }

    try {
      await attachAudioMeter();
    } catch {
      // ignore
    }

    listeningRef.current = true;
    pausedForCorrectionRef.current = false;
    consumedByResultRef.current = {};
    retryDelayRef.current = 180;
    setListening(true);
    setMistakeWordIdx(null);
    setStatusNote(isAr ? 'المُصحِّح نشط — تفضل بالتلاوة الآن...' : 'Corrector active — recite now...');

    if (SpeechRec) {
      spawnRecognition();
    } else {
      setStatusNote(
        isAr
          ? 'جهازك لا يدعم التعرف التلقائي المدمج — اضغط على أي كلمة أثناء القراءة لاختبار التسميع وسماع التصحيح.'
          : 'Built-in ASR unavailable here — tap words while reciting to test and hear correction.'
      );
    }
  };

  if (!open) return null;

  const currentRiwayah = riwayahOf(riwayahId);
  const currentSurahObj = surahs[selectedSurah - 1];
  const ayahIndexStart = currentSurahObj.start;
  const ayahIndexEnd = currentSurahObj.start + currentSurahObj.count - 1;
  const totalAttempts = correctWordsTotal + mistakes.length;
  const accuracyPct = totalAttempts > 0 ? Math.round((correctWordsTotal / totalAttempts) * 100) : 100;

  return (
    <div className="fixed inset-0 z-[75] bg-[var(--tint)] flex flex-col">
      {/* Header */}
      <header
        className="mint-header px-4 pb-4 shrink-0"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <button
            onClick={() => {
              stopAllListening();
              onStopCorrectionAudio();
              onClose();
            }}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
            aria-label={isAr ? 'رجوع' : 'Back'}
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>

          <div className="text-center">
            <h2 className="text-base font-bold text-[var(--green2)] flex items-center justify-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>{isAr ? 'المُصحِّح الصوتي الذكي المباشر' : 'Smart Live Voice Corrector'}</span>
            </h2>
            <p className="text-[11px] text-[var(--green2)]/80">
              {isAr ? `الرواية: ${currentRiwayah.ar}` : currentRiwayah.en}
            </p>
          </div>

          <button
            onClick={() => {
              resetAyahProgress(ayahObj.n);
              setLastSpoken('');
              setStatusNote('');
            }}
            title={isAr ? 'إعادة الآية' : 'Reset'}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-4 pb-10">
        <div className="max-w-3xl mx-auto space-y-3.5">
          {/* Live Session Stats Bar */}
          <div className="grid grid-cols-3 gap-2">
            <div className="surah-card rounded-2xl px-3 py-2 text-center">
              <div className="text-[10.5px] text-[var(--mute)] flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--green)]" />
                <span>{isAr ? 'الدقة' : 'Accuracy'}</span>
              </div>
              <div className="text-sm font-bold text-[var(--green2)] tabular-nums mt-0.5">
                {isAr ? `${toAr(accuracyPct)}٪` : `${accuracyPct}%`}
              </div>
            </div>
            <div className="surah-card rounded-2xl px-3 py-2 text-center">
              <div className="text-[10.5px] text-[var(--mute)] flex items-center justify-center gap-1">
                <Award className="w-3.5 h-3.5 text-[var(--gold)]" />
                <span>{isAr ? 'الآيات المكتملة' : 'Completed'}</span>
              </div>
              <div className="text-sm font-bold text-[var(--green2)] tabular-nums mt-0.5">
                {isAr ? toAr(completedAyahsCount) : completedAyahsCount}
              </div>
            </div>
            <div className="surah-card rounded-2xl px-3 py-2 text-center">
              <div className="text-[10.5px] text-[var(--mute)] flex items-center justify-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                <span>{isAr ? 'التنبيهات' : 'Mistakes'}</span>
              </div>
              <div className="text-sm font-bold text-[var(--ink)] tabular-nums mt-0.5">
                {isAr ? toAr(mistakes.length) : mistakes.length}
              </div>
            </div>
          </div>

          {/* Surah & Ayah Selector + Hifz & Tolerance Controls */}
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={selectedSurah}
              onChange={(e) => {
                const sn = Number(e.target.value);
                resetAyahProgress(surahs[sn - 1].start);
              }}
              className="min-h-[42px] px-3 rounded-2xl border border-[var(--line)] bg-[var(--card)] text-xs font-bold text-[var(--ink)]"
            >
              {surahs.map((s) => (
                <option key={s.n} value={s.n}>
                  {isAr ? `${toAr(s.n)}. ${s.name}` : `${s.n}. ${s.en}`}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (currentAyahNum > ayahIndexStart) {
                    resetAyahProgress(currentAyahNum - 1);
                  }
                }}
                disabled={currentAyahNum <= ayahIndexStart}
                className="w-10 h-[42px] rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center disabled:opacity-40"
              >
                {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
              <div className="flex-1 min-h-[42px] rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center text-xs font-bold text-[var(--green2)] tabular-nums">
                {isAr ? `آية ${toAr(ayahObj.a)} / ${toAr(currentSurahObj.count)}` : `Ayah ${ayahObj.a}/${currentSurahObj.count}`}
              </div>
              <button
                onClick={() => {
                  if (currentAyahNum < ayahIndexEnd) {
                    resetAyahProgress(currentAyahNum + 1);
                  }
                }}
                disabled={currentAyahNum >= ayahIndexEnd}
                className="w-10 h-[42px] rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center disabled:opacity-40"
              >
                {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mode Pills: Blind Hifz Mode & Strict Matching */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setHifzHideMode((v) => !v)}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                hifzHideMode
                  ? 'bg-[var(--green)] text-[var(--on-green)] border-transparent'
                  : 'bg-[var(--card)] text-[var(--green2)] border-[var(--line)]'
              }`}
            >
              {hifzHideMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isAr ? 'وضع التسميع الغيبي (إخفاء الآية)' : 'Blind Hifz Mode'}</span>
            </button>

            <button
              onClick={() => setStrictMode((v) => !v)}
              className={`min-h-[34px] px-3 rounded-full text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                strictMode
                  ? 'bg-[var(--gold)] text-white border-transparent'
                  : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {strictMode
                  ? isAr
                    ? 'دقة التدقيق: صارم'
                    : 'Mode: Strict'
                  : isAr
                  ? 'دقة التدقيق: متوازن'
                  : 'Mode: Balanced'}
              </span>
            </button>
          </div>

          {/* Interactive Word-by-Word Ayah Tracing Card */}
          <div className="mushaf-page p-5">
            <div className="flex items-center justify-between text-[11px] text-[var(--mute)] mb-2">
              <span>
                {hifzHideMode
                  ? isAr
                    ? 'اقرأ غيباً — ستظهر كل كلمة صحيحة فوراً'
                    : 'Recite from memory — correct words reveal live'
                  : isAr
                  ? 'اقرأ الآية بصوت مسموع — تتبع حي كلمة بكلمة'
                  : 'Recite aloud — live word-by-word tracing'}
              </span>
              <span className="font-bold text-[var(--green)] tabular-nums">
                {isAr ? `${toAr(matchedWordCount)} / ${toAr(expectedWords.length)} كلمة` : `${matchedWordCount}/${expectedWords.length}`}
              </span>
            </div>

            <div className="h-1.5 rounded-full bg-[var(--mint)] overflow-hidden mb-3">
              <div
                className="h-full bg-[var(--green)] transition-all duration-200 rounded-full"
                style={{
                  width: `${expectedWords.length ? Math.min(100, Math.round((matchedWordCount / expectedWords.length) * 100)) : 0}%`,
                }}
              />
            </div>

            <div className="font-quran text-[28px] sm:text-[32px] leading-[2.3] text-center" dir="rtl" lang="ar">
              {expectedWords.map((word, idx) => {
                const isDone = idx < matchedWordCount;
                const isErr = idx === mistakeWordIdx;
                const isNext = idx === matchedWordCount && mistakeWordIdx === null;
                const isBlurred = hifzHideMode && !isDone && !isErr;
                return (
                  <React.Fragment key={idx}>
                    <button
                      type="button"
                      onClick={() => {
                        if (isErr || !speechSupported) {
                          triggerCorrection(idx, isAr ? '(مراجعة كلمة)' : '(Word review)');
                        } else if (isDone) {
                          // Allow rewinding cleanly to retry from this word
                          matchedRef.current = idx;
                          setMatchedWordCount(idx);
                          setMistakeWordIdx(null);
                        } else {
                          matchedRef.current = idx + 1;
                          setMatchedWordCount(idx + 1);
                          setCorrectWordsTotal((c) => c + 1);
                        }
                      }}
                      className={`inline-block px-1.5 py-0.5 rounded-lg transition-all cursor-pointer ${
                        isErr
                          ? 'bg-red-100 text-red-700 ring-2 ring-red-500 font-bold'
                          : isDone
                          ? 'bg-[var(--hl)] text-[var(--green2)]'
                          : isNext
                          ? 'border-b-2 border-[var(--gold)] bg-[var(--mint)]/45'
                          : 'text-[var(--ink)]'
                      } ${isBlurred ? 'blur-[6px] select-none opacity-65' : ''}`}
                    >
                      <TajweedText
                        text={word}
                        enabled
                      />
                    </button>{' '}
                  </React.Fragment>
                );
              })}
              <span className="ayah-end-mark">{toAr(ayahObj.a)}</span>
            </div>

            {/* Full Tajweed Verse Preview */}
            {!hifzHideMode && riwayahId === 'hafs' && tajweedTexts && tajweedTexts[ayahObj.n - 1] && (
              <div className="mt-3 pt-3 border-t border-[var(--paper-line)] text-center">
                <div className="text-[11px] font-semibold text-[var(--mute)] mb-1 flex items-center justify-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--green)]" />
                  <span>{isAr ? 'مصحف التجويد الملون للآية' : 'Tajweed Reference'}</span>
                </div>
                <p className="font-quran text-xl leading-[2]" dir="rtl" lang="ar">
                  <TajweedText text={ayahObj.x} taggedText={tajweedTexts[ayahObj.n - 1]} enabled />
                </p>
              </div>
            )}
          </div>

          {/* Mistake Alert & Auto-Correction Banner */}
          {mistakeWordIdx !== null && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>{isAr ? 'تنبيه خطأ في التلاوة' : 'Recitation Mistake Detected'}</span>
                </div>
                <button
                  onClick={() => onPlayCorrectionAyah(ayahObj.n)}
                  className="px-3.5 py-1.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'اسمع التصحيح' : 'Hear Correction'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white/80 dark:bg-black/25 p-2.5">
                  <span className="text-[var(--mute)] block">{isAr ? 'الصحيح في المصحف:' : 'Correct word:'}</span>
                  <span className="font-quran text-xl text-[var(--green2)] font-bold" dir="rtl">
                    {expectedWords[mistakeWordIdx]}
                  </span>
                </div>
                <div className="rounded-xl bg-white/80 dark:bg-black/25 p-2.5">
                  <span className="text-[var(--mute)] block">{isAr ? 'ما تم سماعه:' : 'Heard:'}</span>
                  <span className="font-quran text-xl text-red-600 dark:text-red-400" dir="rtl">
                    {mistakes[0]?.spokenWord || lastSpoken || '—'}
                  </span>
                </div>
              </div>
              {mistakes[0]?.tajweedHint && (
                <div className="text-xs text-[var(--ink)] font-medium">
                  {isAr ? `تذكير التجويد: ${mistakes[0].tajweedHint}` : `Tajweed cue: ${mistakes[0].tajweedHint}`}
                </div>
              )}
            </div>
          )}

          {/* Mic Control & Live Voice Meter */}
          <div className="surah-card rounded-2xl p-4 flex flex-col items-center gap-3 text-center">
            <div className="relative">
              {listening && (
                <span
                  className="absolute inset-0 rounded-full bg-[var(--green)]/25 transition-transform duration-100 pointer-events-none"
                  style={{
                    transform: `scale(${1 + ((voiceLevel > 0 ? voiceLevel : speechActivePulse ? 65 : 15) / 100) * 0.55})`,
                  }}
                />
              )}
              <button
                onClick={listening ? stopAllListening : startListening}
                className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center shadow-lg transition-all active:scale-95 ${
                  listening
                    ? 'bg-red-600 text-white'
                    : 'bg-[var(--green)] text-[var(--on-green)]'
                }`}
                aria-label={listening ? 'Stop' : 'Start'}
              >
                {listening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
              </button>
            </div>

            <div className="text-sm font-bold text-[var(--ink)]">
              {listening
                ? isAr
                  ? 'الميكروفون نشط — اقرأ الآية الآن'
                  : 'Microphone active — recite now'
                : isAr
                ? 'اضغط على الميكروفون وابدأ القراءة'
                : 'Tap the microphone and start reciting'}
            </div>

            {statusNote && (
              <div className="text-xs font-medium text-[var(--green2)] bg-[var(--mint)] px-3 py-1.5 rounded-full">
                {statusNote}
              </div>
            )}

            {lastSpoken && (
              <div className="text-xs text-[var(--mute)] max-w-md truncate" dir="rtl">
                {isAr ? `آخر ما سُمع: «${lastSpoken}»` : `Heard: "${lastSpoken}"`}
              </div>
            )}

            <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCorrectAudio}
                  onChange={(e) => setAutoCorrectAudio(e.target.checked)}
                  className="accent-[var(--green)] w-4 h-4"
                />
                <span>{isAr ? 'قراءة التصحيح تلقائياً عند الخطأ' : 'Auto-play Shaykh correction on mistake'}</span>
              </label>

              <button
                onClick={() => onPlayCorrectionAyah(ayahObj.n)}
                className="text-xs font-bold text-[var(--green)] flex items-center gap-1 hover:underline"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'استماع للآية بصوت القارئ' : 'Listen to ayah'}</span>
              </button>
            </div>

            {!speechSupported && (
              <p className="text-[11px] text-[var(--mute)]">
                {isAr
                  ? 'ملاحظة: التعرف الصوتي التلقائي يعمل أفضل في متصفح Chrome/Android. يمكنك أيضاً الضغط على أي كلمة للاختبار وسماع تصحيح القارئ.'
                  : 'Live speech recognition works best in Chrome/Android. You can also tap any word to practice and hear correction.'}
              </p>
            )}
          </div>

          {/* Mistake Session Log */}
          <div className="surah-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                {mistakes.length === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--green)]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                )}
                <span>
                  {isAr
                    ? `سجل الأخطاء والتنبيهات (${toAr(mistakes.length)})`
                    : `Mistake & Correction Log (${mistakes.length})`}
                </span>
              </h3>
              {mistakes.length > 0 && (
                <button
                  onClick={() => setMistakes([])}
                  className="text-[11px] text-[var(--mute)] hover:text-[var(--danger)]"
                >
                  {isAr ? 'مسح السجل' : 'Clear'}
                </button>
              )}
            </div>

            {mistakes.length === 0 ? (
              <p className="text-xs text-[var(--mute)]">
                {isAr
                  ? 'لا توجد أخطاء مسجلة في هذه الجلسة بعد. ابدأ التلاوة وسيحفظ التطبيق أي خطأ لتراجعه وتسمع تصحيحه.'
                  : 'No mistakes logged yet in this session.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto clean-scroll">
                {mistakes.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[var(--card2)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      onClick={() => resetAyahProgress(m.ayahNum)}
                      className="min-w-0 text-start flex-1"
                    >
                      <div className="font-bold text-[var(--green2)]">
                        {m.surahName} · {isAr ? `آية ${toAr(m.ayahInSurah)}` : `Ayah ${m.ayahInSurah}`}
                      </div>
                      <div className="text-[var(--ink)] mt-0.5">
                        <span className="text-[var(--green)] font-bold">{m.expectedWord}</span>
                        {' ← '}
                        <span className="text-red-600 line-through">{m.spokenWord}</span>
                      </div>
                    </button>
                    <button
                      onClick={() => onPlayCorrectionAyah(m.ayahNum)}
                      className="w-8 h-8 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center shrink-0"
                      aria-label="Play correction"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
