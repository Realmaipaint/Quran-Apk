import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  RotateCcw,
  Settings,
  Download,
  Check,
  Trash2,
  BookOpen,
  Clock,
  Globe,
  Headphones,
  Star,
  Info,
  Type,
  Layers,
} from 'lucide-react';
import type {
  AppSettings,
  AudioQuality,
  Ayah,
  DownloadJob,
  Lang,
  LocationData,
  ReadProgress,
  Surah,
  TasbihState,
  ThemeMode,
  TranslationCode,
} from '../lib/types';
import { tt } from '../lib/i18n';
import {
  CITIES,
  METHODS,
  ORDER,
  RECITERS,
  TASBIH_PRESETS,
  dayKey,
  nextPrayer,
  prayerTimes,
  recOf,
  shortArabicSurahName,
  toAr,
} from '../lib/quranLib';
import { DB } from '../lib/db';
import { TajweedText } from '../lib/tajweed';
import { getContinuousHafsReciter, riwayahOf, riwayahReciterOf } from '../lib/riwayat';
import type { SubPageId } from './MoreView';
import { ActionSheet } from './ActionSheet';

interface SubPagesProps {
  activeSub: SubPageId;
  onClose: () => void;
  settings: AppSettings;
  location: LocationData | null;
  readProgress: ReadProgress;
  tasbih: TasbihState;
  ayahs: Ayah[];
  surahs: Surah[];
  downloadedCounts: Record<string, number>;
  riwayahDownloadedCounts?: Record<string, number>;
  dlJob: DownloadJob | null;
  onUpdateSettings: (patch: Partial<AppSettings>, reloadTr?: TranslationCode) => void;
  onUpdateLocation: (loc: LocationData) => void;
  onUpdateTasbih: (next: TasbihState) => void;
  onOpenReader: (page: number, ayahNum: number) => void;
  onSwitchSub: (sub: SubPageId) => void;
  onDownloadFullReciter: (rid: string) => void;
  onDownloadEverything: () => void;
  onCancelDownload: () => void;
  onDeleteReciterAudio: (rid: string) => void;
  onClearCache: () => void;
  onOpenAbout: () => void;
  onToast: (msg: string) => void;
  openLocationTrigger: boolean;
  onCloseLocationTrigger: () => void;
}

