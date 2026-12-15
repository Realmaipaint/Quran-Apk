import React from 'react';
import { Play, Pause, X } from 'lucide-react';
import type { Ayah, DownloadJob, Lang, RiwayahId, Surah } from '../lib/types';
import { tt } from '../lib/i18n';
import { recOf, shortArabicSurahName, toAr } from '../lib/quranLib';
import { riwayahOf, riwayahReciterOf } from '../lib/riwayat';

interface AudioBarsProps {
  lang: Lang;
  dlJob: DownloadJob | null;
  onCancelDl: () => void;
  showMini: boolean;
  playingAyah: number;
  isPlaying: boolean;
  reciterId: string;
  riwayahId?: RiwayahId;
  riwayahReciterId?: string;
  ayahs: Ayah[];
  surahs: Surah[];
  onOpenMini: () => void;
  onTogglePlay: () => void;
  onStopPlay: () => void;
  toastMsg: string | null;
}

export const AudioBars: React.FC<AudioBarsProps> = ({
  lang,
  dlJob,
  onCancelDl,
  showMini,
  playingAyah,
  isPlaying,
  reciterId,
  riwayahId = 'hafs',
  riwayahReciterId,
  ayahs,
  surahs,
  onOpenMini,
  onTogglePlay,
  onStopPlay,
  toastMsg,
}) => {
  const isAr = lang === 'ar';
  const y = playingAyah ? ayahs[playingAyah - 1] : null;
  const s = y ? surahs[y.s - 1] : null;
  const r = recOf(reciterId);
  const rw = riwayahOf(riwayahId);
  const rwRec = riwayahReciterOf(riwayahId, riwayahReciterId || '');
  const reciterLabel =
    riwayahId === 'hafs' && (!riwayahReciterId || riwayahReciterId === 'hafs.alafasy')
      ? isAr
        ? r.ar
        : r.en
      : isAr
      ? `${rw.ar} · ${rwRec.ar}`
      : `${rw.en} · ${rwRec.en}`;

  return (
    <>
      {dlJob && (
        <div
          className="fixed left-3 right-3 z-[85] max-w-xl mx-auto rounded-2xl bg-[var(--card)] border border-[var(--line)] px-3.5 py-2.5 flex items-center gap-3 text-xs shadow-lg"
          style={{ bottom: 'calc(68px + var(--safe-b))' }}
        >
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[var(--ink)] truncate">
              {tt(lang, 'downloading_prefix')}
              {dlJob.label}
            </div>
            <div className="h-1.5 rounded-full bg-[var(--line)] mt-1.5 overflow-hidden">
              <div
                className="h-full bg-[var(--green)] transition-all"
                style={{ width: `${((100 * dlJob.done) / dlJob.total).toFixed(1)}%` }}
              />
            </div>
          </div>
          <span className="text-[var(--mute)] tabular-nums shrink-0">
            {dlJob.done}/{dlJob.total}
          </span>
          <button
            onClick={onCancelDl}
            className="px-3 py-1.5 rounded-full border border-[var(--line)] text-[var(--green)] font-semibold"
          >
            {tt(lang, 'stop')}
          </button>
        </div>
      )}

      {showMini && y && s && (
        <div
          className="fixed left-3 right-3 z-[29] max-w-xl mx-auto rounded-full bg-[var(--green)] text-[var(--on-green)] px-4 py-1.5 flex items-center gap-2 shadow-lg"
          style={{ bottom: dlJob ? 'calc(126px + var(--safe-b))' : 'calc(68px + var(--safe-b))' }}
        >
          <button onClick={onOpenMini} className="flex-1 min-w-0 text-start py-1">
            <div className="text-xs font-bold truncate">
              {isAr ? shortArabicSurahName(s.name) : s.en} · {isAr ? toAr(y.a) : y.a}
            </div>
            <div className="text-[11px] opacity-85 truncate">{reciterLabel}</div>
          </button>
          <button
            onClick={onTogglePlay}
            aria-label={tt(lang, 'play_pause')}
            className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/15"
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
          </button>
          <button
            onClick={onStopPlay}
            aria-label={tt(lang, 'stop')}
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div
        role="status"
        className={`fixed left-1/2 -translate-x-1/2 z-[200] bg-[var(--ink)] text-[var(--bg)] px-4 py-2 rounded-full text-xs font-medium max-w-[88vw] text-center pointer-events-none transition-all duration-200 ${
          toastMsg ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
        }`}
        style={{ bottom: 'calc(76px + var(--safe-b))' }}
      >
        {toastMsg || ''}
      </div>
    </>
  );
};
