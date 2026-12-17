import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { Lang } from '../lib/types';
import { DB, LS } from '../lib/db';
import { toAr } from '../lib/quranLib';
import {
  SHATIBIYYAH_DEFAULT_RECITER_ID,
  SHATIBIYYAH_FALLBACK,
  SHATIBIYYAH_RECITERS,
  fetchAndCacheShatibiyyah,
  matchAudioTrackForChapter,
  matchChapterForTrack,
  shatibiyyahAudioUrl,
  shatibiyyahReciterOf,
  shatibiyyahTrackTitle,
  type ShatibiyyahFullData,
  type ShatibiyyahVerse,
} from '../lib/shatibiyyahData';

interface ShatibiyyahViewProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onToast: (msg: string) => void;
  onStopMainAudio: () => void;
}

const audioKeyFor = (recId: string, idx: number) => `shatib:${recId}:ch:${idx}`;

function stripTashkeel(str: string): string {
  return str.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
}

function buildBaytWeights(verses: ShatibiyyahVerse[]) {
  let total = 0;
  const ranges = verses.map((v) => {
    const sadrLen = Math.max(8, stripTashkeel(v.s).length);
    const ajuzLen = Math.max(8, stripTashkeel(v.a).length);
    const weight = sadrLen + ajuzLen;
    const start = total;
    total += weight;
    return { v, start, end: total, sadrFrac: sadrLen / weight };
  });
  return { total: Math.max(1, total), ranges };
}