export const SubPages: React.FC<SubPagesProps> = ({
  activeSub,
  onClose,
  settings,
  location,
  readProgress,
  tasbih,
  ayahs,
  surahs,
  downloadedCounts,
  riwayahDownloadedCounts = {},
  dlJob,
  onUpdateSettings,
  onUpdateLocation,
  onUpdateTasbih,
  onOpenReader,
  onSwitchSub,
  onDownloadFullReciter,
  onDownloadEverything,
  onCancelDownload,
  onDeleteReciterAudio,
  onClearCache,
  onOpenAbout,
  onToast,
  openLocationTrigger,
  onCloseLocationTrigger,
}) => {
  const lang: Lang = settings.lang;
  const isAr = lang === 'ar';

  const [locOpen, setLocOpen] = useState(false);
  const [latIn, setLatIn] = useState('');
  const [lngIn, setLngIn] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [storageText, setStorageText] = useState('');
  const [tasPing, setTasPing] = useState(false);
  const [tasBump, setTasBump] = useState(false);

  const [choiceModal, setChoiceModal] = useState<
    | null
    | 'lang'
    | 'theme'
    | 'tr'
    | 'quality'
    | 'reciter'
    | 'fs'
    | 'dhikr'
    | 'clear'
  >(null);
  const [delReciter, setDelReciter] = useState<string | null>(null);

  useEffect(() => {
    if (openLocationTrigger) setLocOpen(true);
  }, [openLocationTrigger]);

  useEffect(() => {
    if (activeSub !== 'settings') return;
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((e) => {
        const fmt = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${Math.round(b / 1e6)} MB`);
        setStorageText(tt(lang, 'storage_used', fmt(e.usage || 0), fmt(e.quota || 0)));
      });
    }
  }, [activeSub, lang]);

  const closeLoc = () => {
    setLocOpen(false);
    onCloseLocationTrigger();
  };

  const resolveCityName = async (lat: number, lng: number): Promise<string> => {
    try {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=${lang}`,
        { signal: ctrl.signal }
      );
      clearTimeout(t);
      if (res.ok) {
        const j = await res.json();
        const name = j.city || j.locality || j.principalSubdivision || j.countryName;
        if (name) return String(name);
      }
    } catch {
      // ignore offline reverse geocode failure
    }
    return `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})`;
  };

  const handleGPS = async () => {
    setGpsBusy(true);
    try {
      if (Capacitor.isNativePlatform()) {
        let perm = await Geolocation.checkPermissions();
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          perm = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
        }
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          onToast(
            isAr
              ? 'يرجى السماح بصلاحية الموقع (GPS) من إعدادات الهاتف.'
              : 'Location permission denied. Please grant GPS permission in device settings.'
          );
          setGpsBusy(false);
          return;
        }
        let pos;
        try {
          pos = await Geolocation.getCurrentPosition({
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 60000,
          });
        } catch {
          pos = await Geolocation.getCurrentPosition({
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 600000,
          });
        }
        const city = await resolveCityName(pos.coords.latitude, pos.coords.longitude);
        onUpdateLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, name: city });
        closeLoc();
        setGpsBusy(false);
        return;
      }

      if (!navigator.geolocation) {
        onToast(tt(lang, 'no_gps'));
        setGpsBusy(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (p) => {
          const city = await resolveCityName(p.coords.latitude, p.coords.longitude);
          setGpsBusy(false);
          onUpdateLocation({ lat: p.coords.latitude, lng: p.coords.longitude, name: city });
          closeLoc();
        },
        () => {
          setGpsBusy(false);
          onToast(tt(lang, 'gps_fail'));
        },
        { enableHighAccuracy: true, timeout: 14000, maximumAge: 60000 }
      );
    } catch {
      setGpsBusy(false);
      onToast(
        isAr
          ? 'تعذّر تشغيل GPS. تأكد من تفعيل الموقع (Location) في الهاتف.'
          : 'GPS failed. Please ensure device Location services are turned ON.'
      );
    }
  };

  const titleMap: Record<Exclude<SubPageId, null>, string> = {
    audio: tt(lang, 'dl_audio_title'),
    settings: tt(lang, 'settings_title'),
    prayer: tt(lang, 'prayer_times_title'),
    tasbih: tt(lang, 'tasbih_label'),
    wird: tt(lang, 'reading_goal_title'),
    sajda: tt(lang, 'sajda_verses_title'),
  };

  // Helper for Wird streak
  const calcStreak = () => {
    let n = 0;
    const d = new Date();
    if (!(readProgress.days[dayKey(d)] || []).length) d.setDate(d.getDate() - 1);
    while ((readProgress.days[dayKey(d)] || []).length) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  };

  const renderPrayer = () => {
    if (!location) {
      return (
        <div className="surah-card rounded-2xl p-8 text-center">
          <MapPin className="w-10 h-10 text-[var(--green)] mx-auto" />
          <p className="text-sm text-[var(--mute)] mt-3 mb-5">{tt(lang, 'set_loc_first')}</p>
          <button
            onClick={() => setLocOpen(true)}
            className="min-h-[42px] px-6 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-semibold"
          >
            {tt(lang, 'set_location')}
          </button>
        </div>
      );
    }
    const now = new Date();
    const times = prayerTimes(now, location.lat, location.lng, settings.method);
    const nx = nextPrayer(now, location.lat, location.lng, settings.method);
    const fmt = (d: Date) =>
      Number.isFinite(d.getTime())
        ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        : '--:--';

    return (
      <div className="space-y-4">
        <div className="surah-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 font-bold text-sm text-[var(--ink)]">
              <MapPin className="w-4 h-4 text-[var(--green)]" />
              <span>{location.name}</span>
            </div>
            <div className="text-xs text-[var(--mute)] mt-0.5">
              {now.toLocaleDateString(isAr ? 'ar-SA' : lang === 'ha' ? 'ha' : 'en', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </div>
          </div>
          <button
            onClick={() => setLocOpen(true)}
            className="min-h-[36px] px-4 rounded-full border border-[var(--line)] text-xs font-semibold text-[var(--green)]"
          >
            {tt(lang, 'change')}
          </button>
        </div>

        <div className="surah-card rounded-2xl p-2 divide-y divide-[var(--line)]">
          {ORDER.map((k) => {
            const isNext = k === nx.name && nx.time.getDate() === now.getDate();
            return (
              <div
                key={k}
                className={`flex items-center justify-between px-3 py-3 rounded-xl ${
                  isNext ? 'bg-[var(--mint)] text-[var(--green2)] font-bold' : 'text-[var(--ink)]'
                }`}
              >
                <span className="text-sm">{tt(lang, k)}</span>
                <b className="text-sm tabular-nums">{fmt(times[k])}</b>
              </div>
            );
          })}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--mute)] mb-1.5">
            {tt(lang, 'calc_method')}
          </label>
          <select
            value={settings.method}
            onChange={(e) => onUpdateSettings({ method: e.target.value })}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)]"
          >
            {Object.keys(METHODS).map((k) => (
              <option key={k} value={k}>
                {isAr ? METHODS[k].ar : METHODS[k].n}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-[var(--mute)] leading-relaxed">{tt(lang, 'prayer_note')}</p>
      </div>
    );
  };

  const renderTasbih = () => {
    const z = TASBIH_PRESETS[tasbih.k] || TASBIH_PRESETS[0];
    const tk = dayKey();
    const target = z[2];
    const N = 33;
    const r = 126;
    const onCount =
      tasbih.count > 0 && tasbih.count % target === 0
        ? N
        : Math.round(((tasbih.count % target) / target) * N);

    const handleTap = () => {
      const nextCount = tasbih.count + 1;
      const nextTotal = (tasbih.day[tk] || 0) + 1;
      onUpdateTasbih({ ...tasbih, count: nextCount, day: { ...tasbih.day, [tk]: nextTotal } });
      setTasBump(true);
      setTimeout(() => setTasBump(false), 260);
      if (nextCount % target === 0) {
        setTasPing(true);
        setTimeout(() => setTasPing(false), 600);
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        onToast(tt(lang, 'completed_target', target));
      } else if (navigator.vibrate) {
        navigator.vibrate(8);
      }
    };

    return (
      <div className="text-center">
        <div className="font-quran text-3xl text-[var(--ink)] leading-[2]" dir="rtl" lang="ar">
          {z[0]}
        </div>
        <div className="text-xs text-[var(--mute)]">
          {z[1] === 'Salati ga Annabi ﷺ' ? tt(lang, 'salawat') : z[1]}
          {tt(lang, 'target_word')}
          {isAr ? toAr(target) : target}
        </div>

        <div className="relative w-[min(78vw,300px)] h-[min(78vw,300px)] mx-auto my-3">
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 300 310" aria-hidden="true">
            {Array.from({ length: N }, (_, i) => {
              const a = (i / N) * 2 * Math.PI - Math.PI / 2;
              return (
                <circle
                  key={i}
                  cx={(150 + r * Math.cos(a)).toFixed(1)}
                  cy={(150 + r * Math.sin(a)).toFixed(1)}
                  r="12"
                  fill={i < onCount ? 'var(--gold)' : 'var(--green)'}
                  stroke={i < onCount ? 'var(--gold)' : 'var(--green2)'}
                  strokeWidth="1"
                  className="transition-colors duration-200"
                />
              );
            })}
            <path d="M150 276v10l-7 18h14l-7-18" fill="var(--gold)" />
          </svg>

          <button
            onClick={handleTap}
            aria-label={tt(lang, 'count_btn')}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[52%] h-[52%] rounded-full bg-[var(--green)] active:bg-[var(--green2)] text-[var(--on-green)] flex flex-col items-center justify-center select-none active:scale-95 transition-transform"
          >
            {tasPing && (
              <span
                className="absolute inset-0 rounded-full border-[3px] border-[var(--gold)] pointer-events-none"
                style={{ animation: 'ringPing 0.6s ease-out forwards' }}
              />
            )}
            <b className={`text-5xl font-bold leading-none tabular-nums ${tasBump ? 'tas-bump' : ''}`}>
              {isAr ? toAr(tasbih.count) : tasbih.count}
            </b>
            <span className="text-xs font-medium mt-1.5">
              {tt(lang, 'round_word')}
              {isAr ? toAr(Math.floor(tasbih.count / target)) : Math.floor(tasbih.count / target)}
            </span>
          </button>
        </div>

        <button
          onClick={() => onUpdateTasbih({ ...tasbih, count: 0 })}
          className="min-h-[42px] px-6 rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-semibold inline-flex items-center gap-2 active:scale-95 transition-transform"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{tt(lang, 'reset')}</span>
        </button>

        <p className="text-xs text-[var(--mute)] mt-3 tabular-nums">
          {tt(lang, 'today_total')}
          <b className="text-[var(--ink)]">{isAr ? toAr(tasbih.day[tk] || 0) : tasbih.day[tk] || 0}</b>
        </p>
      </div>
    );
  };

  const renderWird = () => {
    const k = dayKey();
    const today = (readProgress.days[k] || []).length;
    const tot = readProgress.all.length;
    const dnames = isAr
      ? ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']
      : lang === 'ha'
      ? ['A', 'L', 'T', 'L', 'A', 'J', 'S']
      : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

    return (
      <div className="space-y-3.5">
        <div className="surah-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <b className="text-sm text-[var(--ink)]">{tt(lang, 'today_word')}</b>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[var(--mint)] text-[var(--green2)] tabular-nums">
              {today} / {settings.goal}
              {tt(lang, 'pages_unit')}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--line)] mt-3 overflow-hidden">
            <div
              className="h-full bg-[var(--green)] transition-all"
              style={{ width: `${Math.min(100, (100 * today) / settings.goal)}%` }}
            />
          </div>
        </div>

        <div className="surah-card rounded-2xl p-4 flex items-center justify-between">
          <b className="text-sm text-[var(--ink)]">{tt(lang, 'streak_days')}</b>
          <b className="text-2xl font-bold text-[var(--green)] tabular-nums">{calcStreak()}</b>
        </div>

        <div className="surah-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <b className="text-sm text-[var(--ink)]">{tt(lang, 'khatmah_progress')}</b>
            <b className="text-sm tabular-nums text-[var(--ink)]">{tot} / 604</b>
          </div>
          <div className="h-2 rounded-full bg-[var(--line)] mt-3 overflow-hidden">
            <div
              className="h-full bg-[var(--green)] transition-all"
              style={{ width: `${((100 * tot) / 604).toFixed(1)}%` }}
            />
          </div>
          <div className="text-xs text-[var(--mute)] mt-2">
            {tt(lang, 'completed_khatmahs')}
            {readProgress.khatma || 0}
          </div>
        </div>

        <div className="surah-card rounded-2xl p-4 flex justify-between">
          {Array.from({ length: 7 }, (_, idx) => {
            const i = 6 - idx;
            const d = new Date();
            d.setDate(d.getDate() - i);
            const c = (readProgress.days[dayKey(d)] || []).length;
            const full = c >= settings.goal;
            return (
              <div key={i} className="flex flex-col items-center gap-1.5 text-[11px] text-[var(--mute)]">
                <span
                  className={`w-7 h-7 rounded-full border flex items-center justify-center text-[11px] ${
                    full
                      ? 'bg-[var(--green)] border-[var(--green)] text-[var(--on-green)]'
                      : c > 0
                      ? 'border-[var(--green)] text-[var(--green)]'
                      : 'border-[var(--line)]'
                  } ${i === 0 ? 'border-dashed' : ''}`}
                >
                  {full ? <Check className="w-3.5 h-3.5" /> : c || ''}
                </span>
                <span>{dnames[d.getDay()]}</span>
              </div>
            );
          })}
        </div>

        <div className="surah-card rounded-2xl p-4">
          <label className="block text-xs font-semibold text-[var(--mute)] mb-2">
            {tt(lang, 'daily_goal_pages')}
          </label>
          <input
            type="range"
            min={1}
            max={20}
            value={settings.goal}
            onChange={(e) => onUpdateSettings({ goal: Number(e.target.value) })}
            className="w-full accent-[var(--green)]"
          />
          <div className="text-xs text-[var(--mute)] mt-1.5">
            {tt(lang, 'goal_est', settings.goal, Math.ceil(604 / settings.goal))}
          </div>
        </div>

        <p className="text-xs text-[var(--mute)] leading-relaxed">{tt(lang, 'goal_note')}</p>
      </div>
    );
  };

  const renderSajda = () => {
    const sajdas = ayahs.filter((y) => y.sj);
    return (
      <div className="space-y-2.5">
        {sajdas.map((y) => {
          const s = surahs[y.s - 1];
          return (
            <button
              key={y.n}
              onClick={() => onOpenReader(y.p, y.n)}
              className="w-full surah-card rounded-2xl px-4 py-3 text-start hover:border-[var(--green)]/40 transition-colors"
            >
              <div className="text-xs font-bold text-[var(--green2)]">
                {isAr ? shortArabicSurahName(s.name) : s.en} ·{' '}
                {isAr ? `${toAr(y.s)}:${toAr(y.a)}` : `${y.s}:${y.a}`}
              </div>
              <div className="font-quran text-xl leading-[2.05] text-[var(--ink)] mt-1" dir="rtl" lang="ar">
                <TajweedText text={y.x} enabled={settings.tajweed} />
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderAudio = () => {
    const isAllBusy = dlJob?.rid === 'all';
    return (
      <div className="space-y-3">
        {/* Master Download Everything Offline Banner */}
        <div className="rounded-2xl bg-[var(--green)] text-[var(--on-green)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold flex items-center gap-1.5">
              <Download className="w-4 h-4" />
              <span>
                {isAr
                  ? 'تحميل جميع التلاوات والروايات بدون إنترنت'
                  : 'Download Everything Offline (All Reciters & Riwayat)'}
              </span>
            </div>
            <div className="text-[11px] opacity-90 mt-0.5 leading-snug">
              {isAr
                ? 'يحفظ التجويد والتفسير والنحو والشاطبية وجميع قرّاء حفص والروايات للاستماع بلا نت.'
                : 'Caches Tajweed, Tafsir, Nahwu, Shatibiyyah, and all Hafs & Riwayat reciters offline.'}
            </div>
          </div>
          {isAllBusy ? (
            <button
              onClick={onCancelDownload}
              className="min-h-[38px] px-4 rounded-full bg-white text-[var(--green2)] text-xs font-bold shrink-0"
            >
              {tt(lang, 'stop')} ({dlJob.done}/{dlJob.total})
            </button>
          ) : (
            <button
              disabled={!!dlJob}
              onClick={onDownloadEverything}
              className="min-h-[38px] px-4 rounded-full bg-white text-[var(--green2)] text-xs font-bold shrink-0 disabled:opacity-60"
            >
              {isAr ? 'تحميل الجميع' : 'Download All'}
            </button>
          )}
        </div>

        {RECITERS.map((r) => {
        const contRec = getContinuousHafsReciter(r.id);
        const isSurahMode = !!contRec;
        const busy =
          !!dlJob &&
          (dlJob.rid === r.id || (isSurahMode && dlJob.rid === `riw:${contRec!.id}`));
        const legacyCount = downloadedCounts[r.id] || 0;
        const totalUnits = isSurahMode ? 114 : 6236;
        const c = busy
          ? dlJob!.done
          : isSurahMode
          ? riwayahDownloadedCounts[contRec!.id] || 0
          : legacyCount;
        const pct = Math.min(100, (100 * c) / totalUnits);
        const cur =
          settings.riwayah === 'hafs' &&
          (!settings.riwayahReciterId || settings.riwayahReciterId === 'hafs.alafasy') &&
          r.id === settings.reciter;
        const canDelete = c > 0 || legacyCount > 0;
        return (
          <div
            key={r.id}
            className={`surah-card rounded-2xl p-3.5 ${cur ? 'border-[var(--green)]' : ''}`}
          >
            <button
              onClick={() => onUpdateSettings({ reciter: r.id, riwayah: 'hafs', riwayahReciterId: 'hafs.alafasy' })}
              className="w-full flex items-center gap-3 text-start"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  cur ? 'border-[var(--green)]' : 'border-[var(--line)]'
                }`}
              >
                {cur && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-[var(--ink)] truncate">
                  {isAr ? r.ar : r.en}
                </div>
                <div className="text-xs text-[var(--mute)] truncate">
                  {isAr ? r.en : r.ar}
                  {isSurahMode && (
                    <span className="text-[var(--green)] font-semibold">
                      {isAr ? ' · صوت الاستوديو الأصلي (سور كاملة)' : ' · Original full-surah studio audio'}
                    </span>
                  )}
                </div>
              </div>
              {cur && (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--mint)] text-[var(--green2)]">
                  {tt(lang, 'current_badge')}
                </span>
              )}
            </button>

            <div className="h-1.5 rounded-full bg-[var(--line)] mt-3 overflow-hidden">
              <div
                className="h-full bg-[var(--green)] transition-all"
                style={{ width: `${pct.toFixed(1)}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 mt-2.5">
              <div className="text-xs text-[var(--mute)] tabular-nums min-w-0">
                <div>
                  {c} / {totalUnits}{' '}
                  {busy
                    ? `(${Math.round(pct)}%)`
                    : isSurahMode
                    ? isAr
                      ? 'سورة على جهازك'
                      : 'surahs on your phone'
                    : tt(lang, 'verses_on_phone')}
                </div>
                {isSurahMode && legacyCount > 0 && (
                  <div className="text-[10.5px] text-[var(--green2)]/80">
                    {isAr
                      ? `محفوظ سابقاً: ${legacyCount} / 6236 آية`
                      : `Saved earlier: ${legacyCount} / 6236 verses`}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canDelete && !busy && (
                  <button
                    onClick={() => setDelReciter(r.id)}
                    aria-label={tt(lang, 'delete_btn')}
                    className="min-h-[34px] px-3 rounded-full border border-[var(--line)] text-[var(--danger)] flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                {busy ? (
                  <button
                    onClick={onCancelDownload}
                    className="min-h-[34px] px-3.5 rounded-full border border-[var(--line)] text-xs font-semibold text-[var(--green)] tabular-nums"
                  >
                    {tt(lang, 'stop')} ({dlJob!.done}/{dlJob!.total})
                  </button>
                ) : (
                  <button
                    disabled={c >= totalUnits || !!dlJob}
                    onClick={() => onDownloadFullReciter(r.id)}
                    className="min-h-[34px] px-3.5 rounded-full bg-[var(--green)] text-[var(--on-green)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45"
                  >
                    {c >= totalUnits ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    <span>{tt(lang, c >= totalUnits ? 'downloaded' : c > 0 ? 'resume' : 'download_full')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
      <p className="text-xs text-[var(--mute)] leading-relaxed">
        {tt(lang, 'reciter_dl_note', settings.quality === 'low' ? '250–300 MB' : '500–600 MB')}
      </p>
    </div>
    );
  };

  const renderSettings = () => {
    const trLabelMap: Record<TranslationCode, string> = {
      off: tt(lang, 'tr_none'),
      ar: tt(lang, 'tr_ar'),
      en: tt(lang, 'tr_en'),
      ha: tt(lang, 'tr_ha'),
    };
    const langNames: Record<Lang, string> = { ar: 'العربية', en: 'English', ha: 'Hausa' };

    const rows: Array<{
      id: string;
      label: string;
      val?: string;
      Icon: React.FC<{ className?: string }>;
      onClick: () => void;
    }> = [
      {
        id: 'taj',
        label: isAr ? 'تلوين أحكام التجويد' : 'Tajweed Color Rules',
        val: settings.tajweed ? (isAr ? 'مفعّل' : 'On') : (isAr ? 'متوقف' : 'Off'),
        Icon: Star,
        onClick: () => onUpdateSettings({ tajweed: !settings.tajweed }),
      },
      {
        id: 'rmarks',
        label: isAr ? 'علامات اختلاف الرواية في المصحف' : 'Riwayah Difference Marks',
        val: settings.riwayahMarks ? (isAr ? 'مفعّل' : 'On') : (isAr ? 'متوقف' : 'Off'),
        Icon: Layers,
        onClick: () => onUpdateSettings({ riwayahMarks: !settings.riwayahMarks }),
      },
      {
        id: 'riw',
        label: isAr ? 'الرواية القرآنية' : 'Qur’an Riwayah',
        val: isAr ? riwayahOf(settings.riwayah).ar : riwayahOf(settings.riwayah).en,
        Icon: BookOpen,
        onClick: () => onToast(isAr ? 'يمكنك التبديل بين جميع الروايات المتواترة من الصفحة الرئيسية أو صفحة المصحف' : 'Switch among all canonical Riwayat from Home or Reader'),
      },
      {
        id: 'rec',
        label: tt(lang, 'choose_reciter'),
        val:
          settings.riwayah === 'hafs' &&
          (!settings.riwayahReciterId || settings.riwayahReciterId === 'hafs.alafasy')
            ? isAr
              ? recOf(settings.reciter).ar
              : recOf(settings.reciter).en
            : isAr
            ? riwayahReciterOf(settings.riwayah, settings.riwayahReciterId).ar
            : riwayahReciterOf(settings.riwayah, settings.riwayahReciterId).en,
        Icon: Headphones,
        onClick: () => setChoiceModal('reciter'),
      },
      {
        id: 'dlall',
        label: isAr
          ? 'تحميل كل القرّاء والروايات بدون إنترنت'
          : 'Download Everything Offline (All Reciters & Riwayat)',
        val: dlJob?.rid === 'all' ? `${dlJob.done}/${dlJob.total}` : isAr ? 'شامل' : 'All Offline',
        Icon: Download,
        onClick: () => {
          if (dlJob?.rid === 'all') onCancelDownload();
          else onDownloadEverything();
        },
      },
      {
        id: 'audio',
        label: tt(lang, 'dl_audio_title'),
        Icon: Download,
        onClick: () => onSwitchSub('audio'),
      },
      {
        id: 'fs',
        label: tt(lang, 'text_size'),
        val: `${settings.fs}px`,
        Icon: Type,
        onClick: () => setChoiceModal('fs'),
      },
      {
        id: 'th',
        label: tt(lang, 'theme_label'),
        val: tt(lang, `theme_${settings.theme}`),
        Icon: Star,
        onClick: () => setChoiceModal('theme'),
      },
      {
        id: 'tr',
        label: tt(lang, 'translation_label'),
        val: trLabelMap[settings.tr],
        Icon: BookOpen,
        onClick: () => setChoiceModal('tr'),
      },
      {
        id: 'q',
        label: tt(lang, 'audio_quality'),
        val: settings.quality === 'low' ? '64 kbps' : '128 kbps',
        Icon: Download,
        onClick: () => setChoiceModal('quality'),
      },
      {
        id: 'loc',
        label: tt(lang, 'location_label'),
        val: location ? location.name : tt(lang, 'not_set'),
        Icon: MapPin,
        onClick: () => setLocOpen(true),
      },
      {
        id: 'pray',
        label: tt(lang, 'prayer_times_title'),
        Icon: Clock,
        onClick: () => onSwitchSub('prayer'),
      },
      {
        id: 'lang',
        label: tt(lang, 'language_label'),
        val: langNames[lang],
        Icon: Globe,
        onClick: () => setChoiceModal('lang'),
      },
      {
        id: 'clr',
        label: tt(lang, 'clear_temp'),
        Icon: Trash2,
        onClick: () => setChoiceModal('clear'),
      },
      {
        id: 'about',
        label: tt(lang, 'about_app'),
        Icon: Info,
        onClick: onOpenAbout,
      },
    ];

    return (
      <div className="space-y-3">
        <div className="surah-card rounded-2xl divide-y divide-[var(--line)] overflow-hidden">
          {rows.map(({ id, label, val, Icon, onClick }) => (
            <button
              key={id}
              onClick={onClick}
              className="w-full min-h-[52px] px-4 flex items-center gap-3 text-start hover:bg-[var(--mint)]/45 transition-colors"
            >
              <Icon className="w-4 h-4 text-[var(--green)] shrink-0" />
              <span className="flex-1 text-sm font-medium text-[var(--ink)]">{label}</span>
              {val && <span className="text-xs text-[var(--green)] truncate max-w-[140px]">{val}</span>}
              {isAr ? (
                <ChevronLeft className="w-4 h-4 text-[var(--mute)] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[var(--mute)] shrink-0" />
              )}
            </button>
          ))}
        </div>
        {storageText && (
          <div className="surah-card rounded-2xl p-3.5 text-xs text-[var(--mute)]">{storageText}</div>
        )}
      </div>
    );
  };

  return (
    <>
      {activeSub !== null && (
        <div className="fixed inset-0 z-[60] bg-[var(--tint)] flex flex-col">
          <header
            className="mint-header px-4 pb-5"
            style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
          >
            <div className="max-w-3xl mx-auto flex items-center justify-between">
              <button
                onClick={onClose}
                aria-label={tt(lang, 'back')}
                className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
              >
                {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
              </button>
              <h2 className="text-base font-bold text-[var(--green2)]">{titleMap[activeSub]}</h2>
              {activeSub === 'tasbih' ? (
                <button
                  onClick={() => setChoiceModal('dhikr')}
                  aria-label={tt(lang, 'choose_dhikr')}
                  className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
                >
                  <Settings className="w-5 h-5" />
                </button>
              ) : (
                <span className="w-11" />
              )}
            </div>
          </header>

          <div className="flex-1 overflow-y-auto clean-scroll bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-5 pb-12">
            <div className="max-w-3xl mx-auto">
              {activeSub === 'prayer' && renderPrayer()}
              {activeSub === 'tasbih' && renderTasbih()}
              {activeSub === 'wird' && renderWird()}
              {activeSub === 'sajda' && renderSajda()}
              {activeSub === 'audio' && renderAudio()}
              {activeSub === 'settings' && renderSettings()}
            </div>
          </div>
        </div>
      )}

      {/* Location Sheet */}
      <ActionSheet open={locOpen} onClose={closeLoc} title={tt(lang, 'set_your_loc')}>
        <div className="space-y-4">
          <button
            onClick={handleGPS}
            disabled={gpsBusy}
            className="w-full min-h-[44px] rounded-full bg-[var(--green)] text-[var(--on-green)] text-sm font-semibold flex items-center justify-center gap-2"
          >
            <MapPin className="w-4 h-4" />
            <span>{gpsBusy ? tt(lang, 'finding_loc') : tt(lang, 'use_gps')}</span>
          </button>

          <div>
            <label className="block text-xs font-semibold text-[var(--mute)] mb-1.5">
              {tt(lang, 'or_city')}
            </label>
            <select
              defaultValue=""
              onChange={(e) => {
                const c = CITIES[Number(e.target.value)];
                if (c) {
                  onUpdateLocation({ lat: c[2], lng: c[3], name: isAr ? c[0] : c[1] });
                  closeLoc();
                }
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm text-[var(--ink)]"
            >
              <option value="">{tt(lang, 'choose_city')}</option>
              {CITIES.map((c, idx) => (
                <option key={c[1]} value={idx}>
                  {isAr ? c[0] : c[1]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--mute)] mb-1.5">
              {tt(lang, 'or_latlng')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                value={latIn}
                onChange={(e) => setLatIn(e.target.value)}
                inputMode="decimal"
                placeholder={tt(lang, 'lat_ph')}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm"
              />
              <input
                value={lngIn}
                onChange={(e) => setLngIn(e.target.value)}
                inputMode="decimal"
                placeholder={tt(lang, 'lng_ph')}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--line)] bg-[var(--card)] text-sm"
              />
            </div>
            <button
              onClick={() => {
                const la = parseFloat(latIn);
                const ln = parseFloat(lngIn);
                if (Number.isFinite(la) && Number.isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) {
                  onUpdateLocation({ lat: la, lng: ln, name: `${la.toFixed(2)}, ${ln.toFixed(2)}` });
                  closeLoc();
                } else {
                  onToast(tt(lang, 'invalid_num'));
                }
              }}
              className="w-full min-h-[42px] mt-2 rounded-full border border-[var(--line)] text-[var(--green)] text-sm font-semibold"
            >
              {tt(lang, 'save')}
            </button>
          </div>
        </div>
      </ActionSheet>

      {/* Settings Sub-Sheets */}
      <ActionSheet
        open={choiceModal === 'lang'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'language_label')}
      >
        <div className="divide-y divide-[var(--line)]">
          {(
            [
              ['ar', 'العربية'],
              ['en', 'English'],
              ['ha', 'Hausa'],
            ] as Array<[Lang, string]>
          ).map(([code, name]) => (
            <button
              key={code}
              onClick={() => {
                onUpdateSettings({ lang: code });
                setChoiceModal(null);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-start"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  lang === code ? 'border-[var(--green)]' : 'border-[var(--line)]'
                }`}
              >
                {lang === code && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
              </span>
              <span className="text-sm font-semibold text-[var(--ink)]">{name}</span>
            </button>
          ))}
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'theme'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'theme_label')}
      >
        <div className="divide-y divide-[var(--line)]">
          {(['light', 'sepia', 'dark'] as ThemeMode[]).map((th) => (
            <button
              key={th}
              onClick={() => {
                onUpdateSettings({ theme: th });
                setChoiceModal(null);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-start"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  settings.theme === th ? 'border-[var(--green)]' : 'border-[var(--line)]'
                }`}
              >
                {settings.theme === th && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
              </span>
              <span className="text-sm font-semibold text-[var(--ink)]">{tt(lang, `theme_${th}`)}</span>
            </button>
          ))}
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'tr'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'translation_label')}
      >
        <div className="divide-y divide-[var(--line)]">
          {(
            [
              ['off', tt(lang, 'tr_none')],
              ['ar', tt(lang, 'tr_ar')],
              ['en', tt(lang, 'tr_en')],
              ['ha', tt(lang, 'tr_ha')],
            ] as Array<[TranslationCode, string]>
          ).map(([code, name]) => (
            <button
              key={code}
              onClick={() => {
                onUpdateSettings({ tr: code }, code);
                setChoiceModal(null);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-start"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  settings.tr === code ? 'border-[var(--green)]' : 'border-[var(--line)]'
                }`}
              >
                {settings.tr === code && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
              </span>
              <span className="text-sm font-semibold text-[var(--ink)]">{name}</span>
            </button>
          ))}
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'quality'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'dl_audio_quality')}
      >
        <div className="divide-y divide-[var(--line)]">
          {(
            [
              ['low', tt(lang, 'q_light')],
              ['high', tt(lang, 'q_high')],
            ] as Array<[AudioQuality, string]>
          ).map(([q, label]) => (
            <button
              key={q}
              onClick={() => {
                onUpdateSettings({ quality: q });
                setChoiceModal(null);
              }}
              className="w-full min-h-[52px] flex items-center gap-3 text-start"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  settings.quality === q ? 'border-[var(--green)]' : 'border-[var(--line)]'
                }`}
              >
                {settings.quality === q && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
              </span>
              <span className="text-sm font-semibold text-[var(--ink)]">{label}</span>
            </button>
          ))}
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'reciter'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'choose_reciter')}
      >
        <div className="divide-y divide-[var(--line)]">
          {RECITERS.map((r) => {
            const on =
              settings.riwayah === 'hafs' &&
              (!settings.riwayahReciterId || settings.riwayahReciterId === 'hafs.alafasy') &&
              settings.reciter === r.id;
            return (
              <button
                key={r.id}
                onClick={() => {
                  onUpdateSettings({ reciter: r.id, riwayah: 'hafs', riwayahReciterId: 'hafs.alafasy' });
                  setChoiceModal(null);
                }}
                className="w-full min-h-[52px] flex items-center gap-3 text-start"
              >
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    on ? 'border-[var(--green)]' : 'border-[var(--line)]'
                  }`}
                >
                  {on && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-[var(--ink)]">{isAr ? r.ar : r.en}</div>
                  <div className="text-xs text-[var(--mute)]">{isAr ? r.en : r.ar}</div>
                </div>
              </button>
            );
          })}
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'fs'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'text_size')}
      >
        <div className="space-y-4">
          <input
            type="range"
            min={18}
            max={40}
            value={settings.fs}
            onChange={(e) => onUpdateSettings({ fs: Number(e.target.value) })}
            className="w-full accent-[var(--green)]"
          />
          <p
            className="font-quran text-center text-[var(--ink)] leading-[2.1]"
            style={{ fontSize: `${settings.fs}px` }}
            dir="rtl"
            lang="ar"
          >
            <TajweedText text="بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" enabled={settings.tajweed} />
          </p>
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'dhikr'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'choose_dhikr')}
      >
        <div className="divide-y divide-[var(--line)]">
          {TASBIH_PRESETS.map((t, i) => (
            <button
              key={t[0]}
              onClick={() => {
                onUpdateTasbih({ ...tasbih, k: i, count: 0 });
                setChoiceModal(null);
              }}
              className="w-full min-h-[54px] flex items-center gap-3 text-start"
            >
              <span
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  tasbih.k === i ? 'border-[var(--green)]' : 'border-[var(--line)]'
                }`}
              >
                {tasbih.k === i && <span className="w-2.5 h-2.5 rounded-full bg-[var(--green)]" />}
              </span>
              <span className="flex-1 font-quran text-xl text-[var(--ink)]" dir="rtl">
                {t[0]}
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--card2)] text-[var(--mute)]">
                {t[2]}
              </span>
            </button>
          ))}
        </div>
      </ActionSheet>

      <ActionSheet
        open={choiceModal === 'clear'}
        onClose={() => setChoiceModal(null)}
        title={tt(lang, 'clear_confirm')}
      >
        <p className="text-sm text-[var(--mute)] mb-4">{tt(lang, 'clear_desc')}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => setChoiceModal(null)}
            className="min-h-[42px] rounded-full border border-[var(--line)] text-sm font-semibold text-[var(--green)]"
          >
            {tt(lang, 'no')}
          </button>
          <button
            onClick={() => {
              setChoiceModal(null);
              onClearCache();
            }}
            className="min-h-[42px] rounded-full border border-[var(--line)] text-sm font-semibold text-[var(--danger)]"
          >
            {tt(lang, 'delete_btn')}
          </button>
        </div>
      </ActionSheet>

      <ActionSheet
        open={delReciter !== null}
        onClose={() => setDelReciter(null)}
        title={
          delReciter
            ? tt(lang, 'delete_audio_q', isAr ? recOf(delReciter).ar : recOf(delReciter).en)
            : ''
        }
      >
        <p className="text-sm text-[var(--mute)] mb-4">{tt(lang, 'delete_audio_desc')}</p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={() => setDelReciter(null)}
            className="min-h-[42px] rounded-full border border-[var(--line)] text-sm font-semibold text-[var(--green)]"
          >
            {tt(lang, 'no')}
          </button>
          <button
            onClick={() => {
              if (delReciter) onDeleteReciterAudio(delReciter);
              setDelReciter(null);
            }}
            className="min-h-[42px] rounded-full border border-[var(--line)] text-sm font-semibold text-[var(--danger)]"
          >
            {tt(lang, 'delete_btn')}
          </button>
        </div>
      </ActionSheet>
    </>
  );
};
