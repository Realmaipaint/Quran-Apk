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
  riwayahId: RiwayahId;
  onPlayCorrectionAyah: (ayahNum: number) => void;
  onStopCorrectionAudio: () => void;
  isAudioPlaying: boolean;
}

/**
 * Normalizes Uthmani Qur'anic spelling quirks (e.g. dagger alif, waw al-asma) into standard spoken Arabic ASR forms.
 */
function normalizeForSpeechCompare(s: string): string {
  return normalizeArabic(s)
    .replace(/[\u0610-\u061A\u06D6-\u06ED]/g, '')
    .replace(/الرحمٰن|الرحمن/g, 'الرحمن')
    .replace(/صلو[ةه]/g, 'صلاه')
    .replace(/زكو[ةه]/g, 'زكاه')
    .replace(/حيو[ةه]/g, 'حياه')
    .replace(/سمو[ات]/g, 'سماوات')
    .replace(/اولئك|اولـئك/g, 'اولئك')
    .replace(/[^\u0621-\u064A\s]/g, '')
    .trim();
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

function wordsMatch(expectedRaw: string, spokenRaw: string): boolean {
  const e = normalizeForSpeechCompare(expectedRaw);
  const s = normalizeForSpeechCompare(spokenRaw);
  if (!e || !s) return false;
  if (e === s) return true;
  if (e.length >= 3 && (s.includes(e) || e.includes(s))) return true;
  const maxLen = Math.max(e.length, s.length);
  const dist = levenshtein(e, s);
  return 1 - dist / maxLen >= 0.6;
}

export const VoiceRecitationCorrector: React.FC<VoiceRecitationCorrectorProps> = ({
  open,
  onClose,
  lang,
  surahs,
  ayahs,
  initialAyahNum,
  tajweedTexts,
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
  const [matchedWordCount, setMatchedWordCount] = useState(0);
  const [mistakeWordIdx, setMistakeWordIdx] = useState<number | null>(null);
  const [lastSpoken, setLastSpoken] = useState('');
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [statusNote, setStatusNote] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);

  const recognitionRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pausedForCorrectionRef = useRef(false);
  const listeningRef = useRef(false);
  const processedWordIndexRef = useRef(0);

  useEffect(() => {
    if (open) {
      const a = ayahs[initialAyahNum - 1] || ayahs[0];
      setSelectedSurah(a.s);
      setCurrentAyahNum(a.n);
      setMatchedWordCount(0);
      setMistakeWordIdx(null);
      setLastSpoken('');
      setStatusNote('');
    } else {
      stopAllListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialAyahNum]);

  const ayahObj = ayahs[currentAyahNum - 1] || ayahs[0];
  const surahObj = surahs[ayahObj.s - 1];
  const expectedWords = useMemo(() => ayahObj.x.trim().split(/\s+/), [ayahObj]);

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
    setListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    stopMeter();
  }, [stopMeter]);

  // Trigger audio correction and auto-resume after reciter finishes
  const triggerCorrection = useCallback(
    (wordIdx: number, spoken: string) => {
      const targetWord = expectedWords[wordIdx] || '';
      const tajweedSpans = analyzeArabicTajweed(targetWord).filter((s) => s.rule);
      const hint = tajweedSpans.map((s) => s.rule!.ar).filter((v, i, a) => a.indexOf(v) === i).join(' • ');

      setMistakeWordIdx(wordIdx);
      setMistakes((prev) => [
        {
          id: Date.now(),
          ayahNum: ayahObj.n,
          surahName: shortArabicSurahName(surahObj.name),
          ayahInSurah: ayahObj.a,
          expectedWord: targetWord,
          spokenWord: spoken,
          tajweedHint: hint || undefined,
        },
        ...prev.slice(0, 24),
      ]);

      if (autoCorrectAudio) {
        pausedForCorrectionRef.current = true;
        try {
          recognitionRef.current?.stop();
        } catch {
          // ignore
        }
        setStatusNote(
          isAr
            ? 'تم اكتشاف خطأ! جاري تلاوة الآية الصحيحة للاستماع والتصحيح...'
            : 'Mistake detected! Playing correct recitation...'
        );
        onPlayCorrectionAyah(ayahObj.n);
      } else {
        setStatusNote(
          isAr
            ? `خطأ في الكلمة «${targetWord}» — اضغط على "استماع للتصحيح" لسماع النطق الصحيح.`
            : `Error at "${targetWord}" — tap Hear Correction.`
        );
      }
    },
    [autoCorrectAudio, ayahObj.a, ayahObj.n, expectedWords, isAr, onPlayCorrectionAyah, surahObj.name]
  );

  // When correction audio ends, resume mic if user had mic active
  const prevAudioPlayingRef = useRef(isAudioPlaying);
  useEffect(() => {
    if (prevAudioPlayingRef.current && !isAudioPlaying && pausedForCorrectionRef.current) {
      pausedForCorrectionRef.current = false;
      if (listeningRef.current && recognitionRef.current) {
        setStatusNote(isAr ? 'أعد القراءة الآن، التطبيق يستمع لك...' : 'Recite again now, listening...');
        try {
          recognitionRef.current.start();
        } catch {
          // ignore
        }
      }
    }
    prevAudioPlayingRef.current = isAudioPlaying;
  }, [isAudioPlaying, isAr]);

  const evaluateTranscript = useCallback(
    (fullTranscript: string) => {
      const spokenTokens = normalizeForSpeechCompare(fullTranscript).split(/\s+/).filter(Boolean);
      if (!spokenTokens.length) return;
      setLastSpoken(fullTranscript.trim());

      let matched = matchedWordCount;
      let i = processedWordIndexRef.current;

      while (i < spokenTokens.length && matched < expectedWords.length) {
        const spk = spokenTokens[i];
        const exp = expectedWords[matched];

        if (wordsMatch(exp, spk)) {
          matched++;
          i++;
          setMistakeWordIdx(null);
          setStatusNote(isAr ? 'قراءة ممتازة! واصل التلاوة...' : 'Great recitation! Keep going...');
        } else {
          // Look ahead 1 word in case ASR dropped a particle or user skipped a word
          if (matched + 1 < expectedWords.length && wordsMatch(expectedWords[matched + 1], spk)) {
            triggerCorrection(matched, spk);
            processedWordIndexRef.current = spokenTokens.length;
            setMatchedWordCount(matched);
            return;
          }
          // Wait until we have at least a complete word (or next token) before flagging wrong word
          if (i < spokenTokens.length - 1 || spk.length >= 2) {
            triggerCorrection(matched, spk);
            processedWordIndexRef.current = spokenTokens.length;
            setMatchedWordCount(matched);
            return;
          }
          i++;
        }
      }

      processedWordIndexRef.current = spokenTokens.length;
      setMatchedWordCount(matched);

      // Completed the whole ayah cleanly! Advance to next ayah
      if (matched >= expectedWords.length) {
        setStatusNote(
          isAr
            ? `أحسنت! أتممت الآية ${toAr(ayahObj.a)} بنجاح ✓ الانتقال للآية التالية...`
            : `Excellent! Completed Ayah ${ayahObj.a} ✓`
        );
        if (ayahObj.n < 6236) {
          setTimeout(() => {
            setCurrentAyahNum(ayahObj.n + 1);
            setSelectedSurah(ayahs[ayahObj.n]?.s || ayahObj.s);
            setMatchedWordCount(0);
            setMistakeWordIdx(null);
            processedWordIndexRef.current = 0;
          }, 900);
        }
      }
    },
    [ayahObj.a, ayahObj.n, ayahObj.s, ayahs, expectedWords, isAr, matchedWordCount, triggerCorrection]
  );

  const startListening = async () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechSupported(false);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
        setVoiceLevel(Math.min(100, Math.round((avg / 140) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setStatusNote(
        isAr
          ? 'يرجى السماح بالوصول إلى الميكروفون للاستماع لتلاوتك.'
          : 'Please allow microphone permission to listen to your recitation.'
      );
      return;
    }

    listeningRef.current = true;
    setListening(true);
    processedWordIndexRef.current = 0;
    setMistakeWordIdx(null);
    setStatusNote(isAr ? 'جاري الاستماع لقراءتك الآن...' : 'Listening to your recitation...');

    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event: any) => {
      let combined = '';
      for (let idx = event.resultIndex; idx < event.results.length; idx++) {
        combined += ' ' + event.results[idx][0].transcript;
      }
      if (combined.trim()) {
        evaluateTranscript(combined);
      }
    };

    rec.onerror = (ev: any) => {
      if (ev?.error === 'not-allowed') {
        stopAllListening();
        setStatusNote(isAr ? 'تم رفض إذن الميكروفون.' : 'Microphone permission denied.');
      }
    };

    rec.onend = () => {
      if (listeningRef.current && !pausedForCorrectionRef.current) {
        processedWordIndexRef.current = 0;
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore
    }
  };

  if (!open) return null;

  const currentRiwayah = riwayahOf(riwayahId);
  const currentSurahObj = surahs[selectedSurah - 1];
  const ayahIndexStart = currentSurahObj.start;
  const ayahIndexEnd = currentSurahObj.start + currentSurahObj.count - 1;

  return (
    <div className="fixed inset-0 z-[75] bg-[var(--tint)] flex flex-col">
      {/* Header */}
      <header
        className="mint-header px-4 pb-4"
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
              <span>{isAr ? 'المُصحِّح الصوتي المباشر' : 'Live Voice Corrector'}</span>
            </h2>
            <p className="text-[11px] text-[var(--green2)]/80">
              {isAr ? `الرواية: ${currentRiwayah.ar}` : currentRiwayah.en}
            </p>
          </div>

          <button
            onClick={() => {
              setMatchedWordCount(0);
              setMistakeWordIdx(null);
              setLastSpoken('');
              processedWordIndexRef.current = 0;
              setStatusNote('');
            }}
            title={isAr ? 'إعادة البدء' : 'Reset'}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-4 pb-10">
        <div className="max-w-3xl mx-auto space-y-4">
          {/* Surah & Ayah Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={selectedSurah}
              onChange={(e) => {
                const sn = Number(e.target.value);
                setSelectedSurah(sn);
                setCurrentAyahNum(surahs[sn - 1].start);
                setMatchedWordCount(0);
                setMistakeWordIdx(null);
                processedWordIndexRef.current = 0;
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
                    setCurrentAyahNum(currentAyahNum - 1);
                    setMatchedWordCount(0);
                    setMistakeWordIdx(null);
                    processedWordIndexRef.current = 0;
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
                    setCurrentAyahNum(currentAyahNum + 1);
                    setMatchedWordCount(0);
                    setMistakeWordIdx(null);
                    processedWordIndexRef.current = 0;
                  }
                }}
                disabled={currentAyahNum >= ayahIndexEnd}
                className="w-10 h-[42px] rounded-xl border border-[var(--line)] bg-[var(--card)] flex items-center justify-center disabled:opacity-40"
              >
                {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Interactive Word-by-Word Ayah Tracing Card */}
          <div className="mushaf-page p-5">
            <div className="flex items-center justify-between text-[11px] text-[var(--mute)] mb-3">
              <span>{isAr ? 'اقرأ الآية بصوت مسموع — يتم تتبع الكلمات تلقائياً' : 'Recite aloud — words trace live'}</span>
              <span className="font-bold text-[var(--green)]">
                {isAr ? `${toAr(matchedWordCount)} / ${toAr(expectedWords.length)} كلمة` : `${matchedWordCount}/${expectedWords.length}`}
              </span>
            </div>

            <div className="font-quran text-[28px] sm:text-[32px] leading-[2.3] text-center" dir="rtl" lang="ar">
              {expectedWords.map((word, idx) => {
                const isDone = idx < matchedWordCount;
                const isErr = idx === mistakeWordIdx;
                const isNext = idx === matchedWordCount && mistakeWordIdx === null;
                return (
                  <React.Fragment key={idx}>
                    <button
                      type="button"
                      onClick={() => {
                        // Tapping any word lets user verify or hear correction right at that word
                        if (isErr || !speechSupported) {
                          triggerCorrection(idx, isAr ? '(اختبار كلمة)' : '(Word test)');
                        } else {
                          setMatchedWordCount(idx + 1);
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
                      }`}
                    >
                      <TajweedText text={word} enabled />
                    </button>{' '}
                  </React.Fragment>
                );
              })}
              <span className="ayah-end-mark">{toAr(ayahObj.a)}</span>
            </div>

            {/* Full Tajweed Verse Preview (if scholarly tagged text available) */}
            {tajweedTexts && tajweedTexts[ayahObj.n - 1] && (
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
                  style={{ transform: `scale(${1 + (voiceLevel / 100) * 0.55})` }}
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
                  ? 'ملاحظة: التعرف الصوتي التلقائي يعمل أفضل في متصفح Chrome. يمكنك أيضاً الضغط على أي كلمة للاختبار وسماع تصحيح القارئ.'
                  : 'Live speech recognition works best in Chrome/Edge. You can also tap any word to practice and hear correction.'}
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
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--green2)]">
                        {m.surahName} · {isAr ? `آية ${toAr(m.ayahInSurah)}` : `Ayah ${m.ayahInSurah}`}
                      </div>
                      <div className="text-[var(--ink)] mt-0.5">
                        <span className="text-[var(--green)] font-bold">{m.expectedWord}</span>
                        {' ← '}
                        <span className="text-red-600 line-through">{m.spokenWord}</span>
                      </div>
                    </div>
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
