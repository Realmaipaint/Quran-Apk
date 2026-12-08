import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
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
} from 'lucide-react';
import type { Lang } from '../lib/types';
import { DB, LS } from '../lib/db';
import { toAr } from '../lib/quranLib';
import {
  SHATIBIYYAH_FALLBACK,
  SHATIBIYYAH_RECITERS,
  fetchAndCacheShatibiyyah,
  matchAudioTrackForChapter,
  shatibiyyahAudioUrl,
  shatibiyyahReciterOf,
  shatibiyyahTrackTitle,
  type ShatibiyyahFullData,
} from '../lib/shatibiyyahData';

interface ShatibiyyahViewProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onToast: (msg: string) => void;
  onStopMainAudio: () => void;
}

const audioKeyFor = (recId: string, idx: number) => `shatib:${recId}:ch:${idx}`;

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

  // Reciter & Multi-Reciter Audio Player State
  const [reciterId, setReciterId] = useState<string>(() => LS.get('nq.shatib.rec', 'munshid'));
  const [recSavedCounts, setRecSavedCounts] = useState<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objUrlRef = useRef<string | null>(null);
  const playTokenRef = useRef(0);
  const [trackIdx, setTrackIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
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

  const playTrack = useCallback(
    async (idx: number, overrideRecId?: string) => {
      const a = audioRef.current;
      if (!a) return;
      const targetRecId = overrideRecId || reciterIdRef.current;
      const rec = shatibiyyahReciterOf(targetRecId);
      const clampedIdx = Math.min(Math.max(0, idx), rec.trackCount - 1);
      const tok = ++playTokenRef.current;

      onStopMainAudio();
      setTrackIdx(clampedIdx);
      setProgressSec(0);
      setDurationSec(0);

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

  useEffect(() => {
    const a = new Audio();
    a.preload = 'auto';
    audioRef.current = a;

    const onPlay = () => setPlaying(true);
    const onPause = () => {
      if (!a.ended) setPlaying(false);
    };
    const onTime = () => {
      setProgressSec(a.currentTime || 0);
      setDurationSec(Number.isFinite(a.duration) ? a.duration : 0);
    };
    const onEnded = () => {
      const rec = shatibiyyahReciterOf(reciterIdRef.current);
      const next = trackIdxRef.current + 1;
      if (next < rec.trackCount) {
        playTrack(next, rec.id);
      } else {
        setPlaying(false);
      }
    };

    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnded);
    return () => {
      a.pause();
      a.removeAttribute('src');
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('ended', onEnded);
      if (objUrlRef.current) URL.revokeObjectURL(objUrlRef.current);
    };
  }, [playTrack]);

  useEffect(() => {
    if (!open) {
      cancelDlRef.current = true;
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    }
  }, [open]);

  const handleSelectReciter = (nextRecId: string) => {
    if (nextRecId === reciterId) return;
    const wasPlaying = playing || (!!audioRef.current && !audioRef.current.paused);
    cancelDlRef.current = true;
    setDlAllBusy(false);
    playTokenRef.current++;

    const nextRec = shatibiyyahReciterOf(nextRecId);
    const nextIdx = Math.min(trackIdx, nextRec.trackCount - 1);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    setPlaying(false);
    setProgressSec(0);
    setDurationSec(0);
    setTrackIdx(nextIdx);
    setReciterId(nextRecId);
    reciterIdRef.current = nextRecId;
    LS.set('nq.shatib.rec', nextRecId);
    loadAllReciterSavedState(nextRecId);

    onToast(
      isAr
        ? `تم اختيار المقرئ: ${nextRec.ar}`
        : `Switched reciter: ${nextRec.en}`
    );

    if (wasPlaying) {
      playTrack(nextIdx, nextRecId);
    }
  };

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (!a.getAttribute('src')) {
      playTrack(trackIdx);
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
      const r = await fetch(shatibiyyahAudioUrl(idx, rec.id));
      if (!r.ok) throw new Error();
      const blob = await r.blob();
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

  const downloadAllForReciter = async () => {
    if (!navigator.onLine) {
      onToast(isAr ? 'يلزم الاتصال بالإنترنت' : 'Internet required');
      return;
    }
    const rec = activeReciter;
    cancelDlRef.current = false;
    setDlAllBusy(true);
    let done = savedTracks.size;
    setDlAllCount(done);
    let quotaHit = false;

    for (let i = 0; i < rec.trackCount; i++) {
      if (cancelDlRef.current || reciterIdRef.current !== rec.id) break;
      if (savedTracks.has(i)) continue;
      try {
        const r = await fetch(shatibiyyahAudioUrl(i, rec.id));
        if (r.ok) {
          const blob = await r.blob();
          await DB.set('audio', audioKeyFor(rec.id, i), blob);
          done++;
          setDlAllCount(done);
          setSavedTracks((prev) => {
            const next = new Set(prev);
            next.add(i);
            return next;
          });
          setRecSavedCounts((prev) => ({ ...prev, [rec.id]: done }));
        }
      } catch (e: any) {
        if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
          quotaHit = true;
          break;
        }
      }
    }

    setDlAllBusy(false);
    await loadAllReciterSavedState(rec.id);
    if (quotaHit) {
      onToast(isAr ? 'مساحة التخزين ممتلئة' : 'Storage quota full');
    } else if (cancelDlRef.current) {
      onToast(isAr ? 'تم إيقاف التحميل' : 'Download stopped');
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
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>
          <div className="text-center">
            <h2 className="text-base font-bold text-[var(--green2)]">
              {isAr ? 'متن الشاطبية كاملاً بالصوت' : 'Complete Matn Ash-Shatibiyyah'}
            </h2>
            <p className="text-[11px] text-[var(--green2)]/80">
              {isAr
                ? `حرز الأماني ووجه التهاني · ١١٧٣ بيتاً + ${toAr(SHATIBIYYAH_RECITERS.length)} قرّاء كاملين`
                : `1,173 Verses · 78 Chapters · ${SHATIBIYYAH_RECITERS.length} Complete Reciters`}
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

      <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-4 pb-28">
        <div className="max-w-4xl mx-auto space-y-3.5">
          {/* Multi-Reciter Shatibiyyah Audio Player Card */}
          <div className="surah-card rounded-2xl p-3.5 bg-[var(--mint)]/45 border-[var(--green)]/30 space-y-3">
            {/* Reciters Strip (6 Complete Shatibiyyah Scholars) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[var(--green2)]">
                <span className="flex items-center gap-1">
                  <Headphones className="w-3.5 h-3.5 text-[var(--green)]" />
                  <span>
                    {isAr
                      ? `قرّاء متن الشاطبية (${toAr(SHATIBIYYAH_RECITERS.length)} مقرئين):`
                      : `Select Shatibiyyah Reciter (${SHATIBIYYAH_RECITERS.length}):`}
                  </span>
                </span>
                <span className="text-[10px] text-[var(--mute)]">
                  {isAr ? activeReciter.styleAr : activeReciter.styleEn}
                </span>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {SHATIBIYYAH_RECITERS.map((rec) => {
                  const active = rec.id === activeReciter.id;
                  const recDl = recSavedCounts[rec.id] || 0;
                  return (
                    <button
                      key={rec.id}
                      onClick={() => handleSelectReciter(rec.id)}
                      className={`px-3 py-1.5 rounded-xl border text-start shrink-0 transition-all ${
                        active
                          ? 'bg-[var(--green)] text-[var(--on-green)] border-transparent shadow-sm'
                          : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--green)]/40'
                      }`}
                    >
                      <div className="text-xs font-bold whitespace-nowrap">
                        {isAr ? rec.ar : rec.en}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 tabular-nums ${
                          active ? 'opacity-90' : 'text-[var(--mute)]'
                        }`}
                      >
                        {recDl > 0
                          ? isAr
                            ? `محفوظ ${toAr(recDl)}/${toAr(rec.trackCount)}`
                            : `Saved ${recDl}/${rec.trackCount}`
                          : isAr
                          ? `${toAr(rec.trackCount)} باباً`
                          : `${rec.trackCount} tracks`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--line)]/60">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[var(--green)] truncate">
                  {isAr ? activeReciter.ar : activeReciter.en}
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
                    onClick={downloadAllForReciter}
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
                        ? `تحميل (${toAr(savedCount)}/${toAr(trackTotal)})`
                        : `Download (${savedCount}/${trackTotal})`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(Math.max(0, trackIdx - 1))}
                aria-label={isAr ? 'الباب السابق' : 'Previous track'}
                className="w-9 h-9 rounded-full bg-[var(--card)] flex items-center justify-center text-[var(--green2)]"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlay}
                aria-label={isAr ? 'تشغيل أو إيقاف' : 'Play or pause'}
                className="w-11 h-11 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center shrink-0"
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
                className="w-9 h-9 rounded-full bg-[var(--card)] flex items-center justify-center text-[var(--green2)]"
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
                onClick={() => playTrack(matchAudioTrackForChapter(activeChapter.id, trackTotal))}
                className="min-h-[36px] px-3.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-bold flex items-center gap-1.5 shrink-0"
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

          {/* Abyat Poem Display */}
          <div className="space-y-2.5">
            {filteredVerses.map((v) => {
              const comm = v.cid ? data.commentaries[v.cid] : '';
              const expanded = !!v.cid && selectedCid === v.cid;
              return (
                <div key={v.n} className="mushaf-page p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--mute)]">
                    <span className="font-bold text-[var(--green)] tabular-nums">
                      {isAr ? `البيت ${toAr(v.n)}` : `Bayt ${v.n}`}
                    </span>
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

                  <div className="font-quran text-xl sm:text-2xl leading-[2] text-[var(--ink)] space-y-1 text-center" dir="rtl">
                    <div>{v.s}</div>
                    <div className="text-[var(--green2)]">{v.a}</div>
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
