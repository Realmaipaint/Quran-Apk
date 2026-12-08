import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Bookmark,
  Settings,
  Clock,
  CircleDot,
  Target,
  Star,
  Info,
  Share2,
  Lock,
  Languages,
  BookText,
  ScrollText,
  Layers,
  Sparkles,
  Award,
  BookMarked,
} from 'lucide-react';
import type { Lang } from '../lib/types';
import { tt } from '../lib/i18n';
import { toAr } from '../lib/quranLib';
import { RIWAYAT } from '../lib/riwayat';
import type { FeatureStudioId } from './FeatureStudios';

export type SubPageId =
  | 'audio'
  | 'settings'
  | 'prayer'
  | 'tasbih'
  | 'wird'
  | 'sajda'
  | null;

interface MoreViewProps {
  lang: Lang;
  bookmarkCount: number;
  onBackHome: () => void;
  onOpenSub: (sub: SubPageId) => void;
  onOpenRiwayat: () => void;
  onOpenTajweedBook: () => void;
  onOpenShatibiyyah: () => void;
  onOpenNahwu: () => void;
  onOpenFeature: (id: FeatureStudioId) => void;
  onOpenBookmarks: () => void;
  onOpenAbout: () => void;
  onOpenPrivacy: () => void;
  onShareApp: () => void;
}

export const MoreView: React.FC<MoreViewProps> = ({
  lang,
  bookmarkCount,
  onBackHome,
  onOpenSub,
  onOpenRiwayat,
  onOpenTajweedBook,
  onOpenShatibiyyah,
  onOpenNahwu,
  onOpenFeature,
  onOpenBookmarks,
  onOpenAbout,
  onOpenPrivacy,
  onShareApp,
}) => {
  const isAr = lang === 'ar';

  const items: Array<{
    key: string;
    label: string;
    value?: string;
    Icon: React.FC<{ className?: string }>;
    onClick: () => void;
  }> = [
    {
      key: 'riwayat',
      label: isAr
        ? `القراءات العشر المتواترة (${toAr(RIWAYAT.length)} رواية كاملة)`
        : `${RIWAYAT.length} Qur’an Riwayat (Audio & Text)`,
      Icon: Languages,
      onClick: onOpenRiwayat,
    },
    {
      key: 'tajweed_book',
      label: isAr ? 'كتاب التجويد الكامل + ٥٠ سؤالاً وجواباً' : 'Complete Tajweed Book + 50 Q&A',
      Icon: BookText,
      onClick: onOpenTajweedBook,
    },
    {
      key: 'shatibiyyah',
      label: isAr ? 'متن الشاطبية الكامل بالصوت' : 'Matn Ash-Shatibiyyah + Audio Reciter',
      Icon: ScrollText,
      onClick: onOpenShatibiyyah,
    },
    {
      key: 'nahwu',
      label: isAr ? 'نحو وإعراب القرآن الكريم الكامل (١١٤ سورة)' : 'Complete Qur’an Nahwu & I’rab (114 Surahs)',
      Icon: Layers,
      onClick: onOpenNahwu,
    },
    {
      key: 'tajweed',
      label: isAr ? 'دليل أحكام التجويد التفاعلي' : 'Interactive Tajweed Rules Guide',
      Icon: Sparkles,
      onClick: () => onOpenFeature('tajweed_guide'),
    },
    {
      key: 'hifz_quiz',
      label: isAr ? 'اختبار الحفظ والمتشابهات' : 'Hifz & Mutashabihat Quiz',
      Icon: Award,
      onClick: () => onOpenFeature('hifz_quiz'),
    },
    {
      key: 'tafsir',
      label: isAr ? 'واحة التفسير الميسر والتدبر' : 'Tafsir & Meanings Explorer',
      Icon: BookMarked,
      onClick: () => onOpenFeature('tafsir_hub'),
    },
    { key: 'audio', label: tt(lang, 'dl_audio_title'), Icon: Download, onClick: () => onOpenSub('audio') },
    {
      key: 'bmk',
      label: tt(lang, 'bookmarks_title'),
      value: bookmarkCount ? (isAr ? toAr(bookmarkCount) : String(bookmarkCount)) : '',
      Icon: Bookmark,
      onClick: onOpenBookmarks,
    },
    { key: 'set', label: tt(lang, 'settings_title'), Icon: Settings, onClick: () => onOpenSub('settings') },
    { key: 'prayer', label: tt(lang, 'prayer_times_title'), Icon: Clock, onClick: () => onOpenSub('prayer') },
    { key: 'tasbih', label: tt(lang, 'tasbih_label'), Icon: CircleDot, onClick: () => onOpenSub('tasbih') },
    { key: 'wird', label: tt(lang, 'reading_goal_title'), Icon: Target, onClick: () => onOpenSub('wird') },
    { key: 'sajda', label: tt(lang, 'sajda_verses_title'), Icon: Star, onClick: () => onOpenSub('sajda') },
    { key: 'about', label: tt(lang, 'about_app'), Icon: Info, onClick: onOpenAbout },
    { key: 'share', label: tt(lang, 'share_app'), Icon: Share2, onClick: onShareApp },
    { key: 'priv', label: tt(lang, 'privacy_policy'), Icon: Lock, onClick: onOpenPrivacy },
  ];

  return (
    <div className="min-h-full flex flex-col bg-[var(--tint)]">
      <header
        className="mint-header px-4 pb-5"
        style={{ paddingTop: 'calc(var(--safe-t) + 10px)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onBackHome}
            aria-label={tt(lang, 'back_home')}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--green2)] hover:bg-white/40 transition-colors"
          >
            {isAr ? <ChevronRight className="w-6 h-6" /> : <ChevronLeft className="w-6 h-6" />}
          </button>
          <h1 className="text-base font-bold text-[var(--green2)]">{tt(lang, 'nav_more')}</h1>
          <span className="w-11" />
        </div>
      </header>

      <div className="flex-1 bg-[var(--bg)] rounded-t-[28px] -mt-2 px-4 pt-5 pb-24">
        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {items.map(({ key, label, value, Icon, onClick }) => (
            <button
              key={key}
              onClick={onClick}
              className="surah-card rounded-2xl px-4 min-h-[54px] flex items-center gap-3 text-start hover:border-[var(--green)]/40 active:scale-[0.99] transition-all"
            >
              <span className="w-8 h-8 rounded-full bg-[var(--mint)] text-[var(--green)] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </span>
              <span className="flex-1 text-sm font-semibold text-[var(--ink)]">{label}</span>
              {value && (
                <span className="text-xs font-bold text-[var(--green)] tabular-nums">{value}</span>
              )}
              {isAr ? (
                <ChevronLeft className="w-4 h-4 text-[var(--mute)] shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[var(--mute)] shrink-0" />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