export const ShatibiyyahView: React.FC<ShatibiyyahViewProps> = ({
  open,
  onClose,
  lang,
  onToast,
  onStopMainAudio,
}) => {
  const isAr = lang === 'ar';
  const [data, setData] = useState<ShatibiyyahFullData>(SHATIBIYYAH_FALLBACK);
  const [loadingText, setLoadingText] = useState(true);
  const [chapterId, setChapterId] = useState(1);
  const [query, setQuery] = useState('');
  const [selectedCid, setSelectedCid] = useState<string | null>(null);
  const [showRefs, setShowRefs] = useState(false);
  const [showRecitersList, setShowRecitersList] = useState(true);

  // Reciter #6 (Sheikh Hashim Abu Noor) is the default Shatibiyyah reciter
  const [reciterId, setReciterId] = useState<string>(() =>
    LS.get('nq.shatib.rec.v2', SHATIBIYYAH_DEFAULT_RECITER_ID)
  );
  const [recSavedCounts, setRecSavedCounts] = useState<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objUrlRef = useRef<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const playTokenRef = useRef(0);
  const pendingSeekBaytRef = useRef<number | null>(null);

  const [trackIdx, setTrackIdx] = useState<number>(() =>
    matchAudioTrackForChapter(1, LS.get('nq.shatib.rec.v2', SHATIBIYYAH_DEFAULT_RECITER_ID))
  );
  const [playing, setPlaying] = useState(false);
  const [tracingBayt, setTracingBayt] = useState<number | null>(null);
  const [tracingHalf, setTracingHalf] = useState<'sadr' | 'ajuz' | null>(null);
  const [progressSec, setProgressSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [rate, setRate] = useState(1);
  const [savedTracks, setSavedTracks] = useState<Set<number>>(new Set());
  const [dlAllBusy, setDlAllBusy] = useState(false);
  const [dlAllCount, setDlAllCount] = useState(0);
  const cancelDlRef = useRef(false);

  const reciterIdRef = useRef(reciterId);
  reciterIdRef.current = reciterId;
  const trackIdxRef = useRef(trackIdx);
  trackIdxRef.current = trackIdx;
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const isArRef = useRef(isAr);
  isArRef.current = isAr;
  const dataRef = useRef(data);
  dataRef.current = data;
  const openRef = useRef(open);
  openRef.current = open;
  const queryRef = useRef(query);
  queryRef.current = query;

  const activeReciter = shatibiyyahReciterOf(reciterId);

  const loadAllReciterSavedState = useCallback(async (activeId: string) => {
    const counts: Record<string, number> = {};
    let activeSet = new Set<number>();

    const allKeys = await DB.keys('audio', IDBKeyRange.bound('shatib:', 'shatib:\uffff'));
    const perRec = new Map<string, Set<number>>();
    for (const r of SHATIBIYYAH_RECITERS) perRec.set(r.id, new Set());

    for (const rawKey of allKeys) {
      const k = String(rawKey);
      if (k.startsWith('shatib:ch:')) {
        const idx = Number(k.slice('shatib:ch:'.length));
        if (Number.isFinite(idx)) perRec.get('munshid')?.add(idx);
      } else {
        const m = /^shatib:([^:]+):ch:(\d+)$/.exec(k);
        if (m) {
          const rid = m[1];
          const idx = Number(m[2]);
          if (perRec.has(rid) && Number.isFinite(idx)) perRec.get(rid)!.add(idx);
        }
      }
    }

    for (const r of SHATIBIYYAH_RECITERS) {
      const s = perRec.get(r.id) || new Set();
      counts[r.id] = s.size;
      if (r.id === activeId) activeSet = s;
    }

    setRecSavedCounts(counts);
    setSavedTracks(activeSet);
    return perRec;
  }, []);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoadingText(true);
    fetchAndCacheShatibiyyah().then((d) => {
      if (!alive) return;
      setData(d);
      setLoadingText(false);
    });
    loadAllReciterSavedState(reciterId);
    return () => {
      alive = false;
    };
  }, [open, reciterId, loadAllReciterSavedState]);

  const computeTracingForTime = useCallback((curSec: number, durSec: number, tIdx: number, recId: string) => {
    if (recId === 'abunoor' && tIdx === 0) {
      return { bayt: null, half: null };
    }
    const chId = matchChapterForTrack(tIdx, recId);
    const chVerses = dataRef.current.verses.filter((v) => v.ch === chId);
    if (!chVerses.length || !Number.isFinite(durSec) || durSec <= 0) {
      return { bayt: chVerses[0]?.n ?? null, half: 'sadr' as const };
    }
    const leadIn = Math.min(2.2, durSec * 0.05);
    const tailOut = Math.min(0.8, durSec * 0.02);
    const activeSpan = Math.max(0.5, durSec - leadIn - tailOut);
    const frac = Math.min(0.9999, Math.max(0, (curSec - leadIn) / activeSpan));

    const { total, ranges } = buildBaytWeights(chVerses);
    const targetWeight = frac * total;
    for (const item of ranges) {
      if (targetWeight <= item.end || item === ranges[ranges.length - 1]) {
        const localFrac = (targetWeight - item.start) / Math.max(1, item.end - item.start);
        return {
          bayt: item.v.n,
          half: localFrac < item.sadrFrac ? ('sadr' as const) : ('ajuz' as const),
        };
      }
    }
    return { bayt: chVerses[0].n, half: 'sadr' as const };
  }, []);

  const syncBaytTracing = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    setProgressSec(a.currentTime || 0);
    const dur = Number.isFinite(a.duration) ? a.duration : 0;
    setDurationSec(dur);
    if (a.paused || a.ended) return;

    const { bayt, half } = computeTracingForTime(
      a.currentTime || 0,
      dur,
      trackIdxRef.current,
      reciterIdRef.current
    );
    setTracingBayt((prev) => (prev === bayt ? prev : bayt));
    setTracingHalf((prev) => (prev === half ? prev : half));
  }, [computeTracingForTime]);

  const applyPendingBaytSeek = useCallback((a: HTMLAudioElement) => {
    const targetBayt = pendingSeekBaytRef.current;
    if (targetBayt === null) return;
    const dur = Number.isFinite(a.duration) ? a.duration : 0;
    if (dur <= 0) return;

    const chId = matchChapterForTrack(trackIdxRef.current, reciterIdRef.current);
    const chVerses = dataRef.current.verses.filter((v) => v.ch === chId);
    const { total, ranges } = buildBaytWeights(chVerses);
    const found = ranges.find((r) => r.v.n === targetBayt);
    pendingSeekBaytRef.current = null;
    if (found) {
      const leadIn = Math.min(2.2, dur * 0.05);
      const tailOut = Math.min(0.8, dur * 0.02);
      const activeSpan = Math.max(0.5, dur - leadIn - tailOut);
      const seekSec = leadIn + (found.start / total) * activeSpan;
      a.currentTime = Math.max(0, Math.min(dur - 0.3, seekSec));
      setProgressSec(a.currentTime);
      setTracingBayt(targetBayt);
      setTracingHalf('sadr');
    }
  }, []);

  const playTrack = useCallback(
    async (idx: number, overrideRecId?: string, seekBayt?: number) => {
      const a = audioRef.current;
      if (!a) return;
      const targetRecId = overrideRecId || reciterIdRef.current;
      const rec = shatibiyyahReciterOf(targetRecId);
      const clampedIdx = Math.min(Math.max(0, idx), rec.trackCount - 1);
      const tok = ++playTokenRef.current;

      onStopMainAudio();
      pendingSeekBaytRef.current = seekBayt ?? null;
      setTrackIdx(clampedIdx);
      trackIdxRef.current = clampedIdx;
      setProgressSec(0);
      setDurationSec(0);

      // Sync visible chapter to track automatically unless user is filtering via search
      const mappedCh = matchChapterForTrack(clampedIdx, rec.id);
      if (!queryRef.current.trim()) {
        setChapterId(mappedCh);
      }
      const chVerses = dataRef.current.verses.filter((v) => v.ch === mappedCh);
      setTracingBayt(seekBayt ?? chVerses[0]?.n ?? null);
      setTracingHalf('sadr');

      let blob: Blob | undefined;
      try {
        blob = await DB.get<Blob>('audio', audioKeyFor(rec.id, clampedIdx));
        if (!blob && rec.id === 'munshid') {
          blob = await DB.get<Blob>('audio', `shatib:ch:${clampedIdx}`);
        }
      } catch {
        blob = undefined;
      }
      if (tok !== playTokenRef.current) return;

      let url = '';
      if (blob) {
        if (objUrlRef.current) URL.revokeObjectURL(objUrlRef.current);
        url = URL.createObjectURL(blob);
        objUrlRef.current = url;
      } else {
        if (!navigator.onLine) {
          onToast(isArRef.current ? 'لا يوجد إنترنت وهذا الباب غير محمل' : 'Offline: download track first');
          return;
        }
        url = shatibiyyahAudioUrl(clampedIdx, rec.id);
      }

      a.src = url;
      a.defaultPlaybackRate = rateRef.current;
      a.playbackRate = rateRef.current;
      a.play().catch(() => {
        if (tok === playTokenRef.current) {
          onToast(isArRef.current ? 'تعذّر تشغيل صوت الشاطبية' : 'Audio playback error');
        }
      });
    },
    [onStopMainAudio, onToast]
  );

  const playBayt = useCallback(
    (v: ShatibiyyahVerse) => {
      const targetTrack = matchAudioTrackForChapter(v.ch, reciterIdRef.current);
      const a = audioRef.current;
      if (
        a &&
        a.getAttribute('src') &&
        trackIdxRef.current === targetTrack &&
        Number.isFinite(a.duration) &&
        a.duration > 0
      ) {
        pendingSeekBaytRef.current = v.n;
        applyPendingBaytSeek(a);
        if (a.paused) {
          onStopMainAudio();
          a.playbackRate = rateRef.current;
          a.play().catch(() => {});
        }
        return;
      }
      playTrack(targetTrack, reciterIdRef.current, v.n);
    },
    [applyPendingBaytSeek, onStopMainAudio, playTrack]
  );

  useEffect(() => {
    const a = new Audio();
    a.preload = 'auto';
    audioRef.current = a;

    const onPlay = () => setPlaying(true);
    const onPause = () => {
      if (!a.ended) setPlaying(false);
    };
    const onLoadedMeta = () => {
      if (Number.isFinite(a.duration)) setDurationSec(a.duration);
      applyPendingBaytSeek(a);
      syncBaytTracing();
    };
    const onEnded = () => {
      const rec = shatibiyyahReciterOf(reciterIdRef.current);
      const next = trackIdxRef.current + 1;
      if (next < rec.trackCount) {
        playTrack(next, rec.id);
      } else {
        setPlaying(false);
        setTracingBayt(null);
        setTracingHalf(null);
      }
    };

    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('loadedmetadata', onLoadedMeta);
    a.addEventListener('canplay', onLoadedMeta);
    a.addEventListener('timeupdate', syncBaytTracing);
    a.addEventListener('seeked', syncBaytTracing);
    a.addEventListener('ended', onEnded);

    const ticker = window.setInterval(() => {
      if (openRef.current && !a.paused) syncBaytTracing();
    }, 120);

    return () => {
      window.clearInterval(ticker);
      a.pause();
      a.removeAttribute('src');
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('loadedmetadata', onLoadedMeta);
      a.removeEventListener('canplay', onLoadedMeta);
      a.removeEventListener('timeupdate', syncBaytTracing);
      a.removeEventListener('seeked', syncBaytTracing);
      a.removeEventListener('ended', onEnded);
      if (objUrlRef.current) URL.revokeObjectURL(objUrlRef.current);
    };
  }, [applyPendingBaytSeek, playTrack, syncBaytTracing]);

  // Auto-scroll smoothly to active traced Bayt during playback
  useEffect(() => {
    if (!open || !playing || !tracingBayt) return;
    const el = listContainerRef.current?.querySelector(`[data-bayt="${tracingBayt}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [open, playing, tracingBayt, chapterId]);

  useEffect(() => {
    if (!open) {
      cancelDlRef.current = true;
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    }
  }, [open]);

  const handleSelectReciter = (nextRecId: string, autoPlayNow = false) => {
    const wasPlaying = playing || (!!audioRef.current && !audioRef.current.paused);
    const shouldPlay = autoPlayNow || wasPlaying;
    const nextIdx = matchAudioTrackForChapter(chapterId, nextRecId);

    if (nextRecId === reciterId) {
      if (autoPlayNow) playTrack(nextIdx, nextRecId);
      return;
    }
    cancelDlRef.current = true;
    setDlAllBusy(false);
    playTokenRef.current++;

    const nextRec = shatibiyyahReciterOf(nextRecId);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    setPlaying(false);
    setProgressSec(0);
    setDurationSec(0);
    setTracingBayt(null);
    setTracingHalf(null);
    setTrackIdx(nextIdx);
    trackIdxRef.current = nextIdx;
    setReciterId(nextRecId);
    reciterIdRef.current = nextRecId;
    LS.set('nq.shatib.rec.v2', nextRecId);
    loadAllReciterSavedState(nextRecId);

    onToast(isAr ? `تم اختيار المقرئ: ${nextRec.ar}` : `Selected reciter: ${nextRec.en}`);

    if (shouldPlay) {
      playTrack(nextIdx, nextRecId);
    }
  };

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (!a.getAttribute('src')) {
      playTrack(matchAudioTrackForChapter(chapterId, reciterId));
      return;
    }
    if (a.paused) {
      onStopMainAudio();
      a.playbackRate = rate;
      a.play().catch(() => {});
    } else {
      a.pause();
    }
  };

  const downloadTrack = async (idx: number) => {
    if (!navigator.onLine) {
      onToast(isAr ? 'يلزم الاتصال بالإنترنت للتحميل' : 'Internet required');
      return;
    }
    const rec = activeReciter;
    try {
      let blob: Blob | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fetch(shatibiyyahAudioUrl(idx, rec.id));
          if (!r.ok) {
            lastErr = new Error(`HTTP ${r.status}`);
            await new Promise((res) => setTimeout(res, 450 * (attempt + 1)));
            continue;
          }
          blob = await r.blob();
          break;
        } catch (err) {
          lastErr = err;
          await new Promise((res) => setTimeout(res, 450 * (attempt + 1)));
        }
      }
      if (!blob) throw lastErr || new Error('Download failed');
      await DB.set('audio', audioKeyFor(rec.id, idx), blob);
      await loadAllReciterSavedState(rec.id);
      onToast(isAr ? 'تم حفظ الباب للاستماع بدون نت' : 'Chapter audio saved offline');
    } catch (e: any) {
      const quota = e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '');
      onToast(
        quota
          ? isAr
            ? 'مساحة التخزين ممتلئة'
            : 'Storage quota full'
          : isAr
          ? 'تعذّر تحميل الملف الصوتي'
          : 'Failed to download audio'
      );
    }
  };

  // Concurrent Archive.org downloader with backoff retry
  const downloadAllForReciter = async (targetRecId = activeReciter.id) => {
    if (!navigator.onLine) {
      onToast(isAr ? 'يلزم الاتصال بالإنترنت' : 'Internet required');
      return;
    }
    if (targetRecId !== reciterId) {
      setReciterId(targetRecId);
      reciterIdRef.current = targetRecId;
      LS.set('nq.shatib.rec.v2', targetRecId);
    }

    const rec = shatibiyyahReciterOf(targetRecId);
    const perRec = await loadAllReciterSavedState(rec.id);
    const have = new Set(perRec.get(rec.id) || []);
    const todo: number[] = [];
    for (let i = 0; i < rec.trackCount; i++) {
      if (!have.has(i)) todo.push(i);
    }
    if (!todo.length) {
      onToast(isAr ? 'هذا المقرئ محمل بالكامل بالفعل ✓' : 'Already saved offline ✓');
      return;
    }

    cancelDlRef.current = false;
    setDlAllBusy(true);
    let done = have.size;
    setDlAllCount(done);
    let quotaHit = false;
    let failedCount = 0;
    let cursor = 0;

    const worker = async () => {
      while (!cancelDlRef.current && reciterIdRef.current === rec.id) {
        const i = todo[cursor++];
        if (i === undefined) break;
        let ok = false;
        for (let attempt = 0; attempt < 3 && !cancelDlRef.current; attempt++) {
          try {
            const r = await fetch(shatibiyyahAudioUrl(i, rec.id));
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const blob = await r.blob();
            await DB.set('audio', audioKeyFor(rec.id, i), blob);
            have.add(i);
            done = have.size;
            setDlAllCount(done);
            if (done % 2 === 0 || done === rec.trackCount) {
              setSavedTracks(new Set(have));
              setRecSavedCounts((prev) => ({ ...prev, [rec.id]: done }));
            }
            ok = true;
            break;
          } catch (e: any) {
            if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
              quotaHit = true;
              cancelDlRef.current = true;
              break;
            }
            await new Promise((res) => setTimeout(res, 450 * (attempt + 1)));
          }
        }
        if (!ok && !cancelDlRef.current) failedCount++;
      }
    };

    await Promise.all(Array.from({ length: 4 }, () => worker()));

    setDlAllBusy(false);
    await loadAllReciterSavedState(rec.id);
    if (quotaHit) {
      onToast(isAr ? 'مساحة التخزين ممتلئة' : 'Storage quota full');
    } else if (cancelDlRef.current) {
      onToast(isAr ? 'تم إيقاف التحميل' : 'Download stopped');
    } else if (failedCount > 0) {
      onToast(
        isAr
          ? `تم حفظ ${toAr(have.size)} من ${toAr(rec.trackCount)} باباً — أعد المحاولة لإكمال الباقي`
          : `Saved ${have.size}/${rec.trackCount} tracks — tap Resume for remaining`
      );
    } else {
      onToast(
        isAr
          ? `تم تحميل متن الشاطبية (${rec.ar}) بدون إنترنت ✓`
          : `Saved ${rec.en} offline ✓`
      );
    }
  };

  const deleteReciterOffline = async () => {
    const rec = activeReciter;
    const prefix = `shatib:${rec.id}:ch:`;
    await DB.del('audio', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
    if (rec.id === 'munshid') {
      await DB.del('audio', IDBKeyRange.bound('shatib:ch:', 'shatib:ch:\uffff'));
    }
    await loadAllReciterSavedState(rec.id);
    onToast(isAr ? `تم حذف تسجيلات ${rec.ar}` : `Cleared offline audio for ${rec.en}`);
  };

  const filteredVerses = useMemo(() => {
    const q = query.trim();
    if (q) {
      const asciiQ = q.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      return data.verses
        .filter((v) => v.s.includes(q) || v.a.includes(q) || String(v.n) === asciiQ)
        .slice(0, 120);
    }
    return data.verses.filter((v) => v.ch === chapterId);
  }, [chapterId, data.verses, query]);

  if (!open) return null;

  const activeChapter = data.chapters.find((c) => c.id === chapterId) || data.chapters[0];
  const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const trackTotal = activeReciter.trackCount;
  const savedCount = savedTracks.size;
  const currentTrackTitle = shatibiyyahTrackTitle(trackIdx, activeReciter.id);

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
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors active:scale-95"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>
          <div className="text-center">
            <h2 className="text-base font-bold text-[var(--green2)]">
              {isAr ? 'متن الشاطبية كاملاً بالصوت' : 'Complete Matn Ash-Shatibiyyah'}
            </h2>
            <p className="text-[11px] text-[var(--green2)]/80">
              {playing && tracingBayt
                ? isAr
                  ? `تتبع مباشر الآن · البيت ${toAr(tracingBayt)} من ١١٧٣`
                  : `Live Tracing · Bayt ${tracingBayt} of 1,173`
                : isAr
                ? `حرز الأماني ووجه التهاني · ١١٧٣ بيتاً + ${toAr(SHATIBIYYAH_RECITERS.length)} قرّاء`
                : `1,173 Verses · 78 Chapters · ${SHATIBIYYAH_RECITERS.length} Reciters`}
            </p>
          </div>
          <button
            onClick={() => setShowRefs((v) => !v)}
            className="px-2.5 py-1.5 rounded-full bg-white/50 text-[11px] font-bold text-[var(--green2)]"
          >
            {isAr ? 'الرموز' : 'Codes'}
          </button>
        </div>
      </header>

      <div
        ref={listContainerRef}
        className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-4 pb-28"
      >
        <div className="max-w-4xl mx-auto space-y-3.5">
          {/* Active Shatibiyyah Audio Player Card + Live Bayt Tracing Pill */}
          <div className="surah-card rounded-2xl p-3.5 bg-[var(--mint)]/45 border-[var(--green)]/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[var(--green)] flex items-center gap-1.5 truncate">
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{isAr ? activeReciter.ar : activeReciter.en}</span>
                  {playing && tracingBayt && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[10px] font-bold shrink-0 tabular-nums">
                      {isAr ? `تتبع: بيت ${toAr(tracingBayt)}` : `Tracing #${tracingBayt}`}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-[var(--green2)] truncate mt-0.5">
                  {currentTrackTitle}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    const next = rate === 1 ? 1.25 : rate === 1.25 ? 0.85 : 1;
                    setRate(next);
                    if (audioRef.current) {
                      audioRef.current.defaultPlaybackRate = next;
                      audioRef.current.playbackRate = next;
                    }
                  }}
                  className="px-2.5 py-1 rounded-full bg-[var(--card)] border border-[var(--line)] text-[11px] font-bold text-[var(--green2)] tabular-nums"
                >
                  {rate}×
                </button>
                {savedCount > 0 && !dlAllBusy && (
                  <button
                    onClick={deleteReciterOffline}
                    aria-label={isAr ? 'حذف التسجيلات المحفوظة' : 'Clear saved tracks'}
                    className="w-7 h-7 rounded-full bg-[var(--card)] border border-[var(--line)] flex items-center justify-center text-[var(--danger)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                {dlAllBusy ? (
                  <button
                    onClick={() => {
                      cancelDlRef.current = true;
                    }}
                    className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold tabular-nums"
                  >
                    {isAr
                      ? `إيقاف (${toAr(dlAllCount)}/${toAr(trackTotal)})`
                      : `Stop (${dlAllCount}/${trackTotal})`}
                  </button>
                ) : (
                  <button
                    onClick={() => downloadAllForReciter(activeReciter.id)}
                    disabled={savedCount >= trackTotal}
                    className="px-3 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    {savedCount >= trackTotal ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    <span>
                      {savedCount >= trackTotal
                        ? isAr
                          ? 'مكتمل'
                          : 'Offline Ready'
                        : isAr
                        ? `تحميل الكل (${toAr(savedCount)}/${toAr(trackTotal)})`
                        : `Download All (${savedCount}/${trackTotal})`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(Math.max(0, trackIdx - 1))}
                aria-label={isAr ? 'الباب السابق' : 'Previous track'}
                className="w-9 h-9 rounded-full bg-[var(--card)] flex items-center justify-center text-[var(--green2)] active:scale-95 transition-transform"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlay}
                aria-label={isAr ? 'تشغيل أو إيقاف' : 'Play or pause'}
                className="w-11 h-11 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              >
                {playing ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current" />
                )}
              </button>
              <button
                onClick={() => playTrack(Math.min(trackTotal - 1, trackIdx + 1))}
                aria-label={isAr ? 'الباب التالي' : 'Next track'}
                className="w-9 h-9 rounded-full bg-[var(--card)] flex items-center justify-center text-[var(--green2)] active:scale-95 transition-transform"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <div className="flex-1 min-w-0">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, durationSec)}
                  value={progressSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (audioRef.current) audioRef.current.currentTime = v;
                    setProgressSec(v);
                    syncBaytTracing();
                  }}
                  className="w-full accent-[var(--green)]"
                />
                <div className="flex justify-between text-[10px] text-[var(--mute)] tabular-nums">
                  <span>{fmtSec(progressSec)}</span>
                  <span>{durationSec > 0 ? fmtSec(durationSec) : '--:--'}</span>
                </div>
              </div>

              <button
                onClick={() => downloadTrack(trackIdx)}
                className="w-9 h-9 rounded-full bg-[var(--card)] border border-[var(--line)] flex items-center justify-center text-[var(--green)] shrink-0"
                title={isAr ? 'حفظ هذا الباب' : 'Save chapter audio'}
              >
                {savedTracks.has(trackIdx) ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Clean Numbered Vertical Listed Shatibiyyah Reciters (1..6, Reciter 6 Default) */}
          <div className="surah-card rounded-2xl overflow-hidden">
            <button
              onClick={() => setShowRecitersList((v) => !v)}
              className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-start hover:bg-[var(--mint)]/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Headphones className="w-4 h-4 text-[var(--green)] shrink-0" />
                <span className="text-xs font-bold text-[var(--green2)] truncate">
                  {isAr
                    ? `قائمة مقرئي متن الشاطبية (${toAr(SHATIBIYYAH_RECITERS.length)} مقرئين)`
                    : `Shatibiyyah Reciters List (${SHATIBIYYAH_RECITERS.length} Scholars)`}
                </span>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[var(--mute)] shrink-0 transition-transform ${
                  showRecitersList ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showRecitersList && (
              <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {SHATIBIYYAH_RECITERS.map((rec, idx) => {
                  const active = rec.id === activeReciter.id;
                  const isDefault = rec.id === SHATIBIYYAH_DEFAULT_RECITER_ID;
                  const recDl = recSavedCounts[rec.id] || 0;
                  return (
                    <div
                      key={rec.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                        active ? 'bg-[var(--mint)]/60' : 'hover:bg-[var(--mint)]/25'
                      }`}
                    >
                      <button
                        onClick={() => handleSelectReciter(rec.id, false)}
                        className="flex-1 min-w-0 flex items-center gap-3 text-start"
                      >
                        <span
                          className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                            active
                              ? 'bg-[var(--green)] text-[var(--on-green)] ring-2 ring-[var(--gold)]/60'
                              : 'bg-[var(--mint)] text-[var(--green2)]'
                          }`}
                        >
                          {isAr ? toAr(idx + 1) : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-bold text-[var(--green2)] flex items-center gap-1.5 truncate">
                            <span className="truncate">{isAr ? rec.ar : rec.en}</span>
                            {isDefault && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[var(--gold)]/20 text-[var(--green2)] text-[9.5px] font-bold shrink-0">
                                {isAr ? 'الافتراضي' : 'Default'}
                              </span>
                            )}
                            {active && <Check className="w-3.5 h-3.5 text-[var(--green)] shrink-0" />}
                          </div>
                          <div className="text-[11px] text-[var(--mute)] truncate mt-0.5">
                            {isAr ? rec.styleAr : rec.styleEn}
                            {recDl > 0
                              ? isAr
                                ? ` · محفوظ ${toAr(recDl)}/${toAr(rec.trackCount)}`
                                : ` · Saved ${recDl}/${rec.trackCount}`
                              : ''}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleSelectReciter(rec.id, true)}
                          aria-label={isAr ? `تشغيل ${rec.ar}` : `Play ${rec.en}`}
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-95 ${
                            active
                              ? 'bg-[var(--green)] text-[var(--on-green)]'
                              : 'bg-[var(--mint)] text-[var(--green)] hover:bg-[var(--green)] hover:text-[var(--on-green)]'
                          }`}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          disabled={dlAllBusy || recDl >= rec.trackCount}
                          onClick={() => downloadAllForReciter(rec.id)}
                          aria-label={isAr ? `تحميل ${rec.ar}` : `Download ${rec.en}`}
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors disabled:opacity-50 ${
                            recDl >= rec.trackCount
                              ? 'bg-[var(--mint)] text-[var(--green)]'
                              : 'border border-[var(--line)] text-[var(--mute)] hover:bg-[var(--mint)]'
                          }`}
                        >
                          {recDl >= rec.trackCount ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {showRefs && data.refs?.individual_groups && (
            <div className="surah-card rounded-2xl p-3.5 space-y-2">
              <div className="text-xs font-bold text-[var(--green2)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--green)]" />
                <span>
                  {isAr
                    ? 'مفتاح رموز القراء السبعة في الشاطبية (أبج دهز حطي كلم نصع فضق رست)'
                    : 'Shatibiyyah Qira’at Letter Codes'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                {data.refs.individual_groups.map((g) => (
                  <div key={g.code} className="rounded-xl bg-[var(--mint)]/40 px-3 py-1.5">
                    <b className="text-[var(--green2)]">{g.code}:</b> {g.imam} — {g.r1}، {g.r2}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chapter Picker & Search */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={chapterId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setChapterId(nextId);
                setQuery('');
              }}
              className="min-h-[42px] px-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs font-bold text-[var(--ink)]"
            >
              {data.chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {isAr
                    ? `${toAr(ch.id)}. ${ch.title} (${toAr(ch.verse_count)} أبيات)`
                    : `${ch.id}. ${ch.title}`}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-4 h-4 text-[var(--mute)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isAr ? 'ابحث في أبيات الشاطبية أو رقم البيت...' : 'Search Shatibiyyah verses...'}
                className="w-full min-h-[42px] rounded-2xl bg-[var(--card)] border border-[var(--line)] ps-10 pe-3 text-xs text-[var(--ink)] focus:outline-none focus:border-[var(--green)]"
              />
            </div>
          </div>

          {/* Active Chapter Audio Sync Button */}
          {activeChapter && !query && (
            <div className="surah-card rounded-2xl p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--green2)]">{activeChapter.title}</div>
                {activeChapter.intro && (
                  <p className="text-[11px] text-[var(--mute)] mt-0.5 line-clamp-2">{activeChapter.intro}</p>
                )}
              </div>
              <button
                onClick={() => playTrack(matchAudioTrackForChapter(activeChapter.id, reciterId))}
                className="min-h-[36px] px-3.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{isAr ? 'استماع للباب' : 'Play Chapter'}</span>
              </button>
            </div>
          )}

          {loadingText && (
            <div className="text-center text-xs text-[var(--mute)] py-2">
              {isAr ? 'جاري تحميل الأبيات الكاملة (١١٧٣ بيتاً) والشرح...' : 'Loading full 1,173 Shatibiyyah verses...'}
            </div>
          )}

          {/* Abyat Poem Display with Live Bayt + Sadr/Ajuz Tracing */}
          <div className="space-y-2.5">
            {filteredVerses.map((v) => {
              const comm = v.cid ? data.commentaries[v.cid] : '';
              const expanded = !!v.cid && selectedCid === v.cid;
              const isTraced = tracingBayt === v.n && (playing || trackIdx === matchAudioTrackForChapter(v.ch, reciterId));
              const isSadrActive = isTraced && playing && tracingHalf === 'sadr';
              const isAjuzActive = isTraced && playing && tracingHalf === 'ajuz';

              return (
                <div
                  key={v.n}
                  data-bayt={v.n}
                  className={`mushaf-page cv-card p-3.5 space-y-1.5 transition-all duration-200 ${
                    isTraced && playing
                      ? '!bg-[var(--hl)] ring-2 ring-[var(--green)] shadow-md'
                      : isTraced
                      ? 'ring-1 ring-[var(--green)]/50'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-[var(--mute)] gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--green)] tabular-nums">
                        {isAr ? `البيت ${toAr(v.n)}` : `Bayt ${v.n}`}
                      </span>
                      {isTraced && playing && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[10px] font-bold">
                          {isAr ? 'جاري التتبع' : 'Tracing'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => playBayt(v)}
                        className="text-[11px] font-bold text-[var(--green)] flex items-center gap-1 hover:underline"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'استماع' : 'Listen'}</span>
                      </button>
                      {comm && (
                        <button
                          onClick={() => setSelectedCid(expanded ? null : v.cid || null)}
                          className="text-[11px] font-bold text-[var(--green2)] flex items-center gap-1"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>{expanded ? (isAr ? 'إخفاء الشرح' : 'Hide') : isAr ? 'شرح الوافي' : 'Commentary'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    onClick={() => playBayt(v)}
                    className="font-quran text-xl sm:text-2xl leading-[2] text-[var(--ink)] space-y-1 text-center cursor-pointer"
                    dir="rtl"
                  >
                    <div
                      className={`rounded-lg px-2 py-0.5 transition-colors ${
                        isSadrActive ? 'bg-[var(--green)]/15 text-[var(--green2)]' : ''
                      }`}
                    >
                      {v.s}
                    </div>
                    <div
                      className={`rounded-lg px-2 py-0.5 transition-colors ${
                        isAjuzActive ? 'bg-[var(--green)]/15 font-bold text-[var(--green2)]' : 'text-[var(--green2)]'
                      }`}
                    >
                      {v.a}
                    </div>
                  </div>

                  {expanded && comm && (
                    <div className="mt-2 pt-2 border-t border-[var(--paper-line)] text-xs text-[var(--mute)] leading-relaxed">
                      {comm}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
