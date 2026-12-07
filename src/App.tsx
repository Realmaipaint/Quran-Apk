import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppSettings,
  DownloadJob,
  IndexTab,
  LocationData,
  QuranData,
  ReadProgress,
  TabId,
  TasbihState,
  TranslationCode,
} from './lib/types';
import {
  BRS,
  LS,
  DB,
  buildQuranIndex,
  downloadQuran,
  fetchAndStoreTranslation,
  netAudioUrl,
  sleep,
  type BuiltQuran,
} from './lib/db';
import { RECITERS, dayKey, recOf } from './lib/quranLib';
import { tt } from './lib/i18n';
import { SplashScreen } from './components/SplashScreen';
import { BottomNav } from './components/BottomNav';
import { HomeView } from './components/HomeView';
import { IndexView } from './components/IndexView';
import { QiblaView } from './components/QiblaView';
import { MoreView, type SubPageId } from './components/MoreView';
import { MushafReader } from './components/MushafReader';
import { SubPages } from './components/SubPages';
import { AudioBars } from './components/AudioBars';
import { ActionSheet } from './components/ActionSheet';

const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  reciter: 'ar.alafasy',
  quality: 'high',
  tr: 'off',
  theme: 'light',
  fs: 26,
  rate: 1,
  repeat: 1,
  loop: false,
  next: true,
  method: 'MWL',
  goal: 2,
  v3: 1,
};

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = LS.get<Partial<AppSettings>>('nq.s', {});
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...saved };
    if (!saved.v3) {
      merged.lang = 'ar';
      merged.fs = 26;
      merged.v3 = 1;
      LS.set('nq.s', merged);
    }
    return merged;
  });

  const [location, setLocation] = useState<LocationData | null>(() => LS.get('nq.loc', null));
  const [bookmarks, setBookmarks] = useState<number[]>(() => LS.get('nq.bm', []));
  const [lastRead, setLastRead] = useState<{ n: number }>(() => LS.get('nq.last', { n: 1 }));
  const [readProgress, setReadProgress] = useState<ReadProgress>(() =>
    LS.get('nq.read', { days: {}, all: [] })
  );
  const [tasbih, setTasbih] = useState<TasbihState>(() =>
    LS.get('nq.tas', { k: 0, count: 0, day: {} })
  );
  const brmemRef = useRef<Record<string, number>>(LS.get('nq.br', {}));

  // Splash & Data State
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashExiting, setSplashExiting] = useState(false);
  const [splashMsg, setSplashMsg] = useState(() => tt(settings.lang, 'preparing'));
  const [splashBusy, setSplashBusy] = useState(true);
  const [splashRetry, setSplashRetry] = useState(false);
  const [quran, setQuran] = useState<BuiltQuran | null>(null);
  const [translation, setTranslation] = useState<string[] | null>(null);

  // Navigation & Overlays
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [indexTab, setIndexTab] = useState<IndexTab>('sura');
  const [searchQuery, setSearchQuery] = useState('');
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerPage, setReaderPage] = useState(1);
  const [highlightAyah, setHighlightAyah] = useState<number | null>(null);
  const [hifzMode, setHifzMode] = useState(false);
  const [activeSub, setActiveSub] = useState<SubPageId>(null);
  const [locTrigger, setLocTrigger] = useState(false);
  const [infoModal, setInfoModal] = useState<'none' | 'about' | 'privacy'>('none');

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  // Audio Download tracking
  const downloadedMapRef = useRef<Record<string, Set<number>>>({});
  const [downloadedCounts, setDownloadedCounts] = useState<Record<string, number>>({});
  const [dlJob, setDlJob] = useState<DownloadJob | null>(null);
  const dlJobRef = useRef<DownloadJob | null>(null);

  const refreshDownloadedCounts = useCallback(() => {
    const counts: Record<string, number> = {};
    for (const r of RECITERS) {
      counts[r.id] = downloadedMapRef.current[r.id]?.size || 0;
    }
    setDownloadedCounts(counts);
  }, []);

  const loadReciterDownloads = useCallback(
    async (rid: string): Promise<Set<number>> => {
      if (downloadedMapRef.current[rid]) return downloadedMapRef.current[rid];
      const ks = await DB.keys('audio', IDBKeyRange.bound(`${rid}:`, `${rid}:\uffff`));
      const set = new Set<number>(ks.map((k) => Number(String(k).slice(rid.length + 1))));
      downloadedMapRef.current[rid] = set;
      refreshDownloadedCounts();
      return set;
    },
    [refreshDownloadedCounts]
  );

  // Sync theme, font size, language & dir to <html>
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.style.setProperty('--fs', `${settings.fs}px`);
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) {
      const colors = { light: '#B5E8B8', sepia: '#CDE2BA', dark: '#102B17' };
      meta.setAttribute('content', colors[settings.theme]);
    }
  }, [settings.theme, settings.fs, settings.lang]);

  // Reading Progress Tracker
  const markRead = useCallback(
    (page: number) => {
      setReadProgress((prev) => {
        const k = dayKey();
        const dayPages = prev.days[k] || [];
        const nextDays = dayPages.includes(page)
          ? prev.days
          : { ...prev.days, [k]: [...dayPages, page] };
        let nextAll = prev.all.includes(page) ? prev.all : [...prev.all, page];
        let nextKhatma = prev.khatma || 0;
        if (nextAll.length >= 604) {
          nextAll = [];
          nextKhatma += 1;
          showToast(tt(settings.lang, 'khatmah_done'));
        }
        const next: ReadProgress = { days: nextDays, all: nextAll, khatma: nextKhatma };
        LS.set('nq.read', next);
        return next;
      });
    },
    [settings.lang, showToast]
  );

  // Audio Player Engine
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingAyah, setPlayingAyah] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const playerStateRef = useRef({
    cur: 0,
    start: 0,
    end: 0,
    rep: 0,
    tk: 0,
    objUrl: null as string | null,
    local: false,
    ready: false,
    counted: false,
    sleepTimer: undefined as number | undefined,
  });

  const quranRef = useRef<BuiltQuran | null>(null);
  quranRef.current = quran;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const surahEnd = (s: number) => {
    const q = quranRef.current;
    if (!q) return 6236;
    const x = q.surahs[s - 1];
    return x.start + x.count - 1;
  };

  const playN = useCallback(
    async (n: number) => {
      const a = audioRef.current;
      const q = quranRef.current;
      if (!a || !q) return;
      const st = playerStateRef.current;
      const tk = ++st.tk;
      st.cur = n;
      st.counted = false;
      st.ready = false;
      setPlayingAyah(n);
      setLastRead({ n });
      LS.set('nq.last', { n });

      const y = q.ayahs[n - 1];
      if (y) {
        setReaderPage(y.p);
        setHighlightAyah(n);
      }

      const rid = settingsRef.current.reciter;
      let blob: Blob | undefined;
      try {
        blob = await DB.get<Blob>('audio', `${rid}:${n}`);
      } catch {
        blob = undefined;
      }
      if (tk !== st.tk) return;
      if (st.objUrl) {
        URL.revokeObjectURL(st.objUrl);
        st.objUrl = null;
      }

      let url = '';
      if (blob) {
        url = URL.createObjectURL(blob);
        st.objUrl = url;
        st.local = true;
      } else {
        if (!navigator.onLine) {
          showToast(tt(settingsRef.current.lang, 'no_net_verse'));
          a.pause();
          return;
        }
        const br = BRS[brmemRef.current[rid] || 0];
        url = netAudioUrl(rid, n, br);
        st.local = false;
      }

      a.src = url;
      a.defaultPlaybackRate = settingsRef.current.rate;
      a.playbackRate = settingsRef.current.rate;
      a.play().catch((err) => {
        if (err?.name === 'NotAllowedError') setIsPlaying(false);
      });

      if ('mediaSession' in navigator && y) {
        const s = q.surahs[y.s - 1];
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${settingsRef.current.lang === 'ar' ? s.name : s.en} · ${y.a}`,
          artist: settingsRef.current.lang === 'ar' ? recOf(rid).ar : recOf(rid).en,
          album: tt(settingsRef.current.lang, 'app_title'),
        });
      }

      // Preload next ayah
      if (n + 1 <= 6236 && n + 1 <= st.end + 1 && navigator.onLine) {
        loadReciterDownloads(rid).then((set) => {
          if (!set.has(n + 1)) {
            const pre = new Audio();
            pre.preload = 'auto';
            pre.src = netAudioUrl(rid, n + 1, BRS[brmemRef.current[rid] || 0]);
            preloadAudioRef.current = pre;
          }
        });
      }
    },
    [loadReciterDownloads, showToast]
  );

  const playFrom = useCallback(
    (n: number, end?: number) => {
      const q = quranRef.current;
      if (!q) return;
      const st = playerStateRef.current;
      st.start = n;
      st.end = end || surahEnd(q.ayahs[n - 1].s);
      st.rep = 0;
      playN(n);
    },
    [playN]
  );

  useEffect(() => {
    const a = new Audio();
    a.preload = 'auto';
    audioRef.current = a;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      if (!a.ended) setIsPlaying(false);
    };
    const onPlaying = () => {
      const st = playerStateRef.current;
      st.ready = true;
      if (!st.local && brmemRef.current[settingsRef.current.reciter]) {
        LS.set('nq.br', brmemRef.current);
      }
      if (!st.counted && quranRef.current && st.cur) {
        st.counted = true;
        const pg = quranRef.current.ayahs[st.cur - 1]?.p;
        if (pg) markRead(pg);
      }
    };
    const onEnded = () => {
      const st = playerStateRef.current;
      const s = settingsRef.current;
      if (s.repeat === 0 || st.rep + 1 < s.repeat) {
        st.rep++;
        a.currentTime = 0;
        a.play().catch(() => {});
        return;
      }
      st.rep = 0;
      if (st.cur < st.end) {
        playN(st.cur + 1);
        return;
      }
      if (s.loop) {
        playN(st.start);
        return;
      }
      if (s.next && quranRef.current && st.cur) {
        const sno = quranRef.current.ayahs[st.cur - 1].s;
        if (sno < 114) {
          st.start = st.cur + 1;
          st.end = surahEnd(sno + 1);
          playN(st.cur + 1);
          return;
        }
      }
      st.ready = false;
      setIsPlaying(false);
    };
    const onError = () => {
      const st = playerStateRef.current;
      if (st.local || !a.getAttribute('src')) return;
      const rid = settingsRef.current.reciter;
      brmemRef.current[rid] = (brmemRef.current[rid] || 0) + 1;
      if (brmemRef.current[rid] >= BRS.length) {
        brmemRef.current[rid] = 0;
        showToast(tt(settingsRef.current.lang, 'audio_not_found'));
        a.pause();
        return;
      }
      a.src = netAudioUrl(rid, st.cur, BRS[brmemRef.current[rid]]);
      a.play().catch(() => {});
    };

    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('playing', onPlaying);
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onError);

    return () => {
      a.pause();
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('playing', onPlaying);
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('error', onError);
    };
  }, [markRead, playN, showToast]);

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    const q = quranRef.current;
    if (!a || !q) return;
    const st = playerStateRef.current;
    const onPage = st.cur > 0 && q.ayahs[st.cur - 1]?.p === readerPage;
    if (st.ready && !a.ended && (isPlaying || onPage || !readerOpen)) {
      if (a.paused) a.play().catch(() => {});
      else a.pause();
      return;
    }
    if (readerOpen && !onPage) {
      const firstOnPage = q.pages[readerPage]?.[0] ?? 0;
      playFrom(firstOnPage + 1);
      return;
    }
    if (st.cur) playN(st.cur);
    else {
      const firstOnPage = q.pages[readerPage]?.[0] ?? 0;
      playFrom(firstOnPage + 1);
    }
  }, [isPlaying, playFrom, playN, readerOpen, readerPage]);

  const stopPlay = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.removeAttribute('src');
    }
    const st = playerStateRef.current;
    st.cur = 0;
    st.ready = false;
    setPlayingAyah(0);
    setIsPlaying(false);
  }, []);

  // Boot sequence (Database + Quran text + 3s Splash)
  const boot = useCallback(async () => {
    const t0 = Date.now();
    setSplashMsg(tt(settingsRef.current.lang, 'preparing'));
    setSplashBusy(true);
    setSplashRetry(false);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    try {
      await DB.open();
      let qData = await DB.get<QuranData>('kv', 'quran.v1');
      if (!qData) {
        if (!navigator.onLine) throw new Error('offline');
        setSplashMsg(tt(settingsRef.current.lang, 'dl_quran_init'));
        qData = await downloadQuran();
        await DB.set('kv', 'quran.v1', qData);
      }

      const built = buildQuranIndex(qData);
      setQuran(built);

      if (settingsRef.current.tr !== 'off') {
        try {
          const trArr = await fetchAndStoreTranslation(settingsRef.current.tr, built.surahs);
          setTranslation(trArr);
        } catch {
          setSettings((prev) => {
            const next = { ...prev, tr: 'off' as TranslationCode };
            LS.set('nq.s', next);
            return next;
          });
        }
      }

      await Promise.all(RECITERS.map((r) => loadReciterDownloads(r.id)));

      const remaining = Math.max(0, 3000 - (Date.now() - t0));
      await sleep(remaining);

      setSplashExiting(true);
      setTimeout(() => {
        setSplashVisible(false);
        setSplashExiting(false);
      }, 700);
    } catch (e: any) {
      setSplashBusy(false);
      setSplashRetry(true);
      setSplashMsg(
        e?.message === 'offline'
          ? tt(settingsRef.current.lang, 'dl_quran_offline')
          : tt(settingsRef.current.lang, 'dl_quran_err')
      );
    }
  }, [loadReciterDownloads]);

  useEffect(() => {
    boot();
  }, [boot]);

  // 6-second page read mark timer
  useEffect(() => {
    if (!readerOpen) return;
    const t = window.setTimeout(() => markRead(readerPage), 6000);
    return () => clearTimeout(t);
  }, [readerOpen, readerPage, markRead]);

  // Settings updater
  const handleUpdateSettings = useCallback(
    async (patch: Partial<AppSettings>, reloadTr?: TranslationCode) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        LS.set('nq.s', next);
        if (patch.rate && audioRef.current) {
          audioRef.current.playbackRate = patch.rate;
          audioRef.current.defaultPlaybackRate = patch.rate;
        }
        return next;
      });

      if (patch.reciter && playerStateRef.current.cur && isPlaying) {
        setTimeout(() => playN(playerStateRef.current.cur), 50);
      }

      if (reloadTr !== undefined && quranRef.current) {
        if (reloadTr === 'off') {
          setTranslation(null);
        } else {
          try {
            if (!navigator.onLine) {
              const cached = await DB.get<string[]>('kv', `tr:${reloadTr}`);
              if (!cached) {
                showToast(tt(settingsRef.current.lang, 'tr_need_net'));
                setSettings((p) => {
                  const n = { ...p, tr: 'off' as TranslationCode };
                  LS.set('nq.s', n);
                  return n;
                });
                return;
              }
            }
            showToast(tt(settingsRef.current.lang, 'tr_downloading'));
            const arr = await fetchAndStoreTranslation(reloadTr, quranRef.current.surahs);
            setTranslation(arr);
            showToast(tt(settingsRef.current.lang, 'tr_downloaded'));
          } catch {
            showToast(tt(settingsRef.current.lang, 'tr_error'));
            setSettings((p) => {
              const n = { ...p, tr: 'off' as TranslationCode };
              LS.set('nq.s', n);
              return n;
            });
          }
        }
      }
    },
    [isPlaying, playN, showToast]
  );

  // Audio Download Engine
  const startDownload = useCallback(
    async (rid: string, nums: number[], label: string) => {
      if (dlJobRef.current) {
        showToast(tt(settingsRef.current.lang, 'dl_running'));
        return;
      }
      if (!navigator.onLine) {
        showToast(tt(settingsRef.current.lang, 'no_internet'));
        return;
      }
      const have = await loadReciterDownloads(rid);
      const todo = nums.filter((n) => !have.has(n));
      if (!todo.length) {
        showToast(tt(settingsRef.current.lang, 'already_dl'));
        return;
      }

      // Pick working bitrate
      const key = `br:${rid}:${settingsRef.current.quality}`;
      let br = await DB.get<number>('kv', key);
      if (!br) {
        const order =
          settingsRef.current.quality === 'low'
            ? [64, 48, 128, 40, 32, 192]
            : [128, 64, 192, 48, 40, 32];
        for (const candidate of order) {
          try {
            const res = await fetch(netAudioUrl(rid, 1, candidate));
            if (res.ok) {
              await res.blob();
              br = candidate;
              await DB.set('kv', key, br);
              break;
            }
          } catch {
            // try next
          }
        }
      }

      if (!br) {
        showToast(tt(settingsRef.current.lang, 'audio_server_err'));
        return;
      }

      const job: DownloadJob = {
        rid,
        label,
        total: nums.length,
        done: nums.length - todo.length,
        cancel: false,
        err: null,
        failed: 0,
      };
      dlJobRef.current = job;
      setDlJob({ ...job });

      let idx = 0;
      const worker = async () => {
        while (!job.cancel) {
          const n = todo[idx++];
          if (n === undefined) break;
          let success = false;
          for (let attempt = 0; attempt < 3 && !job.cancel; attempt++) {
            try {
              const r = await fetch(netAudioUrl(rid, n, br!));
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              const blob = await r.blob();
              await DB.set('audio', `${rid}:${n}`, blob);
              have.add(n);
              job.done++;
              setDlJob({ ...job });
              refreshDownloadedCounts();
              success = true;
              break;
            } catch (e: any) {
              if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
                job.err = 'quota';
                job.cancel = true;
                break;
              }
              await sleep(700 * (attempt + 1));
            }
          }
          if (!success && !job.cancel) {
            if (++job.failed > 25) {
              job.err = 'net';
              job.cancel = true;
            }
          }
        }
      };

      await Promise.all([worker(), worker(), worker(), worker()]);
      dlJobRef.current = null;
      setDlJob(null);
      refreshDownloadedCounts();

      if (job.err === 'quota') showToast(tt(settingsRef.current.lang, 'quota_full'));
      else if (job.err === 'net') showToast(tt(settingsRef.current.lang, 'dl_net_lost'));
      else if (job.cancel) showToast(tt(settingsRef.current.lang, 'dl_stopped'));
      else showToast(tt(settingsRef.current.lang, 'dl_done') + label);
    },
    [loadReciterDownloads, refreshDownloadedCounts, showToast]
  );

  const surahDownloadedCount = useCallback((rid: string, surahNumber: number) => {
    const q = quranRef.current;
    const set = downloadedMapRef.current[rid];
    if (!q || !set) return 0;
    const s = q.surahs[surahNumber - 1];
    let c = 0;
    for (let n = s.start; n < s.start + s.count; n++) if (set.has(n)) c++;
    return c;
  }, []);

  const downloadedForCurrentReciter = useMemo(
    () => downloadedMapRef.current[settings.reciter] || new Set<number>(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.reciter, downloadedCounts]
  );

  const openReader = useCallback((page: number, ayahNum?: number) => {
    setReaderPage(page);
    setHighlightAyah(ayahNum ?? null);
    setReaderOpen(true);
    if (ayahNum) {
      setLastRead({ n: ayahNum });
      LS.set('nq.last', { n: ayahNum });
    }
  }, []);

  const toggleBookmark = useCallback(
    (n: number) => {
      setBookmarks((prev) => {
        const exists = prev.includes(n);
        const next = exists ? prev.filter((x) => x !== n) : [n, ...prev];
        LS.set('nq.bm', next);
        showToast(tt(settingsRef.current.lang, exists ? 'bm_removed' : 'bm_added'));
        return next;
      });
    },
    [showToast]
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      <SplashScreen
        visible={splashVisible}
        exiting={splashExiting}
        message={splashMsg}
        busy={splashBusy}
        retry={splashRetry}
        lang={settings.lang}
        onRetry={boot}
      />

      {quran && (
        <>
          <main
            className="fixed inset-x-0 top-0 overflow-y-auto clean-scroll"
            style={{ bottom: 'calc(60px + var(--safe-b))' }}
          >
            {activeTab === 'home' && (
              <HomeView
                lang={settings.lang}
                surahs={quran.surahs}
                ayahs={quran.ayahs}
                lastAyahNum={lastRead.n}
                readProgress={readProgress}
                location={location}
                method={settings.method}
                onOpenSettings={() => setActiveSub('settings')}
                onOpenSearch={() => {
                  setIndexTab('find');
                  setActiveTab('index');
                }}
                onOpenReader={(pg, ay) => openReader(pg, ay)}
                onOpenQibla={() => setActiveTab('qibla')}
                onOpenTasbih={() => setActiveSub('tasbih')}
                onOpenPrayerPage={() => setActiveSub('prayer')}
                onOpenLocationSheet={() => setLocTrigger(true)}
                onPlayAyah={(ay, end) => playFrom(ay, end)}
              />
            )}

            {activeTab === 'index' && (
              <IndexView
                lang={settings.lang}
                tab={indexTab}
                onTabChange={setIndexTab}
                searchQuery={searchQuery}
                onSearchQueryChange={setSearchQuery}
                surahs={quran.surahs}
                ayahs={quran.ayahs}
                pages={quran.pages}
                juzStarts={quran.juz}
                hizbStarts={quran.hizb}
                bookmarks={bookmarks}
                translation={translation}
                reciterId={settings.reciter}
                downloadedAyahs={downloadedForCurrentReciter}
                onBackHome={() => {
                  setIndexTab('sura');
                  setActiveTab('home');
                }}
                onOpenSettings={() => setActiveSub('settings')}
                onOpenReader={(pg, ay) => openReader(pg, ay)}
                onDownloadSurah={(sno) => {
                  const s = quran.surahs[sno - 1];
                  const nums = Array.from({ length: s.count }, (_, i) => s.start + i);
                  const r = recOf(settings.reciter);
                  startDownload(
                    settings.reciter,
                    nums,
                    `${settings.lang === 'ar' ? s.name : s.en} · ${settings.lang === 'ar' ? r.ar : r.en}`
                  );
                }}
                onRemoveBookmark={toggleBookmark}
                onToast={showToast}
              />
            )}

            {activeTab === 'qibla' && (
              <QiblaView
                lang={settings.lang}
                location={location}
                onBackHome={() => setActiveTab('home')}
                onOpenLocation={() => setLocTrigger(true)}
                onToast={showToast}
              />
            )}

            {activeTab === 'more' && (
              <MoreView
                lang={settings.lang}
                bookmarkCount={bookmarks.length}
                onBackHome={() => setActiveTab('home')}
                onOpenSub={(sub) => setActiveSub(sub)}
                onOpenBookmarks={() => {
                  setIndexTab('bm');
                  setActiveTab('index');
                }}
                onOpenAbout={() => setInfoModal('about')}
                onOpenPrivacy={() => setInfoModal('privacy')}
                onShareApp={() => {
                  const url = window.location.href.split('#')[0];
                  if (navigator.share) {
                    navigator.share({ title: tt(settings.lang, 'app_title'), url }).catch(() => {});
                  } else if (navigator.clipboard) {
                    navigator.clipboard
                      .writeText(url)
                      .then(() => showToast(tt(settings.lang, 'link_copied')))
                      .catch(() => showToast(tt(settings.lang, 'copy_failed')));
                  } else {
                    showToast(tt(settings.lang, 'share_unsupported'));
                  }
                }}
              />
            )}
          </main>

          <BottomNav active={activeTab} onSelect={setActiveTab} lang={settings.lang} />

          <MushafReader
            open={readerOpen}
            page={readerPage}
            highlightAyah={highlightAyah}
            playingAyah={playingAyah}
            isPlaying={isPlaying}
            hifzMode={hifzMode}
            settings={settings}
            surahs={quran.surahs}
            ayahs={quran.ayahs}
            pages={quran.pages}
            bookmarks={bookmarks}
            translation={translation}
            downloadedCounts={downloadedCounts}
            surahDownloadedCount={surahDownloadedCount}
            onClose={() => setReaderOpen(false)}
            onPageChange={(pg) => {
              setHighlightAyah(null);
              setReaderPage(pg);
              const first = quran.pages[pg]?.[0];
              if (first !== undefined) {
                const n = quran.ayahs[first].n;
                setLastRead({ n });
                LS.set('nq.last', { n });
              }
            }}
            onToggleHifz={() => {
              setHifzMode((prev) => {
                const next = !prev;
                showToast(tt(settings.lang, next ? 'hifz_on_msg' : 'hifz_off_msg'));
                return next;
              });
            }}
            onUpdateSettings={handleUpdateSettings}
            onPlayFrom={playFrom}
            onTogglePlay={togglePlay}
            onPrevAyah={() => {
              const c = playerStateRef.current.cur || (quran.pages[readerPage]?.[0] ?? 0) + 1;
              if (c > 1) playN(c - 1);
            }}
            onNextAyah={() => {
              const c = playerStateRef.current.cur || (quran.pages[readerPage]?.[0] ?? 0) + 1;
              if (c < 6236) playN(c + 1);
            }}
            onToggleBookmark={toggleBookmark}
            onDownloadSurah={(sno) => {
              const s = quran.surahs[sno - 1];
              const nums = Array.from({ length: s.count }, (_, i) => s.start + i);
              const r = recOf(settings.reciter);
              startDownload(
                settings.reciter,
                nums,
                `${settings.lang === 'ar' ? s.name : s.en} · ${settings.lang === 'ar' ? r.ar : r.en}`
              );
            }}
            onSleepTimer={(mins) => {
              const st = playerStateRef.current;
              if (st.sleepTimer) clearTimeout(st.sleepTimer);
              if (mins > 0) {
                st.sleepTimer = window.setTimeout(() => {
                  audioRef.current?.pause();
                  showToast(tt(settingsRef.current.lang, 'sleep_paused'));
                }, mins * 60000);
              }
            }}
            onToast={showToast}
          />

          <SubPages
            activeSub={activeSub}
            onClose={() => setActiveSub(null)}
            settings={settings}
            location={location}
            readProgress={readProgress}
            tasbih={tasbih}
            ayahs={quran.ayahs}
            surahs={quran.surahs}
            downloadedCounts={downloadedCounts}
            dlJob={dlJob}
            onUpdateSettings={handleUpdateSettings}
            onUpdateLocation={(loc) => {
              setLocation(loc);
              LS.set('nq.loc', loc);
            }}
            onUpdateTasbih={(next) => {
              setTasbih(next);
              LS.set('nq.tas', next);
            }}
            onOpenReader={(pg, ay) => {
              setActiveSub(null);
              openReader(pg, ay);
            }}
            onSwitchSub={(sub) => setActiveSub(sub)}
            onDownloadFullReciter={(rid) => {
              const nums = Array.from({ length: 6236 }, (_, i) => i + 1);
              const r = recOf(rid);
              startDownload(
                rid,
                nums,
                (settings.lang === 'ar' ? r.ar : r.en) + tt(settings.lang, 'full_quran')
              );
            }}
            onCancelDownload={() => {
              if (dlJobRef.current) dlJobRef.current.cancel = true;
            }}
            onDeleteReciterAudio={async (rid) => {
              await DB.del('audio', IDBKeyRange.bound(`${rid}:`, `${rid}:\uffff`));
              downloadedMapRef.current[rid] = new Set();
              refreshDownloadedCounts();
              showToast(tt(settings.lang, 'deleted_msg'));
            }}
            onClearCache={async () => {
              const ks = await DB.keys('kv');
              await Promise.all(
                ks.filter((k) => /^(tr:|br:)/.test(String(k))).map((k) => DB.del('kv', k))
              );
              setTranslation(null);
              handleUpdateSettings({ tr: 'off' });
              showToast(tt(settings.lang, 'storage_cleared'));
            }}
            onOpenAbout={() => setInfoModal('about')}
            onToast={showToast}
            openLocationTrigger={locTrigger}
            onCloseLocationTrigger={() => setLocTrigger(false)}
          />

          <AudioBars
            lang={settings.lang}
            dlJob={dlJob}
            onCancelDl={() => {
              if (dlJobRef.current) dlJobRef.current.cancel = true;
            }}
            showMini={playingAyah > 0 && !readerOpen}
            playingAyah={playingAyah}
            isPlaying={isPlaying}
            reciterId={settings.reciter}
            ayahs={quran.ayahs}
            surahs={quran.surahs}
            onOpenMini={() => {
              const y = quran.ayahs[playingAyah - 1];
              if (y) openReader(y.p, y.n);
            }}
            onTogglePlay={togglePlay}
            onStopPlay={stopPlay}
            toastMsg={toastMsg}
          />

          <ActionSheet
            open={infoModal !== 'none'}
            onClose={() => setInfoModal('none')}
            title={tt(settings.lang, infoModal === 'about' ? 'about_app' : 'privacy_policy')}
          >
            {infoModal === 'about' ? (
              <div className="space-y-2.5 text-sm text-[var(--mute)] leading-relaxed">
                <p>{tt(settings.lang, 'about_desc')}</p>
                <p className="text-xs">{tt(settings.lang, 'sources_desc')}</p>
              </div>
            ) : (
              <p className="text-sm text-[var(--mute)] leading-relaxed">
                {tt(settings.lang, 'privacy_desc')}
              </p>
            )}
          </ActionSheet>
        </>
      )}
    </div>
  );
}

export default App;
