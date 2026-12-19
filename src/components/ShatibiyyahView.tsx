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
const SYNC_LS_KEY = 'nq.shatib.sync.v1';

interface ReciterCalib {
  leadInMin: number;
  leadInFrac: number;
  tailOutMax: number;
  tailOutFrac: number;
  sadrBias: number;
}

const RECITER_CALIB: Record<string, ReciterCalib> = {
  abunoor: { leadInMin: 2.2, leadInFrac: 0.045, tailOutMax: 1.2, tailOutFrac: 0.02, sadrBias: 0.505 },
  munshid: { leadInMin: 1.6, leadInFrac: 0.035, tailOutMax: 1.0, tailOutFrac: 0.02, sadrBias: 0.505 },
  ayman: { leadInMin: 1.8, leadInFrac: 0.04, tailOutMax: 1.0, tailOutFrac: 0.02, sadrBias: 0.51 },
  sofi: { leadInMin: 1.4, leadInFrac: 0.03, tailOutMax: 0.9, tailOutFrac: 0.018, sadrBias: 0.505 },
  afasy: { leadInMin: 2.0, leadInFrac: 0.04, tailOutMax: 1.2, tailOutFrac: 0.022, sadrBias: 0.51 },
  yaser: { leadInMin: 1.5, leadInFrac: 0.035, tailOutMax: 0.9, tailOutFrac: 0.018, sadrBias: 0.505 },
};

function getCalib(recId: string): ReciterCalib {
  return RECITER_CALIB[recId] || { leadInMin: 1.8, leadInFrac: 0.04, tailOutMax: 1.0, tailOutFrac: 0.02, sadrBias: 0.505 };
}

function getEffectiveBounds(durSec: number, recId: string) {
  const cal = getCalib(recId);
  const leadIn = Math.min(cal.leadInMin, durSec * cal.leadInFrac);
  const tailOut = Math.min(cal.tailOutMax, durSec * cal.tailOutFrac);
  const activeSpan = Math.max(0.5, durSec - leadIn - tailOut);
  return { leadIn, tailOut, activeSpan };
}

function stripTashkeel(str: string): string {
  return str.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
}

/** Arabic phonetic + metrical weight for a word or hemistich (Bahr At-Tawil aware). */
function phoneticWeight(str: string): number {
  let w = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const code = ch.charCodeAt(0);
    if (ch === '\u0651') {
      // Shaddah doubles articulation duration
      w += 0.85;
    } else if (code >= 0x064b && code <= 0x064d) {
      // Tanween adds nasalization/extra beat
      w += 0.55;
    } else if (ch === 'آ') {
      // Madd lazim/badal
      w += 2.1;
    } else if (ch === 'ا' || ch === 'و' || ch === 'ي' || ch === 'ى' || ch === '\u0670') {
      // Long vowel / madd letters
      w += 1.35;
    } else if (ch === ' ') {
      w += 0.25;
    } else if (code >= 0x0621 && code <= 0x064a) {
      w += 1.0;
    }
  }
  return Math.max(2, w);
}

interface BaytWeightItem {
  v: ShatibiyyahVerse;
  start: number;
  end: number;
  sadrFrac: number;
  sadrWordEnds: number[];
  ajuzWordEnds: number[];
}

function buildWordCumulativeFracs(text: string): number[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [1];
  const raw = words.map((wd) => phoneticWeight(wd));
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return raw.map((x) => {
    acc += x;
    return acc / sum;
  });
}

