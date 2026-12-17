export type Lang = 'ar' | 'en' | 'ha';
export type ThemeMode = 'light' | 'sepia' | 'dark';
export type TranslationCode = 'off' | 'ar' | 'ha' | 'en';
export type AudioQuality = 'low' | 'high';
export type TabId = 'home' | 'index' | 'qibla' | 'more';
export type IndexTab = 'juz' | 'sura' | 'page' | 'hizb' | 'bm' | 'find';

export type RiwayahId =
  | 'hafs'
  | 'shubah'
  | 'warsh'
  | 'warsh_asbahani'
  | 'qaloon'
  | 'qaloon_nashit'
  | 'bazzi'
  | 'qunbul'
  | 'bazzi_qunbul'
  | 'duri_amr'
  | 'susi'
  | 'hisham'
  | 'ibn_dhakwan'
  | 'khalaf'
  | 'khallad'
  | 'abul_harith'
  | 'duri_kisai'
  | 'ibn_jammaz'
  | 'ibn_wardan'
  | 'yaqub'
  | 'khalaf_ashir';

export interface RiwayahReciter {
  id: string;
  ar: string;
  en: string;
  server: string; // ends with /
  timingReadId?: number;
  partialSurahs?: number[]; // if reciter only recorded a subset of surahs
}

export interface RiwayahInfo {
  id: RiwayahId;
  ar: string;
  en: string;
  imamAr: string;
  imamEn: string;
  summaryAr: string;
  summaryEn: string;
  usulNoteAr?: string;
  usulNoteEn?: string;
  fawazEdition?: string; // e.g. 'ara-quranwarsh'
  defaultReciter: RiwayahReciter;
  reciters: RiwayahReciter[];
}

export interface AyahTiming {
  ayah: number;
  start_time: number; // ms
  end_time: number; // ms
}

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
  riwayah: RiwayahId;
  riwayahReciterId: string;
  tajweed: boolean;
  riwayahMarks: boolean;
  ayahTracing?: boolean;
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
