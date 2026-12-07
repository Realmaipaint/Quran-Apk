export type Lang = 'ar' | 'en' | 'ha';
export type ThemeMode = 'light' | 'sepia' | 'dark';
export type TranslationCode = 'off' | 'ar' | 'ha' | 'en';
export type AudioQuality = 'low' | 'high';
export type TabId = 'home' | 'index' | 'qibla' | 'more';
export type IndexTab = 'juz' | 'sura' | 'page' | 'hizb' | 'bm' | 'find';

export interface Surah {
  n: number;
  name: string;
  en: string;
  tr: string;
  type: string;
  count: number;
  start: number;
}

export interface Ayah {
  n: number;
  s: number;
  a: number;
  t: string;
  x: string;
  j: number;
  p: number;
  h: number;
  sj: boolean;
}

export interface QuranData {
  v: number;
  surahs: Surah[];
  ayahs: Array<{
    n: number;
    s: number;
    a: number;
    t: string;
    j: number;
    p: number;
    h: number;
    sj: boolean;
  }>;
}

export interface AppSettings {
  lang: Lang;
  reciter: string;
  quality: AudioQuality;
  tr: TranslationCode;
  theme: ThemeMode;
  fs: number;
  rate: number;
  repeat: number;
  loop: boolean;
  next: boolean;
  method: string;
  goal: number;
  v3?: number;
}

export interface LocationData {
  lat: number;
  lng: number;
  name: string;
}

export interface ReadProgress {
  days: Record<string, number[]>;
  all: number[];
  khatma?: number;
}

export interface TasbihState {
  k: number;
  count: number;
  day: Record<string, number>;
}

export interface Reciter {
  id: string;
  ar: string;
  en: string;
}

export interface DownloadJob {
  rid: string;
  label: string;
  total: number;
  done: number;
  cancel: boolean;
  err: 'quota' | 'net' | null;
  failed: number;
}