function buildBaytWeights(verses: ShatibiyyahVerse[], recId = 'abunoor') {
  const cal = getCalib(recId);
  const rawPhonetic = verses.map((v) => {
    const sw = phoneticWeight(v.s);
    const aw = phoneticWeight(v.a);
    // Include subtle waqf pause at end of sadr and ajuz
    const total = sw + 1.4 + aw + 2.0;
    return { v, sw, aw, total };
  });
  const meanPhonetic =
    rawPhonetic.reduce((sum, r) => sum + r.total, 0) / Math.max(1, rawPhonetic.length);

  let total = 0;
  const ranges: BaytWeightItem[] = rawPhonetic.map((item) => {
    // Hybrid 60% phonetic + 40% uniform Bahr At-Tawil cadence
    const weight = 0.6 * item.total + 0.4 * meanPhonetic;
    const rawSadrFrac = (item.sw + 0.7) / Math.max(1, item.sw + item.aw + 1.4);
    const sadrFrac = Math.min(0.62, Math.max(0.38, 0.5 * rawSadrFrac + 0.5 * cal.sadrBias));
    const start = total;
    total += weight;
    return {
      v: item.v,
      start,
      end: total,
      sadrFrac,
      sadrWordEnds: buildWordCumulativeFracs(item.v.s),
      ajuzWordEnds: buildWordCumulativeFracs(item.v.a),
    };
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
  const preloaderRef = useRef<HTMLAudioElement | null>(null);
  const preloadedInfoRef = useRef<{ recId: string; idx: number; url: string; objUrl: string | null } | null>(null);
  const objUrlRef = useRef<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const playTokenRef = useRef(0);
  const pendingSeekBaytRef = useRef<number | null>(null);
  const userScrolledUntilRef = useRef<number>(0);

  const [trackIdx, setTrackIdx] = useState<number>(() =>
    matchAudioTrackForChapter(1, LS.get('nq.shatib.rec.v2', SHATIBIYYAH_DEFAULT_RECITER_ID))
  );
  const [playing, setPlaying] = useState(false);
  const [autoFollow, setAutoFollow] = useState(true);
  const [syncOffsets, setSyncOffsets] = useState<Record<string, number>>(() =>
    LS.get<Record<string, number>>(SYNC_LS_KEY, {})
  );
  const [tracingBayt, setTracingBayt] = useState<number | null>(null);
  const [tracingHalf, setTracingHalf] = useState<'sadr' | 'ajuz' | null>(null);
  const [halfProgress, setHalfProgress] = useState(0);
  const [tracingWordIdx, setTracingWordIdx] = useState(0);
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
  const syncOffsetsRef = useRef(syncOffsets);
  syncOffsetsRef.current = syncOffsets;
  const autoFollowRef = useRef(autoFollow);
  autoFollowRef.current = autoFollow;

  const activeReciter = shatibiyyahReciterOf(reciterId);
  const activeSyncOffset = syncOffsets[reciterId] || 0;

  const adjustSyncOffset = useCallback((delta: number | 'reset') => {
    setSyncOffsets((prev) => {
      const cur = prev[reciterIdRef.current] || 0;
      const nextVal = delta === 'reset' ? 0 : Math.round(Math.max(-30, Math.min(30, cur + delta)) * 10) / 10;
      const next = { ...prev, [reciterIdRef.current]: nextVal };
      LS.set(SYNC_LS_KEY, next);
      syncOffsetsRef.current = next;
      return next;
    });
  }, []);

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
      return { bayt: null, half: null, halfPct: 0, wordIdx: 0 };
    }
    const chId = matchChapterForTrack(tIdx, recId);
    const chVerses = dataRef.current.verses.filter((v) => v.ch === chId);
    if (!chVerses.length || !Number.isFinite(durSec) || durSec <= 0) {
      return { bayt: chVerses[0]?.n ?? null, half: 'sadr' as const, halfPct: 0, wordIdx: 0 };
    }
    const offset = syncOffsetsRef.current[recId] || 0;
    const adjustedSec = curSec + offset;
    const { leadIn, activeSpan } = getEffectiveBounds(durSec, recId);
    const frac = Math.min(0.9999, Math.max(0, (adjustedSec - leadIn) / activeSpan));

    const { total, ranges } = buildBaytWeights(chVerses, recId);
    const targetWeight = frac * total;
    for (const item of ranges) {
      if (targetWeight <= item.end || item === ranges[ranges.length - 1]) {
        const localFrac = Math.min(1, Math.max(0, (targetWeight - item.start) / Math.max(0.01, item.end - item.start)));
        const isSadr = localFrac < item.sadrFrac;
        const halfFrac = isSadr
          ? Math.min(1, Math.max(0, localFrac / Math.max(0.01, item.sadrFrac)))
          : Math.min(1, Math.max(0, (localFrac - item.sadrFrac) / Math.max(0.01, 1 - item.sadrFrac)));
        const wordEnds = isSadr ? item.sadrWordEnds : item.ajuzWordEnds;
        let wordIdx = 0;
        for (let i = 0; i < wordEnds.length; i++) {
          if (halfFrac <= wordEnds[i]) {
            wordIdx = i;
            break;
          }
          wordIdx = i;
        }
        return {
          bayt: item.v.n,
          half: isSadr ? ('sadr' as const) : ('ajuz' as const),
          halfPct: Math.round(halfFrac * 100),
          wordIdx,
        };
      }
    }
    return { bayt: chVerses[0].n, half: 'sadr' as const, halfPct: 0, wordIdx: 0 };
  }, []);

  const preloadNextTrack = useCallback(async (curIdx: number, recId: string) => {
    const rec = shatibiyyahReciterOf(recId);
    const nextIdx = curIdx + 1;
    if (nextIdx >= rec.trackCount) return;
    if (preloadedInfoRef.current?.recId === recId && preloadedInfoRef.current?.idx === nextIdx) return;

    const pre = preloaderRef.current;
    if (!pre) return;

    let blob: Blob | undefined;
    try {
      blob = await DB.get<Blob>('audio', audioKeyFor(recId, nextIdx));
      if (!blob && recId === 'munshid') {
        blob = await DB.get<Blob>('audio', `shatib:ch:${nextIdx}`);
      }
    } catch {
      blob = undefined;
    }
    if (trackIdxRef.current !== curIdx || reciterIdRef.current !== recId) return;

    if (preloadedInfoRef.current?.objUrl) {
      URL.revokeObjectURL(preloadedInfoRef.current.objUrl);
    }

    let url = '';
    let objUrl: string | null = null;
    if (blob) {
      objUrl = URL.createObjectURL(blob);
      url = objUrl;
    } else if (navigator.onLine) {
      url = shatibiyyahAudioUrl(nextIdx, recId);
    } else {
      return;
    }

    preloadedInfoRef.current = { recId, idx: nextIdx, url, objUrl };
    pre.preload = 'auto';
    pre.src = url;
    try {
      pre.load();
    } catch {
      // ignore
    }
  }, []);

  const syncBaytTracing = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    const cur = a.currentTime || 0;
    const dur = Number.isFinite(a.duration) ? a.duration : 0;
    setProgressSec(cur);
    setDurationSec(dur);
    if (a.paused || a.ended) return;

    // Preload next chapter 15s before end for seamless chapter-to-chapter continuation
    if (dur > 10 && dur - cur <= 15) {
      preloadNextTrack(trackIdxRef.current, reciterIdRef.current);
    }

    const { bayt, half, halfPct, wordIdx } = computeTracingForTime(
      cur,
      dur,
      trackIdxRef.current,
      reciterIdRef.current
    );
    setTracingBayt((prev) => (prev === bayt ? prev : bayt));
    setTracingHalf((prev) => (prev === half ? prev : half));
    setHalfProgress((prev) => (Math.abs(prev - halfPct) < 2 ? prev : halfPct));
    setTracingWordIdx((prev) => (prev === wordIdx ? prev : wordIdx));
  }, [computeTracingForTime, preloadNextTrack]);

  const applyPendingBaytSeek = useCallback((a: HTMLAudioElement) => {
    const targetBayt = pendingSeekBaytRef.current;
    if (targetBayt === null) return;
    const dur = Number.isFinite(a.duration) ? a.duration : 0;
    if (dur <= 0) return;

    const recId = reciterIdRef.current;
    const chId = matchChapterForTrack(trackIdxRef.current, recId);
    const chVerses = dataRef.current.verses.filter((v) => v.ch === chId);
    const { total, ranges } = buildBaytWeights(chVerses, recId);
    const found = ranges.find((r) => r.v.n === targetBayt);
    pendingSeekBaytRef.current = null;
    if (found) {
      const offset = syncOffsetsRef.current[recId] || 0;
      const { leadIn, activeSpan } = getEffectiveBounds(dur, recId);
      const seekSec = leadIn + (found.start / total) * activeSpan - offset;
      a.currentTime = Math.max(0, Math.min(dur - 0.3, seekSec));
      setProgressSec(a.currentTime);
      setTracingBayt(targetBayt);
      setTracingHalf('sadr');
      setHalfProgress(0);
      setTracingWordIdx(0);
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
      setTracingBayt(seekBayt ?? (rec.id === 'abunoor' && clampedIdx === 0 ? null : chVerses[0]?.n ?? null));
      setTracingHalf(rec.id === 'abunoor' && clampedIdx === 0 ? null : 'sadr');
      setHalfProgress(0);
      setTracingWordIdx(0);

      // Use standby preloaded URL immediately if it matches
      const prep = preloadedInfoRef.current;
      let url = '';
      if (prep && prep.recId === rec.id && prep.idx === clampedIdx) {
        if (objUrlRef.current && objUrlRef.current !== prep.objUrl) {
          URL.revokeObjectURL(objUrlRef.current);
        }
        url = prep.url;
        objUrlRef.current = prep.objUrl;
        preloadedInfoRef.current = null;
        if (preloaderRef.current) {
          preloaderRef.current.removeAttribute('src');
        }
      } else {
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
    const pre = new Audio();
    pre.preload = 'auto';
    preloaderRef.current = pre;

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
        setHalfProgress(0);
        setTracingWordIdx(0);
      }
    };

    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('loadedmetadata', onLoadedMeta);
    a.addEventListener('canplay', onLoadedMeta);
    a.addEventListener('timeupdate', syncBaytTracing);
    a.addEventListener('seeked', syncBaytTracing);
    a.addEventListener('ended', onEnded);

    // High-precision 60ms ticker for butter-smooth word & hemistich tracing
    const ticker = window.setInterval(() => {
      if (openRef.current && !a.paused) syncBaytTracing();
    }, 60);

    return () => {
      window.clearInterval(ticker);
      a.pause();
      a.removeAttribute('src');
      pre.pause();
      pre.removeAttribute('src');
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('loadedmetadata', onLoadedMeta);
      a.removeEventListener('canplay', onLoadedMeta);
      a.removeEventListener('timeupdate', syncBaytTracing);
      a.removeEventListener('seeked', syncBaytTracing);
      a.removeEventListener('ended', onEnded);
      if (objUrlRef.current) URL.revokeObjectURL(objUrlRef.current);
      if (preloadedInfoRef.current?.objUrl) URL.revokeObjectURL(preloadedInfoRef.current.objUrl);
    };
  }, [applyPendingBaytSeek, playTrack, syncBaytTracing]);

  // Smart Auto-Follow: only scrolls when active bayt leaves comfort zone & respects user scrolling
  useEffect(() => {
    if (!open || !playing || !tracingBayt || !autoFollowRef.current) return;
    if (Date.now() < userScrolledUntilRef.current) return;
    const container = listContainerRef.current;
    const el = container?.querySelector(`[data-bayt="${tracingBayt}"]`) as HTMLElement | null;
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const topSafe = cRect.top + 88;
    const botSafe = cRect.bottom - 120;
    if (eRect.top < topSafe || eRect.bottom > botSafe) {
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
        onWheel={() => {
          userScrolledUntilRef.current = Date.now() + 4000;
        }}
        onTouchMove={() => {
          userScrolledUntilRef.current = Date.now() + 4000;
        }}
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

            {/* Strong Tracing Control Bar: Auto-Follow + Live Manual Sync Calibration */}
            <div className="pt-2 border-t border-[var(--line)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <button
                onClick={() => {
                  setAutoFollow((v) => {
                    const next = !v;
                    autoFollowRef.current = next;
                    if (next) userScrolledUntilRef.current = 0;
                    return next;
                  });
                }}
                className={`px-2.5 py-1 rounded-full font-bold transition-colors ${
                  autoFollow
                    ? 'bg-[var(--green)] text-[var(--on-green)]'
                    : 'bg-[var(--card)] border border-[var(--line)] text-[var(--mute)]'
                }`}
              >
                {isAr ? (autoFollow ? 'تثبيت التتبع: مفعّل' : 'تثبيت التتبع: متوقف') : autoFollow ? 'Auto-Follow: ON' : 'Auto-Follow: OFF'}
              </button>

              <div className="flex items-center gap-1" dir="ltr">
                <span className="text-[10.5px] font-semibold text-[var(--mute)] me-1">
                  {isAr ? 'مزامنة:' : 'Sync:'}
                </span>
                <button
                  onClick={() => adjustSyncOffset(-1)}
                  className="px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--line)] font-bold text-[var(--green2)] active:scale-95"
                >
                  -1s
                </button>
                <button
                  onClick={() => adjustSyncOffset(-0.5)}
                  className="px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--line)] font-bold text-[var(--green2)] active:scale-95"
                >
                  -0.5s
                </button>
                <button
                  onClick={() => adjustSyncOffset('reset')}
                  className={`px-2 py-0.5 rounded-full font-bold tabular-nums ${
                    activeSyncOffset !== 0
                      ? 'bg-[var(--gold)]/25 text-[var(--green2)]'
                      : 'bg-[var(--card)] border border-[var(--line)] text-[var(--mute)]'
                  }`}
                >
                  {activeSyncOffset > 0 ? `+${activeSyncOffset}s` : `${activeSyncOffset}s`}
                </button>
                <button
                  onClick={() => adjustSyncOffset(0.5)}
                  className="px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--line)] font-bold text-[var(--green2)] active:scale-95"
                >
                  +0.5s
                </button>
                <button
                  onClick={() => adjustSyncOffset(1)}
                  className="px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--line)] font-bold text-[var(--green2)] active:scale-95"
                >
                  +1s
                </button>
              </div>
            </div>

            {activeReciter.id === 'abunoor' && trackIdx === 0 && (
              <div className="rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/30 px-3 py-1.5 text-[11px] font-semibold text-[var(--green2)]">
                {isAr
                  ? 'هذه المقدمة الصوتية للشيخ هاشم أبو نور — يبدأ تتبع الأبيات تلقائياً من الباب الأول (المقطع ٢).'
                  : 'Audio introduction by Sheikh Abu Noor — live verse tracing starts automatically at Chapter 1 (Track 2).'}
              </div>
            )}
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

          {/* Abyat Poem Display with Strengthened Live Bayt + Word-by-Word Hemistich Tracing */}
          <div className="space-y-2.5">
            {filteredVerses.map((v, vIdx) => {
              const comm = v.cid ? data.commentaries[v.cid] : '';
              const expanded = !!v.cid && selectedCid === v.cid;
              const isTraced = tracingBayt === v.n && (playing || trackIdx === matchAudioTrackForChapter(v.ch, reciterId));
              const isSadrActive = isTraced && playing && tracingHalf === 'sadr';
              const isAjuzActive = isTraced && playing && tracingHalf === 'ajuz';
              const sadrWords = v.s.trim().split(/\s+/).filter(Boolean);
              const ajuzWords = v.a.trim().split(/\s+/).filter(Boolean);

              return (
                <div
                  key={v.n}
                  data-bayt={v.n}
                  className={`mushaf-page cv-card p-3.5 space-y-1.5 transition-all duration-150 ${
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
                        {!query && (
                          <span className="text-[var(--mute)] font-normal">
                            {' '}
                            ({isAr ? `${toAr(vIdx + 1)}/${toAr(filteredVerses.length)}` : `${vIdx + 1}/${filteredVerses.length}`})
                          </span>
                        )}
                      </span>
                      {isTraced && playing && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[10px] font-bold">
                          {isAr
                            ? tracingHalf === 'ajuz'
                              ? 'العجز · تتبع'
                              : 'الصدر · تتبع'
                            : tracingHalf === 'ajuz'
                            ? 'Ajuz · Live'
                            : 'Sadr · Live'}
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
                    className="font-quran text-xl sm:text-2xl leading-[2.05] text-[var(--ink)] space-y-1.5 text-center cursor-pointer"
                    dir="rtl"
                  >
                    <div
                      className={`relative overflow-hidden rounded-xl px-2.5 py-1 transition-colors ${
                        isSadrActive ? 'bg-[var(--green)]/12 text-[var(--green2)]' : ''
                      }`}
                    >
                      <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-1.5">
                        {isSadrActive
                          ? sadrWords.map((wd, wIdx) => (
                              <span
                                key={wIdx}
                                className={`px-1 rounded-md transition-colors duration-75 ${
                                  wIdx === tracingWordIdx
                                    ? 'bg-[var(--green)] text-[var(--on-green)] shadow-sm'
                                    : wIdx < tracingWordIdx
                                    ? 'text-[var(--green2)]'
                                    : ''
                                }`}
                              >
                                {wd}
                              </span>
                            ))
                          : v.s}
                      </div>
                      {isSadrActive && (
                        <div className="absolute bottom-0 inset-x-0 h-[3px] bg-[var(--green)]/15">
                          <div
                            className="h-full bg-[var(--green)] transition-[width] duration-75 ease-linear"
                            style={{ width: `${halfProgress}%` }}
                          />
                        </div>
                      )}
                    </div>

                    <div
                      className={`relative overflow-hidden rounded-xl px-2.5 py-1 transition-colors ${
                        isAjuzActive ? 'bg-[var(--green)]/12 text-[var(--green2)]' : 'text-[var(--green2)]'
                      }`}
                    >
                      <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-1.5">
                        {isAjuzActive
                          ? ajuzWords.map((wd, wIdx) => (
                              <span
                                key={wIdx}
                                className={`px-1 rounded-md transition-colors duration-75 ${
                                  wIdx === tracingWordIdx
                                    ? 'bg-[var(--green)] text-[var(--on-green)] shadow-sm'
                                    : wIdx < tracingWordIdx
                                    ? 'text-[var(--green2)]'
                                    : ''
                                }`}
                              >
                                {wd}
                              </span>
                            ))
                          : v.a}
                      </div>
                      {isAjuzActive && (
                        <div className="absolute bottom-0 inset-x-0 h-[3px] bg-[var(--green)]/15">
                          <div
                            className="h-full bg-[var(--green)] transition-[width] duration-75 ease-linear"
                            style={{ width: `${halfProgress}%` }}
                          />
                        </div>
                      )}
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
