import React, { useEffect, useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import type { Lang } from '../lib/types';
import { DB } from '../lib/db';
import { toAr } from '../lib/quranLib';
import {
  SHATIBIYYAH_AUDIO_FILES,
  SHATIBIYYAH_FALLBACK,
  fetchAndCacheShatibiyyah,
  matchAudioTrackForChapter,
  shatibiyyahAudioUrl,
  type ShatibiyyahFullData,
} from '../lib/shatibiyyahData';

interface ShatibiyyahViewProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onToast: (msg: string) => void;
  onStopMainAudio: () => void;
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

  // Audio player for Complete Matn Ash-Shatibiyyah (77 MP3 tracks)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objUrlRef = useRef<string | null>(null);
  const [trackIdx, setTrackIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progressSec, setProgressSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [rate, setRate] = useState(1);
  const [savedTracks, setSavedTracks] = useState<Set<number>>(new Set());
  const [dlAllBusy, setDlAllBusy] = useState(false);
  const [dlAllCount, setDlAllCount] = useState(0);
  const cancelDlRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoadingText(true);
    fetchAndCacheShatibiyyah().then((d) => {
      if (!alive) return;
      setData(d);
      setLoadingText(false);
    });
    DB.keys('audio', IDBKeyRange.bound('shatib:ch:', 'shatib:ch:\uffff')).then((ks) => {
      if (!alive) return;
      setSavedTracks(new Set(ks.map((k) => Number(String(k).replace('shatib:ch:', '')))));
    });
    return () => {
      alive = false;
    };
  }, [open]);

  useEffect(() => {
    const a = new Audio();
    a.preload = 'auto';
    audioRef.current = a;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      setProgressSec(a.currentTime || 0);
      setDurationSec(Number.isFinite(a.duration) ? a.duration : 0);
    };
    const onEnded = () => {
      setTrackIdx((prev) => {
        if (prev + 1 < SHATIBIYYAH_AUDIO_FILES.length) {
          playTrack(prev + 1);
          return prev + 1;
        }
        setPlaying(false);
        return prev;
      });
    };
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnded);
    return () => {
      a.pause();
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('ended', onEnded);
      if (objUrlRef.current) URL.revokeObjectURL(objUrlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [open]);

  const playTrack = async (idx: number) => {
    const a = audioRef.current;
    if (!a) return;
    onStopMainAudio();
    setTrackIdx(idx);
    let url = '';
    try {
      const blob = await DB.get<Blob>('audio', `shatib:ch:${idx}`);
      if (blob) {
        if (objUrlRef.current) URL.revokeObjectURL(objUrlRef.current);
        url = URL.createObjectURL(blob);
        objUrlRef.current = url;
      }
    } catch {
      // fallback to network
    }
    if (!url) {
      if (!navigator.onLine) {
        onToast(isAr ? 'لا يوجد إنترنت وهذا الباب غير محمل' : 'Offline: download track first');
        return;
      }
      url = shatibiyyahAudioUrl(idx);
    }
    a.src = url;
    a.playbackRate = rate;
    a.play().catch(() => {
      onToast(isAr ? 'تعذّر تشغيل صوت الشاطبية' : 'Audio playback error');
    });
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
    try {
      const r = await fetch(shatibiyyahAudioUrl(idx));
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      await DB.set('audio', `shatib:ch:${idx}`, blob);
      setSavedTracks((prev) => new Set(prev).add(idx));
      onToast(isAr ? 'تم حفظ الباب للاستماع بدون نت' : 'Chapter audio saved offline');
    } catch {
      onToast(isAr ? 'تعذّر تحميل الملف الصوتي' : 'Failed to download audio');
    }
  };

  const downloadAll77 = async () => {
    if (!navigator.onLine) {
      onToast(isAr ? 'يلزم الاتصال بالإنترنت' : 'Internet required');
      return;
    }
    cancelDlRef.current = false;
    setDlAllBusy(true);
    let done = savedTracks.size;
    setDlAllCount(done);
    for (let i = 0; i < SHATIBIYYAH_AUDIO_FILES.length; i++) {
      if (cancelDlRef.current) break;
      if (savedTracks.has(i)) continue;
      try {
        const r = await fetch(shatibiyyahAudioUrl(i));
        if (r.ok) {
          const blob = await r.blob();
          await DB.set('audio', `shatib:ch:${i}`, blob);
          done++;
          setDlAllCount(done);
          setSavedTracks((prev) => new Set(prev).add(i));
        }
      } catch {
        // continue
      }
    }
    setDlAllBusy(false);
    onToast(isAr ? 'تم تحميل صوت الشاطبية بدون إنترنت ✓' : 'Shatibiyyah Audio saved offline ✓');
  };

  const filteredVerses = useMemo(() => {
    const q = query.trim();
    if (q) {
      return data.verses
        .filter((v) => v.s.includes(q) || v.a.includes(q) || String(v.n) === q)
        .slice(0, 120);
    }
    return data.verses.filter((v) => v.ch === chapterId);
  }, [chapterId, data.verses, query]);

  if (!open) return null;

  const activeChapter = data.chapters.find((c) => c.id === chapterId) || data.chapters[0];
  const fmtSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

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
                ? 'حرز الأماني ووجه التهاني · ١١٧٣ بيتاً + الصوت الكامل (٧٧ باباً)'
                : '1,173 Verses · 78 Chapters · Complete Audio Reciter'}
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
          {/* Complete Shatibiyyah Audio Reciter Card */}
          <div className="surah-card rounded-2xl p-3.5 bg-[var(--mint)]/45 border-[var(--green)]/30 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[var(--green)] flex items-center gap-1">
                  <Headphones className="w-3.5 h-3.5" />
                  <span>{isAr ? 'مُقرئ متن الشاطبية — الشيخ محمد المنشد' : 'Ash-Shatibiyyah Audio Reciter'}</span>
                </div>
                <div className="text-sm font-bold text-[var(--green2)] truncate mt-0.5">
                  {SHATIBIYYAH_AUDIO_FILES[trackIdx]?.replace('.mp3', '')}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    const next = rate === 1 ? 1.25 : rate === 1.25 ? 0.85 : 1;
                    setRate(next);
                    if (audioRef.current) audioRef.current.playbackRate = next;
                  }}
                  className="px-2.5 py-1 rounded-full bg-[var(--card)] border border-[var(--line)] text-[11px] font-bold text-[var(--green2)] tabular-nums"
                >
                  {rate}×
                </button>
                {dlAllBusy ? (
                  <button
                    onClick={() => {
                      cancelDlRef.current = true;
                    }}
                    className="px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold tabular-nums"
                  >
                    {isAr ? `إيقاف (${toAr(dlAllCount)}/٧٧)` : `Stop (${dlAllCount}/77)`}
                  </button>
                ) : (
                  <button
                    onClick={downloadAll77}
                    disabled={savedTracks.size >= 77}
                    className="px-3 py-1 rounded-full bg-[var(--green)] text-[var(--on-green)] text-[11px] font-bold flex items-center gap-1 disabled:opacity-50"
                  >
                    {savedTracks.size >= 77 ? <Check className="w-3 h-3" /> : <Download className="w-3 h-3" />}
                    <span>
                      {savedTracks.size >= 77
                        ? isAr
                          ? 'مكتمل'
                          : 'Offline Ready'
                        : isAr
                        ? `تحميل الكل (${toAr(savedTracks.size)}/٧٧)`
                        : `Download All (${savedTracks.size}/77)`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => playTrack(Math.max(0, trackIdx - 1))}
                className="w-9 h-9 rounded-full bg-[var(--card)] flex items-center justify-center text-[var(--green2)]"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlay}
                className="w-11 h-11 rounded-full bg-[var(--green)] text-[var(--on-green)] flex items-center justify-center shrink-0"
              >
                {playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
              </button>
              <button
                onClick={() => playTrack(Math.min(SHATIBIYYAH_AUDIO_FILES.length - 1, trackIdx + 1))}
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
                {savedTracks.has(trackIdx) ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {showRefs && data.refs?.individual_groups && (
            <div className="surah-card rounded-2xl p-3.5 space-y-2">
              <div className="text-xs font-bold text-[var(--green2)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--green)]" />
                <span>{isAr ? 'مفتاح رموز القراء السبعة في الشاطبية (أبج دهز حطي كلم نصع فضق رست)' : 'Shatibiyyah Qira’at Letter Codes'}</span>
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
                  {isAr ? `${toAr(ch.id)}. ${ch.title} (${toAr(ch.verse_count)} أبيات)` : `${ch.id}. ${ch.title}`}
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
                onClick={() => playTrack(matchAudioTrackForChapter(activeChapter.id))}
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
              const expanded = selectedCid === v.cid;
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
