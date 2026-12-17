import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import type {
  AppSettings,
  AyahTiming,
  DownloadJob,
  IndexTab,
  LocationData,
  QuranData,
  ReadProgress,
  RiwayahId,
  RiwayahReciter,
  Surah,
  TabId,
  TasbihState,
  TranslationCode,
} from './lib/types';
import {
  BRS,
  LS,
  DB,
  ayahDownloadUrls,
  buildQuranIndex,
  downloadQuran,
  fetchAndStoreTranslation,
  netAudioUrl,
  sleep,
  type BuiltQuran,
} from './lib/db';
import { RECITERS, dayKey, recOf } from './lib/quranLib';
import {
  RIWAYAT,
  fetchRiwayahTexts,
  fetchSurahTimings,
  getContinuousHafsReciter,
  resolvePlayableRiwayahReciter,
  riwayahOf,
  riwayahReciterOf,
  surahMp3Url,
} from './lib/riwayat';
import { fetchAndCacheTajweedTexts } from './lib/tajweed';
import { fetchAndCacheShatibiyyah } from './lib/shatibiyyahData';
import { ensureQuranMorphology } from './lib/nahwuData';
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
import { RiwayatSheet } from './components/RiwayatSheet';
import { CompleteTajweedBook } from './components/CompleteTajweedBook';
import { ShatibiyyahView } from './components/ShatibiyyahView';
import { NahwuView } from './components/NahwuView';
import { FeatureStudios, type FeatureStudioId } from './components/FeatureStudios';

const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  reciter: 'ar.alafasy',
  riwayah: 'hafs',
  riwayahReciterId: 'hafs.alafasy',
  tajweed: true,
  riwayahMarks: true,
  ayahTracing: true,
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
    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...saved,
      riwayah: saved.riwayah || 'hafs',
      riwayahReciterId: saved.riwayahReciterId || 'hafs.alafasy',
      tajweed: saved.tajweed !== undefined ? saved.tajweed : true,
      riwayahMarks: saved.riwayahMarks !== undefined ? saved.riwayahMarks : true,
      ayahTracing: saved.ayahTracing !== undefined ? saved.ayahTracing : true,
    };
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
  const [tajweedTexts, setTajweedTexts] = useState<string[] | null>(null);
  const [riwayahTexts, setRiwayahTexts] = useState<string[] | null>(null);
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
  const [riwayatOpen, setRiwayatOpen] = useState(false);
  const [tajweedBookOpen, setTajweedBookOpen] = useState(false);
  const [shatibiyyahOpen, setShatibiyyahOpen] = useState(false);
  const [nahwuOpen, setNahwuOpen] = useState(false);
  const [nahwuLoc, setNahwuLoc] = useState<{ surah: number; ayah: number }>({ surah: 1, ayah: 1 });
  const [activeFeature, setActiveFeature] = useState<FeatureStudioId>(null);

  const navStackRef = useRef({
    infoModal: 'none' as 'none' | 'about' | 'privacy',
    tajweedBookOpen: false,
    shatibiyyahOpen: false,
    nahwuOpen: false,
    riwayatOpen: false,
    activeFeature: null as FeatureStudioId,
    readerOpen: false,
    activeSub: null as SubPageId,
    activeTab: 'home' as TabId,
  });
  navStackRef.current = {
    infoModal,
    tajweedBookOpen,
    shatibiyyahOpen,
    nahwuOpen,
    riwayatOpen,
    activeFeature,
    readerOpen,
    activeSub,
    activeTab,
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handlePromise = CapApp.addListener('backButton', () => {
      const st = navStackRef.current;
      if (st.infoModal !== 'none') {
        setInfoModal('none');
      } else if (st.tajweedBookOpen) {
        setTajweedBookOpen(false);
      } else if (st.shatibiyyahOpen) {
        setShatibiyyahOpen(false);
      } else if (st.nahwuOpen) {
        setNahwuOpen(false);
      } else if (st.riwayatOpen) {
        setRiwayatOpen(false);
      } else if (st.activeFeature !== null) {
        setActiveFeature(null);
      } else if (st.readerOpen) {
        setReaderOpen(false);
      } else if (st.activeSub !== null) {
        setActiveSub(null);
      } else if (st.activeTab !== 'home') {
        setActiveTab('home');
      } else {
        CapApp.exitApp();
      }
    });
    return () => {
      handlePromise.then((h) => h.remove()).catch(() => {});
    };
  }, []);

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
  const riwDownloadedMapRef = useRef<Record<string, Set<number>>>({});
  const [downloadedCounts, setDownloadedCounts] = useState<Record<string, number>>({});
  const [riwDownloadedCounts, setRiwDownloadedCounts] = useState<Record<string, number>>({});
  const [dlJob, setDlJob] = useState<DownloadJob | null>(null);
  const dlJobRef = useRef<DownloadJob | null>(null);

  const refreshDownloadedCounts = useCallback(() => {
    const counts: Record<string, number> = {};
    for (const r of RECITERS) {
      counts[r.id] = downloadedMapRef.current[r.id]?.size || 0;
    }
    setDownloadedCounts(counts);

    const rCounts: Record<string, number> = {};
    for (const rw of RIWAYAT) {
      for (const rec of rw.reciters) {
        rCounts[rec.id] = riwDownloadedMapRef.current[rec.id]?.size || 0;
      }
    }
    setRiwDownloadedCounts(rCounts);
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

  const loadRiwayahDownloads = useCallback(
    async (riwRecId: string): Promise<Set<number>> => {
      if (riwDownloadedMapRef.current[riwRecId]) return riwDownloadedMapRef.current[riwRecId];
      const prefix = `riw:${riwRecId}:s:`;
      const ks = await DB.keys('audio', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
      const set = new Set<number>(ks.map((k) => Number(String(k).slice(prefix.length))));
      riwDownloadedMapRef.current[riwRecId] = set;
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

  // Audio Player Engine (Dual-Deck Gapless + Continuous Surah Studio Streaming)
  const decksRef = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const activeDeckIdxRef = useRef<0 | 1>(0);
  const deckObjUrlsRef = useRef<[string | null, string | null]>([null, null]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preparedNextRef = useRef<{
    tk: number;
    ayah: number;
    surah?: number;
    rid: string;
    objUrl: string | null;
    local: boolean;
    ready: boolean;
  } | null>(null);
  const [playingAyah, setPlayingAyah] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const playerStateRef = useRef({
    cur: 0,
    start: 0,
    end: 0,
    rep: 0,
    tk: 0,
    local: false,
    ready: false,
    counted: false,
    sleepTimer: undefined as number | undefined,
    riwayahSurah: 0,
    riwayahReciterKey: '',
    riwayahReciterObj: null as RiwayahReciter | null,
    timings: [] as AyahTiming[],
    timingsScaled: false,
    stopAtMs: 0,
    fallbackEveryAyah: false,
  });

  const quranRef = useRef<BuiltQuran | null>(null);
  quranRef.current = quran;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const manualSeekUntilRef = useRef<number>(0);

  const surahEnd = (s: number) => {
    const q = quranRef.current;
    if (!q) return 6236;
    const x = q.surahs[s - 1];
    return x.start + x.count - 1;
  };

  const assignDeckSrc = useCallback((idx: 0 | 1, src: string, objUrl: string | null, preload = false) => {
    const deck = decksRef.current[idx];
    if (!deck) return;
    if (deckObjUrlsRef.current[idx] && deckObjUrlsRef.current[idx] !== objUrl) {
      URL.revokeObjectURL(deckObjUrlsRef.current[idx]!);
    }
    deckObjUrlsRef.current[idx] = objUrl;
    deck.preload = 'auto';
    deck.src = src;
    deck.defaultPlaybackRate = settingsRef.current.rate;
    deck.playbackRate = settingsRef.current.rate;
    if (preload) {
      try {
        deck.load();
      } catch {
        // ignore load error
      }
    }
  }, []);

  const clearDeck = useCallback((idx: 0 | 1) => {
    const deck = decksRef.current[idx];
    if (deck) {
      deck.pause();
      deck.removeAttribute('src');
    }
    if (deckObjUrlsRef.current[idx]) {
      URL.revokeObjectURL(deckObjUrlsRef.current[idx]!);
      deckObjUrlsRef.current[idx] = null;
    }
  }, []);

  const preloadNextAyah = useCallback(
    async (currentAyah: number, tkSnapshot: number) => {
      const q = quranRef.current;
      const st = playerStateRef.current;
      const s = settingsRef.current;
      if (!q || st.riwayahSurah > 0 || tkSnapshot !== st.tk) return;

      let nextN = 0;
      if (currentAyah < st.end) {
        nextN = currentAyah + 1;
      } else if (s.next && currentAyah < 6236) {
        nextN = currentAyah + 1;
      } else if (s.loop && st.start > 0) {
        nextN = st.start;
      }
      if (!nextN || nextN === currentAyah) return;

      const rid = s.reciter;
      const standbyIdx = (1 - activeDeckIdxRef.current) as 0 | 1;
      const standby = decksRef.current[standbyIdx];
      if (!standby) return;

      let blob: Blob | undefined;
      try {
        blob = await DB.get<Blob>('audio', `${rid}:${nextN}`);
      } catch {
        blob = undefined;
      }
      if (tkSnapshot !== st.tk || st.riwayahSurah > 0) return;

      let url = '';
      let objUrl: string | null = null;
      let local = false;
      if (blob) {
        objUrl = URL.createObjectURL(blob);
        url = objUrl;
        local = true;
      } else if (navigator.onLine) {
        const nextObj = q.ayahs[nextN - 1];
        const eaUrls = nextObj ? ayahDownloadUrls(rid, nextObj.s, nextObj.a, s.quality, true) : [];
        const br = BRS[brmemRef.current[rid] || 0];
        url = eaUrls[0] || netAudioUrl(rid, nextN, br);
      } else {
        return;
      }

      preparedNextRef.current = {
        tk: tkSnapshot,
        ayah: nextN,
        rid,
        objUrl,
        local,
        ready: false,
      };
      assignDeckSrc(standbyIdx, url, objUrl, true);
    },
    [assignDeckSrc]
  );

  const preloadNextSurah = useCallback(
    async (currentSurah: number, rec: RiwayahReciter, tkSnapshot: number) => {
      const q = quranRef.current;
      const st = playerStateRef.current;
      const s = settingsRef.current;
      if (!q || !s.next || currentSurah >= 114 || tkSnapshot !== st.tk) return;
      const nextSurah = currentSurah + 1;
      if (preparedNextRef.current?.tk === tkSnapshot && preparedNextRef.current?.surah === nextSurah) {
        return;
      }
      const nextStartAyah = q.surahs[nextSurah - 1]?.start;
      if (!nextStartAyah) return;
      const standbyIdx = (1 - activeDeckIdxRef.current) as 0 | 1;
      const standby = decksRef.current[standbyIdx];
      if (!standby) return;

      let blob: Blob | undefined;
      try {
        blob = await DB.get<Blob>('audio', `riw:${rec.id}:s:${nextSurah}`);
      } catch {
        blob = undefined;
      }
      if (tkSnapshot !== st.tk) return;

      let url = '';
      let objUrl: string | null = null;
      let local = false;
      if (blob) {
        objUrl = URL.createObjectURL(blob);
        url = objUrl;
        local = true;
      } else if (navigator.onLine) {
        url = surahMp3Url(rec.server, nextSurah);
      } else {
        return;
      }

      preparedNextRef.current = {
        tk: tkSnapshot,
        ayah: nextStartAyah,
        surah: nextSurah,
        rid: rec.id,
        objUrl,
        local,
        ready: false,
      };
      assignDeckSrc(standbyIdx, url, objUrl, true);
    },
    [assignDeckSrc]
  );

  const playRiwayahAyah = useCallback(
    async (
      n: number,
      singleAyahOnly = false,
      overrideReciter?: RiwayahReciter | null,
      allowPerAyahFallback = false
    ) => {
      const a = audioRef.current;
      const q = quranRef.current;
      if (!a || !q) return;
      const y = q.ayahs[n - 1];
      if (!y) return;
      const sObj = q.surahs[y.s - 1];
      const rw = riwayahOf(settingsRef.current.riwayah);
      const rec =
        overrideReciter ||
        resolvePlayableRiwayahReciter(
          settingsRef.current.riwayah,
          settingsRef.current.riwayahReciterId,
          y.s
        ).rec;
      const st = playerStateRef.current;
      const tk = ++st.tk;
      const tracingOn = settingsRef.current.ayahTracing !== false;

      // Clear standby deck when entering/updating continuous stream mode
      preparedNextRef.current = null;
      clearDeck((1 - activeDeckIdxRef.current) as 0 | 1);

      st.cur = n;
      st.counted = false;
      st.fallbackEveryAyah = allowPerAyahFallback;
      if (!singleAyahOnly) st.stopAtMs = 0;
      manualSeekUntilRef.current = Date.now() + 1200;
      setPlayingAyah(n);
      setLastRead({ n });
      LS.set('nq.last', { n });
      setReaderPage(y.p);
      setHighlightAyah(tracingOn ? n : null);

      const needNewAudio =
        st.riwayahSurah !== y.s ||
        st.riwayahReciterKey !== rec.id ||
        !a.getAttribute('src');
      const needSeekAfterLoad = y.a > 1 || singleAyahOnly;

      const seekToAyahWith = (timings: AyahTiming[], isScaledReference: boolean) => {
        manualSeekUntilRef.current = Date.now() + 900;
        if (y.a === 1 && !singleAyahOnly) {
          a.currentTime = 0;
          st.stopAtMs = 0;
          return 0;
        }
        if (!timings.length) {
          const frac = (y.a - 1) / Math.max(1, sObj.count);
          const target = Number.isFinite(a.duration) && a.duration > 0 ? frac * a.duration : 0;
          if (target > 0) a.currentTime = target;
          st.stopAtMs = 0;
          return target;
        }
        const entry = timings.find((t) => t.ayah === y.a);
        const refMax = timings[timings.length - 1]?.end_time || 1;
        const scale =
          isScaledReference && Number.isFinite(a.duration) && a.duration > 0
            ? (a.duration * 1000) / refMax
            : 1;
        if (entry) {
          const target = Math.max(0, (entry.start_time * scale) / 1000);
          a.currentTime = target;
          st.stopAtMs = singleAyahOnly ? entry.end_time * scale : 0;
          return target;
        }
        st.stopAtMs = 0;
        return 0;
      };

      if (!needNewAudio) {
        if (!st.timings.length && (tracingOn || needSeekAfterLoad)) {
          const { timings, isScaledReference } = await fetchSurahTimings(
            rec.timingReadId,
            y.s,
            sObj.count,
            settingsRef.current.riwayah
          );
          if (tk !== st.tk) return;
          st.timings = timings;
          st.timingsScaled = isScaledReference;
        }
        seekToAyahWith(st.timings, st.timingsScaled);
        a.playbackRate = settingsRef.current.rate;
        a.play().catch(() => {});
        return;
      }

      st.riwayahSurah = y.s;
      st.riwayahReciterKey = rec.id;
      st.riwayahReciterObj = rec;
      st.timings = [];
      st.ready = false;

      // Start timings fetch in parallel so Surah Ayah 1 playback starts with 0ms API wait
      const timingsPromise =
        tracingOn || needSeekAfterLoad
          ? fetchSurahTimings(rec.timingReadId, y.s, sObj.count, settingsRef.current.riwayah)
              .then((res) => {
                if (tk === st.tk) {
                  st.timings = res.timings;
                  st.timingsScaled = res.isScaledReference;
                }
                return res;
              })
              .catch(() => ({ timings: [] as AyahTiming[], isScaledReference: false }))
          : Promise.resolve({ timings: [] as AyahTiming[], isScaledReference: false });

      const blobPromise = DB.get<Blob>('audio', `riw:${rec.id}:s:${y.s}`).catch(() => undefined);

      const [blob, timingRes] = needSeekAfterLoad
        ? await Promise.all([blobPromise, timingsPromise])
        : [await blobPromise, { timings: [] as AyahTiming[], isScaledReference: false }];

      if (tk !== st.tk) return;

      let url = '';
      let objUrl: string | null = null;
      if (blob) {
        objUrl = URL.createObjectURL(blob);
        url = objUrl;
        st.local = true;
      } else {
        if (!navigator.onLine) {
          showToast(tt(settingsRef.current.lang, 'no_net_verse'));
          a.pause();
          return;
        }
        url = surahMp3Url(rec.server, y.s);
        st.local = false;
      }

      assignDeckSrc(activeDeckIdxRef.current, url, objUrl, false);
      if (needSeekAfterLoad) {
        const onCanPlay = () => {
          a.removeEventListener('canplay', onCanPlay);
          if (tk !== st.tk) return;
          const target = seekToAyahWith(timingRes.timings, timingRes.isScaledReference);
          const finishPlay = () => {
            if (tk !== st.tk) return;
            a.play().catch((err) => {
              if (err?.name === 'NotAllowedError') setIsPlaying(false);
            });
          };
          if (target > 0.25 && Math.abs(a.currentTime - target) > 0.25) {
            const onSeeked = () => {
              a.removeEventListener('seeked', onSeeked);
              finishPlay();
            };
            a.addEventListener('seeked', onSeeked);
            window.setTimeout(() => {
              a.removeEventListener('seeked', onSeeked);
              finishPlay();
            }, 500);
          } else {
            finishPlay();
          }
        };
        a.addEventListener('canplay', onCanPlay);
      } else {
        st.stopAtMs = 0;
        a.play().catch((err) => {
          if (err?.name === 'NotAllowedError') setIsPlaying(false);
        });
      }

      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${settingsRef.current.lang === 'ar' ? sObj.name : sObj.en} · ${rw.ar}`,
          artist: settingsRef.current.lang === 'ar' ? rec.ar : rec.en,
          album: tt(settingsRef.current.lang, 'app_title'),
        });
      }
    },
    [assignDeckSrc, clearDeck, showToast]
  );

  const playN = useCallback(
    async (n: number, opts?: { forcePerAyah?: boolean }) => {
      const q = quranRef.current;
      const st = playerStateRef.current;
      const s = settingsRef.current;
      const useRiwayahEngineForHafs =
        s.riwayah === 'hafs' &&
        !!s.riwayahReciterId &&
        s.riwayahReciterId !== 'hafs.alafasy';
      if (s.riwayah !== 'hafs' || useRiwayahEngineForHafs) {
        await playRiwayahAyah(n, st.start === st.end && st.start === n);
        return;
      }

      const singleAyahOnly = st.start > 0 && st.start === st.end && st.start === n;
      const rid = s.reciter;
      const contRec = !opts?.forcePerAyah ? getContinuousHafsReciter(rid) : null;
      const hasLocalAyah = !!downloadedMapRef.current[rid]?.has(n);
      const tracingOn = s.ayahTracing !== false;
      if (
        navigator.onLine &&
        contRec &&
        s.repeat === 1 &&
        !s.loop &&
        !singleAyahOnly &&
        (!hasLocalAyah || !tracingOn)
      ) {
        await playRiwayahAyah(n, false, contRec, true);
        return;
      }

      const a = audioRef.current;
      if (!a || !q) return;
      st.riwayahSurah = 0;
      st.riwayahReciterKey = '';
      st.riwayahReciterObj = null;
      st.timings = [];
      st.stopAtMs = 0;
      st.fallbackEveryAyah = false;
      const tk = ++st.tk;
      st.cur = n;
      st.counted = false;
      st.ready = false;
      preparedNextRef.current = null;
      setPlayingAyah(n);
      setLastRead({ n });
      LS.set('nq.last', { n });

      const y = q.ayahs[n - 1];
      if (y) {
        setReaderPage(y.p);
        setHighlightAyah(tracingOn ? n : null);
      }

      let blob: Blob | undefined;
      try {
        blob = await DB.get<Blob>('audio', `${rid}:${n}`);
      } catch {
        blob = undefined;
      }
      if (tk !== st.tk) return;

      let url = '';
      let objUrl: string | null = null;
      if (blob) {
        objUrl = URL.createObjectURL(blob);
        url = objUrl;
        st.local = true;
      } else {
        if (!navigator.onLine) {
          showToast(tt(settingsRef.current.lang, 'no_net_verse'));
          a.pause();
          return;
        }
        const eaUrls = y ? ayahDownloadUrls(rid, y.s, y.a, s.quality, false) : [];
        const br = BRS[brmemRef.current[rid] || 0];
        url = eaUrls[0] || netAudioUrl(rid, n, br);
        st.local = false;
      }

      assignDeckSrc(activeDeckIdxRef.current, url, objUrl, false);
      a.play().catch((err) => {
        if (err?.name === 'NotAllowedError') setIsPlaying(false);
      });

      if ('mediaSession' in navigator && y) {
        const sur = q.surahs[y.s - 1];
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${settingsRef.current.lang === 'ar' ? sur.name : sur.en} · ${y.a}`,
          artist: settingsRef.current.lang === 'ar' ? recOf(rid).ar : recOf(rid).en,
          album: tt(settingsRef.current.lang, 'app_title'),
        });
      }

      // Immediately pre-load next ayah into standby deck for zero-gap transitions
      preloadNextAyah(n, tk);
    },
    [assignDeckSrc, playRiwayahAyah, preloadNextAyah, showToast]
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
    const d0 = new Audio();
    const d1 = new Audio();
    d0.preload = 'auto';
    d1.preload = 'auto';
    decksRef.current = [d0, d1];
    activeDeckIdxRef.current = 0;
    audioRef.current = d0;

    const advanceToPreparedNext = (): boolean => {
      const st = playerStateRef.current;
      const s = settingsRef.current;
      const q = quranRef.current;
      const prep = preparedNextRef.current;
      if (!q || !prep || st.riwayahSurah > 0 || s.repeat !== 1) return false;
      if (prep.tk !== st.tk || prep.rid !== s.reciter) return false;

      let nextN = 0;
      let nextEnd = st.end;
      let nextStart = st.start;
      if (st.cur < st.end) {
        nextN = st.cur + 1;
      } else if (s.loop && st.start > 0) {
        nextN = st.start;
      } else if (s.next && st.cur > 0 && st.cur < 6236) {
        const sno = q.ayahs[st.cur - 1]?.s || 1;
        if (sno < 114) {
          nextN = st.cur + 1;
          nextStart = nextN;
          nextEnd = surahEnd(sno + 1);
        }
      }
      if (!nextN || prep.ayah !== nextN) return false;

      const curIdx = activeDeckIdxRef.current;
      const nextIdx = (1 - curIdx) as 0 | 1;
      const curDeck = decksRef.current[curIdx];
      const nextDeck = decksRef.current[nextIdx];
      if (!nextDeck || !nextDeck.getAttribute('src')) return false;

      // Synchronously switch active deck BEFORE pausing old deck so onPause ignores old deck
      activeDeckIdxRef.current = nextIdx;
      audioRef.current = nextDeck;
      if (curDeck && !curDeck.paused) {
        curDeck.pause();
        curDeck.currentTime = 0;
      }

      st.start = nextStart;
      st.end = nextEnd;
      st.cur = nextN;
      st.rep = 0;
      st.counted = false;
      st.local = prep.local;
      st.ready = nextDeck.readyState >= 2;
      preparedNextRef.current = null;

      nextDeck.defaultPlaybackRate = s.rate;
      nextDeck.playbackRate = s.rate;
      nextDeck.play().catch((err) => {
        if (err?.name === 'NotAllowedError') setIsPlaying(false);
      });

      setPlayingAyah(nextN);
      setLastRead({ n: nextN });
      LS.set('nq.last', { n: nextN });
      const y = q.ayahs[nextN - 1];
      const tracingOn = s.ayahTracing !== false;
      if (y) {
        if (tracingOn) {
          setReaderPage(y.p);
          setHighlightAyah(nextN);
        } else {
          setHighlightAyah(null);
        }
        if ('mediaSession' in navigator) {
          const sur = q.surahs[y.s - 1];
          navigator.mediaSession.metadata = new MediaMetadata({
            title: `${s.lang === 'ar' ? sur.name : sur.en} · ${y.a}`,
            artist: s.lang === 'ar' ? recOf(s.reciter).ar : recOf(s.reciter).en,
            album: tt(s.lang, 'app_title'),
          });
        }
      }

      preloadNextAyah(nextN, st.tk);
      return true;
    };

    const advanceToPreloadedSurah = (): boolean => {
      const st = playerStateRef.current;
      const s = settingsRef.current;
      const q = quranRef.current;
      const prep = preparedNextRef.current;
      if (!q || !prep || !prep.surah || prep.tk !== st.tk || !st.riwayahSurah) return false;

      const curIdx = activeDeckIdxRef.current;
      const nextIdx = (1 - curIdx) as 0 | 1;
      const curDeck = decksRef.current[curIdx];
      const nextDeck = decksRef.current[nextIdx];
      if (!nextDeck || !nextDeck.getAttribute('src')) return false;

      const nextSurah = prep.surah;
      const sObj = q.surahs[nextSurah - 1];
      const nextAyah = sObj?.start || prep.ayah;
      const rec = st.riwayahReciterObj;
      const rw = riwayahOf(s.riwayah);

      activeDeckIdxRef.current = nextIdx;
      audioRef.current = nextDeck;
      if (curDeck && !curDeck.paused) {
        curDeck.pause();
        curDeck.currentTime = 0;
      }

      st.riwayahSurah = nextSurah;
      st.cur = nextAyah;
      st.start = nextAyah;
      st.end = surahEnd(nextSurah);
      st.rep = 0;
      st.stopAtMs = 0;
      st.counted = false;
      st.local = prep.local;
      st.timings = [];
      st.ready = nextDeck.readyState >= 2;
      preparedNextRef.current = null;

      nextDeck.defaultPlaybackRate = s.rate;
      nextDeck.playbackRate = s.rate;
      nextDeck.play().catch((err) => {
        if (err?.name === 'NotAllowedError') setIsPlaying(false);
      });

      const tracingOn = s.ayahTracing !== false;
      setPlayingAyah(nextAyah);
      setHighlightAyah(tracingOn ? nextAyah : null);
      setLastRead({ n: nextAyah });
      LS.set('nq.last', { n: nextAyah });
      const y = q.ayahs[nextAyah - 1];
      if (y) setReaderPage(y.p);

      if (tracingOn && rec && sObj) {
        const tkSnap = st.tk;
        fetchSurahTimings(rec.timingReadId, nextSurah, sObj.count, s.riwayah)
          .then((res) => {
            if (tkSnap === st.tk && st.riwayahSurah === nextSurah) {
              st.timings = res.timings;
              st.timingsScaled = res.isScaledReference;
            }
          })
          .catch(() => {});
      }

      if ('mediaSession' in navigator && sObj && rec) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `${s.lang === 'ar' ? sObj.name : sObj.en} · ${rw.ar}`,
          artist: s.lang === 'ar' ? rec.ar : rec.en,
          album: tt(s.lang, 'app_title'),
        });
      }
      return true;
    };

    const makeHandlers = (el: HTMLAudioElement) => {
      const isActive = () => el === decksRef.current[activeDeckIdxRef.current];

      const onPlay = () => {
        if (!isActive()) return;
        setIsPlaying(true);
      };
      const onPause = () => {
        if (!isActive()) return;
        if (!el.ended) setIsPlaying(false);
      };
      const onPlaying = () => {
        if (!isActive()) return;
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
      const onCanPlayStandby = () => {
        if (isActive()) return;
        if (preparedNextRef.current) {
          preparedNextRef.current.ready = true;
        }
      };
      const onEnded = () => {
        if (!isActive()) return;
        const st = playerStateRef.current;
        const s = settingsRef.current;
        if (st.riwayahSurah > 0) {
          if (advanceToPreloadedSurah()) return;
          if (s.next && quranRef.current && st.riwayahSurah < 114) {
            const nextSurahObj = quranRef.current.surahs[st.riwayahSurah];
            if (nextSurahObj) {
              const contRec =
                s.riwayah === 'hafs' && (!s.riwayahReciterId || s.riwayahReciterId === 'hafs.alafasy')
                  ? getContinuousHafsReciter(s.reciter)
                  : null;
              playRiwayahAyah(nextSurahObj.start, false, contRec, !!contRec);
              return;
            }
          }
          st.ready = false;
          setIsPlaying(false);
          return;
        }
        if (s.repeat === 0 || st.rep + 1 < s.repeat) {
          st.rep++;
          el.currentTime = 0;
          el.play().catch(() => {});
          return;
        }
        st.rep = 0;
        if (advanceToPreparedNext()) return;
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
      const syncTracing = () => {
        if (!isActive()) return;
        const st = playerStateRef.current;
        const q = quranRef.current;
        if (!q || el.paused || el.seeking || el.readyState < 2) return;
        const tracingOn = settingsRef.current.ayahTracing !== false;

        // Zero-gap early handoff for preloaded per-ayah playback (trims trailing MP3 silence)
        if (!st.riwayahSurah) {
          const prep = preparedNextRef.current;
          const standby = decksRef.current[1 - activeDeckIdxRef.current];
          const cutTail = tracingOn ? 0.24 : 0.30;
          if (
            settingsRef.current.repeat === 1 &&
            prep &&
            prep.tk === st.tk &&
            standby &&
            standby.readyState >= 3 &&
            Number.isFinite(el.duration) &&
            el.duration > 1.0 &&
            el.duration - el.currentTime <= cutTail
          ) {
            advanceToPreparedNext();
          }
          return;
        }

        // Preload next Surah 10s before end so Surah->Surah transition is completely gapless
        if (
          st.riwayahReciterObj &&
          settingsRef.current.next &&
          st.riwayahSurah < 114 &&
          Number.isFinite(el.duration) &&
          el.duration > 2 &&
          el.duration - el.currentTime <= 10
        ) {
          preloadNextSurah(st.riwayahSurah, st.riwayahReciterObj, st.tk);
        }

        const ms = el.currentTime * 1000;
        if (st.stopAtMs > 0 && ms >= st.stopAtMs) {
          st.stopAtMs = 0;
          el.pause();
          return;
        }

        // When Ayah Tracing is OFF, recite continuously with zero per-ayah jumps/updates
        if (!tracingOn) return;

        const sObj = q.surahs[st.riwayahSurah - 1];
        if (!sObj) return;
        let activeAyahInSurah = 1;
        if (st.timings.length > 0) {
          const refMax = st.timings[st.timings.length - 1]?.end_time || 1;
          const scale =
            st.timingsScaled && Number.isFinite(el.duration) && el.duration > 0
              ? (el.duration * 1000) / refMax
              : 1;
          if (ms < st.timings[0].start_time * scale) {
            activeAyahInSurah = st.timings[0].ayah;
          } else {
            const found = st.timings.find(
              (t) => ms >= t.start_time * scale && ms < t.end_time * scale
            );
            if (found) activeAyahInSurah = found.ayah;
            else {
              for (let k = st.timings.length - 1; k >= 0; k--) {
                if (ms >= st.timings[k].start_time * scale) {
                  activeAyahInSurah = st.timings[k].ayah;
                  break;
                }
              }
            }
          }
        } else if (Number.isFinite(el.duration) && el.duration > 0) {
          activeAyahInSurah = Math.min(
            sObj.count,
            Math.max(1, Math.floor((el.currentTime / el.duration) * sObj.count) + 1)
          );
        }
        const globalAyah = sObj.start + activeAyahInSurah - 1;
        if (Date.now() < manualSeekUntilRef.current && globalAyah < st.cur) {
          return;
        }
        if (globalAyah !== st.cur && globalAyah >= 1 && globalAyah <= 6236) {
          st.cur = globalAyah;
          setPlayingAyah(globalAyah);
          setHighlightAyah(globalAyah);
          setLastRead({ n: globalAyah });
          LS.set('nq.last', { n: globalAyah });
          const ayObj = q.ayahs[globalAyah - 1];
          if (ayObj) {
            setReaderPage(ayObj.p);
          }
        }
      };
      const onError = () => {
        if (!isActive()) return;
        const st = playerStateRef.current;
        if (st.riwayahSurah > 0) {
          if (st.fallbackEveryAyah && st.cur > 0) {
            st.fallbackEveryAyah = false;
            playN(st.cur, { forcePerAyah: true });
            return;
          }
          showToast(tt(settingsRef.current.lang, 'audio_not_found'));
          el.pause();
          return;
        }
        if (st.local || !el.getAttribute('src')) {
          return;
        }
        const rid = settingsRef.current.reciter;
        brmemRef.current[rid] = (brmemRef.current[rid] || 0) + 1;
        if (brmemRef.current[rid] >= BRS.length) {
          brmemRef.current[rid] = 0;
          showToast(tt(settingsRef.current.lang, 'audio_not_found'));
          el.pause();
          return;
        }
        el.src = netAudioUrl(rid, st.cur, BRS[brmemRef.current[rid]]);
        el.play().catch(() => {});
      };

      el.addEventListener('play', onPlay);
      el.addEventListener('pause', onPause);
      el.addEventListener('playing', onPlaying);
      el.addEventListener('canplaythrough', onCanPlayStandby);
      el.addEventListener('ended', onEnded);
      el.addEventListener('timeupdate', syncTracing);
      el.addEventListener('seeked', syncTracing);
      el.addEventListener('error', onError);

      return () => {
        el.pause();
        el.removeEventListener('play', onPlay);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('playing', onPlaying);
        el.removeEventListener('canplaythrough', onCanPlayStandby);
        el.removeEventListener('ended', onEnded);
        el.removeEventListener('timeupdate', syncTracing);
        el.removeEventListener('seeked', syncTracing);
        el.removeEventListener('error', onError);
      };
    };

    const clean0 = makeHandlers(d0);
    const clean1 = makeHandlers(d1);

    const traceTicker = window.setInterval(() => {
      const active = decksRef.current[activeDeckIdxRef.current];
      if (!active || active.paused) return;
      active.dispatchEvent(new Event('timeupdate'));
    }, 85);

    return () => {
      window.clearInterval(traceTicker);
      clean0();
      clean1();
      clearDeck(0);
      clearDeck(1);
    };
  }, [clearDeck, markRead, playN, playRiwayahAyah, preloadNextAyah, preloadNextSurah, showToast]);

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
    const st = playerStateRef.current;
    ++st.tk;
    preparedNextRef.current = null;
    clearDeck(0);
    clearDeck(1);
    st.cur = 0;
    st.ready = false;
    st.riwayahSurah = 0;
    st.riwayahReciterKey = '';
    st.timings = [];
    st.stopAtMs = 0;
    st.fallbackEveryAyah = false;
    setPlayingAyah(0);
    setHighlightAyah(null);
    setIsPlaying(false);
  }, [clearDeck]);

  // Boot sequence (Database + Quran text + 3s Splash)
  const boot = useCallback(async () => {
    const t0 = Date.now();
    setSplashMsg(tt(settingsRef.current.lang, 'preparing'));
    setSplashBusy(true);
    setSplashRetry(false);
    if ('serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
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

      await Promise.all([
        ...RECITERS.map((r) => loadReciterDownloads(r.id)),
        ...RIWAYAT.flatMap((rw) => rw.reciters.map((rec) => loadRiwayahDownloads(rec.id))),
      ]);

      // Load cached Tajweed + active Riwayah text (and update in background if online)
      DB.get<string[]>('kv', 'tajweed.v1').then((tArr) => {
        if (tArr && tArr.length === 6236) setTajweedTexts(tArr);
        else fetchAndCacheTajweedTexts().then((fresh) => fresh && setTajweedTexts(fresh));
      });
      if (settingsRef.current.riwayah !== 'hafs') {
        fetchRiwayahTexts(settingsRef.current.riwayah).then((arr) => arr && setRiwayahTexts(arr));
      }

      const remaining = Math.max(0, 1000 - (Date.now() - t0));
      await sleep(remaining);

      setSplashExiting(true);
      setTimeout(() => {
        setSplashVisible(false);
        setSplashExiting(false);
        // Idle background pre-cache for instant Shatibiyyah & Nahwu opening
        if (navigator.onLine) {
          window.setTimeout(() => {
            fetchAndCacheShatibiyyah().catch(() => {});
            ensureQuranMorphology().catch(() => {});
          }, 800);
        }
      }, 650);
    } catch (e: any) {
      setSplashBusy(false);
      setSplashRetry(true);
      setSplashMsg(
        e?.message === 'offline'
          ? tt(settingsRef.current.lang, 'dl_quran_offline')
          : tt(settingsRef.current.lang, 'dl_quran_err')
      );
    }
  }, [loadReciterDownloads, loadRiwayahDownloads]);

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
      settingsRef.current = { ...settingsRef.current, ...patch };
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        LS.set('nq.s', next);
        if (patch.rate && audioRef.current) {
          audioRef.current.playbackRate = patch.rate;
          audioRef.current.defaultPlaybackRate = patch.rate;
        }
        return next;
      });

      if (patch.ayahTracing !== undefined) {
        const st = playerStateRef.current;
        if (!patch.ayahTracing) {
          setHighlightAyah(null);
          showToast(tt(settingsRef.current.lang, 'ayah_tracing_off'));
          // If currently mid-recitation on per-ayah tracks while continuous studio stream is available online, seamlessly hand off to continuous Surah mode
          if (!st.riwayahSurah && st.cur > 0 && isPlaying && navigator.onLine) {
            const s = settingsRef.current;
            const contRec = getContinuousHafsReciter(s.reciter);
            if (contRec && s.repeat === 1 && !s.loop) {
              setTimeout(() => playN(st.cur), 20);
            }
          }
        } else {
          showToast(tt(settingsRef.current.lang, 'ayah_tracing_on'));
          if (st.riwayahSurah > 0 && quranRef.current) {
            const rec = st.riwayahReciterObj;
            const sObj = quranRef.current.surahs[st.riwayahSurah - 1];
            if (!st.timings.length && rec && sObj) {
              const tkSnap = st.tk;
              fetchSurahTimings(rec.timingReadId, st.riwayahSurah, sObj.count, settingsRef.current.riwayah)
                .then((res) => {
                  if (tkSnap === st.tk) {
                    st.timings = res.timings;
                    st.timingsScaled = res.isScaledReference;
                    audioRef.current?.dispatchEvent(new Event('timeupdate'));
                  }
                })
                .catch(() => {});
            } else {
              audioRef.current?.dispatchEvent(new Event('timeupdate'));
            }
          } else if (st.cur > 0 && isPlaying) {
            setHighlightAyah(st.cur);
          }
        }
      }

      if (patch.reciter || patch.riwayahReciterId) {
        const st = playerStateRef.current;
        const resumeAyah = st.cur;
        ++st.tk;
        preparedNextRef.current = null;
        clearDeck(0);
        clearDeck(1);
        st.ready = false;
        st.riwayahSurah = 0;
        st.riwayahReciterKey = '';
        st.riwayahReciterObj = null;
        st.stopAtMs = 0;
        st.fallbackEveryAyah = false;
        if (resumeAyah > 0 && isPlaying) {
          setTimeout(() => playN(resumeAyah), 50);
        } else {
          setIsPlaying(false);
        }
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

  const fetchAyahBlobFast = async (
    rid: string,
    n: number,
    quality: 'low' | 'high',
    preferMirror: boolean
  ): Promise<Blob> => {
    const q = quranRef.current;
    const ay = q?.ayahs[n - 1];
    if (!ay) throw new Error('Ayah index missing');

    const primaryUrls = ayahDownloadUrls(rid, ay.s, ay.a, quality, preferMirror);
    const altQuality = quality === 'high' ? 'low' : 'high';
    const fallbackUrls = ayahDownloadUrls(rid, ay.s, ay.a, altQuality, preferMirror);
    const candidates = Array.from(new Set([...primaryUrls, ...fallbackUrls]));
    if (!candidates.length) throw new Error('No audio endpoints');

    let lastErr: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      for (const url of candidates) {
        try {
          const r = await fetch(url);
          if (!r.ok) {
            lastErr = new Error(`HTTP ${r.status}`);
            continue;
          }
          return await r.blob();
        } catch (err) {
          lastErr = err;
        }
      }
      await sleep(220 * (attempt + 1));
    }
    throw lastErr || new Error('Network error');
  };

  // High-speed 24-worker Dual-CDN Audio Download Engine with Batched IndexedDB Writes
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

      const quality = settingsRef.current.quality;
      if (!ayahDownloadUrls(rid, 1, 1, quality).length) {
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
      let lastUiTs = 0;
      let pendingBatch: Array<{ key: IDBValidKey; val: Blob; ayahNum: number }> = [];
      let flushing = Promise.resolve();

      const syncUi = (force = false) => {
        const now = Date.now();
        if (force || now - lastUiTs >= 150) {
          lastUiTs = now;
          setDlJob({ ...job });
          refreshDownloadedCounts();
        }
      };

      const flushBatch = async (force = false) => {
        if (!pendingBatch.length || (!force && pendingBatch.length < 32)) return;
        const batch = pendingBatch.splice(0, pendingBatch.length);
        try {
          await DB.setMany(
            'audio',
            batch.map(({ key, val }) => ({ key, val }))
          );
          for (const item of batch) {
            have.add(item.ayahNum);
          }
          job.done += batch.length;
          syncUi(force);
        } catch (e: any) {
          if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
            job.err = 'quota';
            job.cancel = true;
            return;
          }
          // Retry individually if single batch transaction aborted
          for (const item of batch) {
            try {
              await DB.set('audio', item.key, item.val);
              have.add(item.ayahNum);
              job.done++;
            } catch (inner: any) {
              if (inner?.name === 'QuotaExceededError' || /quota/i.test(inner?.message || '')) {
                job.err = 'quota';
                job.cancel = true;
                break;
              }
              job.failed++;
            }
          }
          syncUi(true);
        }
      };

      const queueBlob = async (ayahNum: number, blob: Blob) => {
        pendingBatch.push({ key: `${rid}:${ayahNum}`, val: blob, ayahNum });
        if (pendingBatch.length >= 32) {
          flushing = flushing.then(() => flushBatch(false));
          await flushing;
        }
      };

      const CONCURRENCY = Math.min(24, Math.max(4, todo.length));
      const worker = async (workerId: number) => {
        while (!job.cancel) {
          const n = todo[idx++];
          if (n === undefined) break;
          try {
            const blob = await fetchAyahBlobFast(rid, n, quality, (n + workerId) % 2 === 0);
            if (job.cancel) break;
            await queueBlob(n, blob);
          } catch (e: any) {
            if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
              job.err = 'quota';
              job.cancel = true;
              break;
            }
            const fails = ++job.failed;
            if ((job.done === 0 && fails >= 6) || fails > 30) {
              job.err = 'net';
              job.cancel = true;
            }
          }
        }
      };

      await Promise.all(Array.from({ length: CONCURRENCY }, (_, wIdx) => worker(wIdx)));
      await flushing;
      await flushBatch(true);

      dlJobRef.current = null;
      setDlJob(null);
      refreshDownloadedCounts();

      if (job.err === 'quota') showToast(tt(settingsRef.current.lang, 'quota_full'));
      else if (job.err === 'net') {
        showToast(
          tt(settingsRef.current.lang, job.done === 0 ? 'audio_server_err' : 'dl_net_lost')
        );
      } else if (job.cancel) showToast(tt(settingsRef.current.lang, 'dl_stopped'));
      else showToast(tt(settingsRef.current.lang, 'dl_done') + label);
    },
    [loadReciterDownloads, refreshDownloadedCounts, showToast]
  );

  const startRiwayahDownload = useCallback(
    async (riwayahId: RiwayahId, reciterId: string, surahsList?: number[]) => {
      if (dlJobRef.current) {
        showToast(tt(settingsRef.current.lang, 'dl_running'));
        return;
      }
      if (!navigator.onLine) {
        showToast(tt(settingsRef.current.lang, 'no_internet'));
        return;
      }
      const rw = riwayahOf(riwayahId);
      const rec = riwayahReciterOf(riwayahId, reciterId);
      const allNums = surahsList || Array.from({ length: 114 }, (_, i) => i + 1);
      const have = await loadRiwayahDownloads(rec.id);
      const todo = allNums.filter((s) => !have.has(s));
      if (!todo.length) {
        showToast(tt(settingsRef.current.lang, 'already_dl'));
        return;
      }

      const label = `${rw.ar} · ${rec.ar}`;
      const job: DownloadJob = {
        rid: `riw:${rec.id}`,
        label,
        total: allNums.length,
        done: allNums.length - todo.length,
        cancel: false,
        err: null,
        failed: 0,
      };
      dlJobRef.current = job;
      setDlJob({ ...job });

      let idx = 0;
      const worker = async () => {
        while (!job.cancel) {
          const sno = todo[idx++];
          if (sno === undefined) break;
          let ok = false;
          const sObj = quranRef.current?.surahs[sno - 1];
          if (sObj) {
            fetchSurahTimings(rec.timingReadId, sno, sObj.count, riwayahId).catch(() => {});
          }
          for (let attempt = 0; attempt < 3 && !job.cancel; attempt++) {
            try {
              const r = await fetch(surahMp3Url(rec.server, sno));
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              const blob = await r.blob();
              await DB.set('audio', `riw:${rec.id}:s:${sno}`, blob);
              have.add(sno);
              job.done++;
              setDlJob({ ...job });
              refreshDownloadedCounts();
              ok = true;
              break;
            } catch (e: any) {
              if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
                job.err = 'quota';
                job.cancel = true;
                break;
              }
              await sleep(250 * (attempt + 1));
            }
          }
          if (!ok && !job.cancel) {
            if (++job.failed > 10) {
              job.err = 'net';
              job.cancel = true;
            }
          }
        }
      };

      const concurrency = Math.min(12, Math.max(2, todo.length));
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      dlJobRef.current = null;
      setDlJob(null);
      refreshDownloadedCounts();

      if (job.err === 'quota') showToast(tt(settingsRef.current.lang, 'quota_full'));
      else if (job.err === 'net') showToast(tt(settingsRef.current.lang, 'dl_net_lost'));
      else if (job.cancel) showToast(tt(settingsRef.current.lang, 'dl_stopped'));
      else showToast(tt(settingsRef.current.lang, 'dl_done') + label);
    },
    [loadRiwayahDownloads, refreshDownloadedCounts, showToast]
  );

  const downloadEverythingOffline = useCallback(async () => {
    if (dlJobRef.current) {
      showToast(tt(settingsRef.current.lang, 'dl_running'));
      return;
    }
    if (!navigator.onLine) {
      showToast(tt(settingsRef.current.lang, 'no_internet'));
      return;
    }

    // Build deduplicated Riwayat audio servers + Hafs reciters + scholarly packs
    const seenRecIds = new Set<string>();
    const riwayahTasks: Array<{
      riwayahId: RiwayahId;
      recId: string;
      server: string;
      timingReadId?: number;
      surahs: number[];
    }> = [];
    for (const rw of RIWAYAT) {
      for (const rec of rw.reciters) {
        if (seenRecIds.has(rec.id)) continue;
        seenRecIds.add(rec.id);
        riwayahTasks.push({
          riwayahId: rw.id,
          recId: rec.id,
          server: rec.server,
          timingReadId: rec.timingReadId,
          surahs: rec.partialSurahs || Array.from({ length: 114 }, (_, i) => i + 1),
        });
      }
    }

    const totalRiwSurahs = riwayahTasks.reduce((sum, t) => sum + t.surahs.length, 0);
    const totalHafsAyahs = RECITERS.length * 6236;
    const scholarlyUnits = 10; // Tajweed, Shatibiyyah, Nahwu, 3x translations, Riwayah texts

    const label =
      settingsRef.current.lang === 'ar'
        ? 'كل القرّاء والروايات والكتب'
        : 'All Reciters, Riwayat & Books';
    const job: DownloadJob = {
      rid: 'all',
      label,
      total: scholarlyUnits + totalRiwSurahs + totalHafsAyahs,
      done: 0,
      cancel: false,
      err: null,
      failed: 0,
    };
    dlJobRef.current = job;
    setDlJob({ ...job });
    let lastBump = 0;
    const bump = (force = false) => {
      const now = Date.now();
      if (force || now - lastBump >= 160) {
        lastBump = now;
        setDlJob({ ...job });
      }
    };

    try {
      // 1. Scholarly Texts in Parallel (Tajweed, Shatibiyyah, Nahwu, 3 Translations, Riwayat Editions)
      const uniqueEditions: RiwayahId[] = [];
      for (const rw of RIWAYAT) {
        if (rw.fawazEdition && !uniqueEditions.includes(rw.id)) {
          uniqueEditions.push(rw.id);
        }
      }
      await Promise.all([
        fetchAndCacheTajweedTexts().catch(() => {}),
        fetchAndCacheShatibiyyah().catch(() => {}),
        ensureQuranMorphology().catch(() => {}),
        ...(quranRef.current
          ? (['ar', 'en', 'ha'] as const).map((tr) =>
              fetchAndStoreTranslation(tr, quranRef.current!.surahs).catch(() => {})
            )
          : []),
        ...uniqueEditions.map((rwId) => fetchRiwayahTexts(rwId).catch(() => {})),
      ]);
      job.done += scholarlyUnits;
      bump(true);

      // 2. All Riwayat Reciters Full Surahs + Timings (12-worker concurrent pool)
      for (const task of riwayahTasks) {
        if (job.cancel) break;
        const have = await loadRiwayahDownloads(task.recId);
        const todoSurahs: number[] = [];
        for (const sno of task.surahs) {
          if (have.has(sno)) job.done++;
          else todoSurahs.push(sno);
        }
        bump(true);

        let sIdx = 0;
        const riwWorker = async () => {
          while (!job.cancel) {
            const sno = todoSurahs[sIdx++];
            if (sno === undefined) break;
            try {
              const sObj = quranRef.current?.surahs[sno - 1];
              if (sObj) {
                fetchSurahTimings(task.timingReadId, sno, sObj.count, task.riwayahId).catch(() => {});
              }
              const r = await fetch(surahMp3Url(task.server, sno));
              if (r.ok) {
                const blob = await r.blob();
                await DB.set('audio', `riw:${task.recId}:s:${sno}`, blob);
                have.add(sno);
              }
              job.done++;
              if (job.done % 3 === 0) {
                bump();
                refreshDownloadedCounts();
              }
            } catch (e: any) {
              if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
                job.err = 'quota';
                job.cancel = true;
                break;
              }
              job.done++;
            }
          }
        };
        await Promise.all(Array.from({ length: 12 }, () => riwWorker()));
        refreshDownloadedCounts();
      }

      // 3. All Hafs Reciters (6,236 ayahs each, 24-worker dual-CDN pool + batched IDB writes)
      const quality = settingsRef.current.quality;
      for (const rec of RECITERS) {
        if (job.cancel) break;
        const have = await loadReciterDownloads(rec.id);
        const todo: number[] = [];
        for (let n = 1; n <= 6236; n++) {
          if (have.has(n)) job.done++;
          else todo.push(n);
        }
        bump(true);
        if (!todo.length) continue;

        let idx = 0;
        let pendingBatch: Array<{ key: IDBValidKey; val: Blob; ayahNum: number }> = [];
        let flushing = Promise.resolve();

        const flushBatch = async (force = false) => {
          if (!pendingBatch.length || (!force && pendingBatch.length < 32)) return;
          const batch = pendingBatch.splice(0, pendingBatch.length);
          try {
            await DB.setMany(
              'audio',
              batch.map(({ key, val }) => ({ key, val }))
            );
            for (const item of batch) have.add(item.ayahNum);
            job.done += batch.length;
            bump(force);
            refreshDownloadedCounts();
          } catch (e: any) {
            if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
              job.err = 'quota';
              job.cancel = true;
              return;
            }
            for (const item of batch) {
              try {
                await DB.set('audio', item.key, item.val);
                have.add(item.ayahNum);
              } catch {
                // ignore
              }
              job.done++;
            }
            bump(true);
            refreshDownloadedCounts();
          }
        };

        const worker = async (wIdx: number) => {
          while (!job.cancel) {
            const n = todo[idx++];
            if (n === undefined) break;
            try {
              const blob = await fetchAyahBlobFast(rec.id, n, quality, (n + wIdx) % 2 === 0);
              if (job.cancel) break;
              pendingBatch.push({ key: `${rec.id}:${n}`, val: blob, ayahNum: n });
              if (pendingBatch.length >= 32) {
                flushing = flushing.then(() => flushBatch(false));
                await flushing;
              }
            } catch (e: any) {
              if (e?.name === 'QuotaExceededError' || /quota/i.test(e?.message || '')) {
                job.err = 'quota';
                job.cancel = true;
                break;
              }
              job.done++;
            }
          }
        };
        await Promise.all(Array.from({ length: 24 }, (_, wIdx) => worker(wIdx)));
        await flushing;
        await flushBatch(true);
        refreshDownloadedCounts();
      }
    } finally {
      dlJobRef.current = null;
      setDlJob(null);
      refreshDownloadedCounts();
      if (job.err === 'quota') showToast(tt(settingsRef.current.lang, 'quota_full'));
      else if (job.cancel) showToast(tt(settingsRef.current.lang, 'dl_stopped'));
      else showToast(tt(settingsRef.current.lang, 'dl_done') + label);
    }
  }, [loadReciterDownloads, loadRiwayahDownloads, refreshDownloadedCounts, showToast]);

  const selectRiwayah = useCallback(
    async (riwayahId: RiwayahId, reciterId: string, keepOpen = false) => {
      const rw = riwayahOf(riwayahId);
      const rec = riwayahReciterOf(riwayahId, reciterId);
      const wasPlaying = isPlaying && playerStateRef.current.cur > 0;
      const resumeAyah = playerStateRef.current.cur;
      stopPlay();
      const patch: Partial<AppSettings> = {
        riwayah: riwayahId,
        riwayahReciterId: rec.id,
        ...(riwayahId === 'hafs' && rec.id === 'hafs.alafasy' ? { reciter: 'ar.alafasy' } : {}),
      };
      settingsRef.current = {
        ...settingsRef.current,
        ...patch,
      };
      handleUpdateSettings(patch);
      showToast(
        settingsRef.current.lang === 'ar'
          ? `تم التبديل إلى رواية ${rw.ar} (${rec.ar})`
          : `Switched to ${rw.en} (${rec.en})`
      );
      if (wasPlaying && resumeAyah > 0 && keepOpen) {
        setTimeout(() => playN(resumeAyah), 60);
      }
      if (riwayahId === 'hafs') {
        setRiwayahTexts(null);
      } else {
        const arr = await fetchRiwayahTexts(riwayahId);
        setRiwayahTexts(arr);
      }
      if (!keepOpen) setRiwayatOpen(false);
    },
    [handleUpdateSettings, isPlaying, playN, showToast, stopPlay]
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

  const riwayahSurahSaved = useCallback((reciterId: string, surahNumber: number) => {
    return !!riwDownloadedMapRef.current[reciterId]?.has(surahNumber);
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

  const openSurahInRiwayah = useCallback(
    async (riwayahId: RiwayahId, reciterId: string, surah: Surah, autoPlay = false) => {
      await selectRiwayah(riwayahId, reciterId, false);
      const firstAyah = quranRef.current?.ayahs[surah.start - 1];
      if (firstAyah) {
        openReader(firstAyah.p, firstAyah.n);
        if (autoPlay) {
          playFrom(firstAyah.n);
        }
      }
    },
    [openReader, playFrom, selectRiwayah]
  );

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
                tajweedTexts={tajweedTexts}
                tajweedEnabled={settings.tajweed}
                riwayahId={settings.riwayah}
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
                onOpenRiwayat={() => setRiwayatOpen(true)}
                onOpenTajweedBook={() => setTajweedBookOpen(true)}
                onOpenShatibiyyah={() => setShatibiyyahOpen(true)}
                onOpenNahwu={() => {
                  const curAyah = quran.ayahs[(lastRead.n || 1) - 1];
                  setNahwuLoc({ surah: curAyah?.s || 1, ayah: curAyah?.a || 1 });
                  setNahwuOpen(true);
                }}
                onOpenFeature={(fid) => setActiveFeature(fid)}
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
                tajweedTexts={tajweedTexts}
                tajweedEnabled={settings.tajweed}
                riwayahId={settings.riwayah}
                riwayahReciterId={settings.riwayahReciterId}
                riwayahSurahSaved={riwayahSurahSaved}
                onOpenRiwayat={() => setRiwayatOpen(true)}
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
                  if (
                    settings.riwayah !== 'hafs' ||
                    (settings.riwayahReciterId && settings.riwayahReciterId !== 'hafs.alafasy')
                  ) {
                    startRiwayahDownload(settings.riwayah, settings.riwayahReciterId, [sno]);
                    return;
                  }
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
                onOpenRiwayat={() => setRiwayatOpen(true)}
                onOpenTajweedBook={() => setTajweedBookOpen(true)}
                onOpenShatibiyyah={() => setShatibiyyahOpen(true)}
                onOpenNahwu={() => {
                  const curAyah = quran.ayahs[(lastRead.n || 1) - 1];
                  setNahwuLoc({ surah: curAyah?.s || 1, ayah: curAyah?.a || 1 });
                  setNahwuOpen(true);
                }}
                onOpenFeature={(fid) => setActiveFeature(fid)}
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
            tajweedTexts={tajweedTexts}
            riwayahTexts={riwayahTexts}
            pages={quran.pages}
            bookmarks={bookmarks}
            translation={translation}
            downloadedCounts={downloadedCounts}
            riwayahDownloadedCounts={riwDownloadedCounts}
            riwayahSurahSaved={riwayahSurahSaved}
            surahDownloadedCount={surahDownloadedCount}
            onClose={() => setReaderOpen(false)}
            onSelectRiwayah={selectRiwayah}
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
            onOpenRiwayat={() => setRiwayatOpen(true)}
            onOpenTajweedBook={() => setTajweedBookOpen(true)}
            onOpenNahwu={(sno, ay) => {
              setNahwuLoc({ surah: sno, ayah: ay });
              setNahwuOpen(true);
            }}
            onUpdateSettings={handleUpdateSettings}
            onPlayFrom={playFrom}
            onTogglePlay={togglePlay}
            onPrevAyah={() => {
              const c = playerStateRef.current.cur || (quran.pages[readerPage]?.[0] ?? 0) + 1;
              if (c > 1) playFrom(c - 1);
            }}
            onNextAyah={() => {
              const c = playerStateRef.current.cur || (quran.pages[readerPage]?.[0] ?? 0) + 1;
              if (c < 6236) playFrom(c + 1);
            }}
            onToggleBookmark={toggleBookmark}
            onDownloadSurah={(sno) => {
              if (
                settings.riwayah !== 'hafs' ||
                (settings.riwayahReciterId && settings.riwayahReciterId !== 'hafs.alafasy')
              ) {
                startRiwayahDownload(settings.riwayah, settings.riwayahReciterId, [sno]);
                return;
              }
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
            onDownloadEverything={downloadEverythingOffline}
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
            riwayahId={settings.riwayah}
            riwayahReciterId={settings.riwayahReciterId}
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

          <RiwayatSheet
            open={riwayatOpen}
            onClose={() => setRiwayatOpen(false)}
            lang={settings.lang}
            surahs={quran.surahs}
            ayahs={quran.ayahs}
            activeRiwayah={settings.riwayah}
            activeRiwayahReciterId={settings.riwayahReciterId}
            riwayahDownloadedCounts={riwDownloadedCounts}
            riwayahSurahSaved={riwayahSurahSaved}
            dlJob={dlJob}
            onSelectRiwayah={selectRiwayah}
            onOpenSurahInRiwayah={openSurahInRiwayah}
            onDownloadFullRiwayah={(rwId, recId) => startRiwayahDownload(rwId, recId)}
            onDownloadRiwayahSurah={(rwId, recId, sno) =>
              startRiwayahDownload(rwId, recId, [sno])
            }
            onDeleteRiwayahAudio={async (recId) => {
              const prefix = `riw:${recId}:s:`;
              await DB.del('audio', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
              riwDownloadedMapRef.current[recId] = new Set();
              refreshDownloadedCounts();
              showToast(tt(settings.lang, 'deleted_msg'));
            }}
            onCancelDownload={() => {
              if (dlJobRef.current) dlJobRef.current.cancel = true;
            }}
          />

          <CompleteTajweedBook
            open={tajweedBookOpen}
            onClose={() => setTajweedBookOpen(false)}
            lang={settings.lang}
            surahs={quran.surahs}
            ayahs={quran.ayahs}
            tajweedTexts={tajweedTexts}
            playingAyah={playingAyah}
            isPlaying={isPlaying}
            onPlayAyah={(ay, end) => playFrom(ay, end)}
            onOpenReader={(pg, ay) => {
              setTajweedBookOpen(false);
              openReader(pg, ay);
            }}
          />

          <ShatibiyyahView
            open={shatibiyyahOpen}
            onClose={() => setShatibiyyahOpen(false)}
            lang={settings.lang}
            onToast={showToast}
            onStopMainAudio={stopPlay}
          />

          <NahwuView
            open={nahwuOpen}
            onClose={() => setNahwuOpen(false)}
            lang={settings.lang}
            surahs={quran.surahs}
            ayahs={quran.ayahs}
            tajweedTexts={tajweedTexts}
            initialSurah={nahwuLoc.surah}
            initialAyah={nahwuLoc.ayah}
            onPlayAyah={(ay, end) => playFrom(ay, end)}
            onOpenReader={(pg, ay) => {
              setNahwuOpen(false);
              openReader(pg, ay);
            }}
          />

          <FeatureStudios
            active={activeFeature}
            onClose={() => setActiveFeature(null)}
            lang={settings.lang}
            surahs={quran.surahs}
            ayahs={quran.ayahs}
            tajweedTexts={tajweedTexts}
            translation={translation}
            playingAyah={playingAyah}
            isPlaying={isPlaying}
            onPlayAyah={(ay, end) => playFrom(ay, end)}
            onStopAudio={stopPlay}
            onOpenReader={(pg, ay) => {
              setActiveFeature(null);
              openReader(pg, ay);
            }}
            onOpenTajweedBook={() => setTajweedBookOpen(true)}
          />

          <ActionSheet
            open={infoModal !== 'none'}
            onClose={() => setInfoModal('none')}
            title={tt(settings.lang, infoModal === 'about' ? 'about_app' : 'privacy_policy')}
          >
            {infoModal === 'about' ? (
              <div className="space-y-3 text-sm text-[var(--mute)] leading-relaxed">
                <p>{tt(settings.lang, 'about_desc')}</p>
                <p className="text-xs">{tt(settings.lang, 'sources_desc')}</p>
                <div className="rounded-2xl bg-[var(--mint)] border border-[var(--line)] p-3.5 space-y-2">
                  <div className="text-xs font-bold text-[var(--green2)]">
                    {tt(settings.lang, 'dev_contact_title')}
                  </div>
                  <div className="flex flex-col gap-1.5 text-xs">
                    <a
                      href="https://wa.me/2349133584293"
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)] font-semibold border border-[var(--line)]"
                    >
                      <span>{tt(settings.lang, 'dev_whatsapp')}</span>
                      <span dir="ltr" className="text-[var(--green)] font-bold tabular-nums">
                        09133584293
                      </span>
                    </a>
                    <a
                      href="mailto:itsmaipainttech@gmail.com"
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--ink)] font-semibold border border-[var(--line)]"
                    >
                      <span>{tt(settings.lang, 'dev_gmail')}</span>
                      <span dir="ltr" className="text-[var(--green)] font-bold">
                        itsmaipainttech@gmail.com
                      </span>
                    </a>
                  </div>
                </div>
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
