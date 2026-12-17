import type { QuranData, Surah, Ayah, TranslationCode } from './types';
import { stripBismillah } from './quranLib';

export const LS = {
  get<T>(k: string, d: T): T {
    try {
      const raw = localStorage.getItem(k);
      if (raw == null) return d;
      return JSON.parse(raw) as T;
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      // ignore quota errors
    }
  },
};

class QuranDB {
  private db: IDBDatabase | null = null;

  open(): Promise<void> {
    if (this.db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('alquran', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
        if (!req.result.objectStoreNames.contains('audio')) req.result.createObjectStore('audio');
      };
      req.onsuccess = () => {
        this.db = req.result;
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  }

  private req<T>(store: string, mode: IDBTransactionMode, fn: (os: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('DB not opened'));
        return;
      }
      const tx = this.db.transaction(store, mode);
      const r = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(r.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  get<T = unknown>(store: string, key: IDBValidKey): Promise<T | undefined> {
    return this.req(store, 'readonly', (o) => o.get(key));
  }

  set(store: string, key: IDBValidKey, val: unknown): Promise<IDBValidKey> {
    return this.req(store, 'readwrite', (o) => o.put(val, key));
  }

  setMany(store: string, entries: Array<{ key: IDBValidKey; val: unknown }>): Promise<void> {
    if (!entries.length) return Promise.resolve();
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('DB not opened'));
        return;
      }
      const tx = this.db.transaction(store, 'readwrite');
      const os = tx.objectStore(store);
      for (const { key, val } of entries) {
        os.put(val, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('Batch write failed'));
    });
  }

  del(store: string, key: IDBValidKey | IDBKeyRange): Promise<undefined> {
    return this.req(store, 'readwrite', (o) => o.delete(key));
  }

  keys(store: string, range?: IDBKeyRange): Promise<IDBValidKey[]> {
    return this.req(store, 'readonly', (o) => o.getAllKeys(range));
  }
}

export const DB = new QuranDB();

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function fetchJSON<T = any>(url: string, tries = 3): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as T;
    } catch (e) {
      attempt++;
      if (attempt >= tries) throw e;
      await sleep(700 * attempt);
    }
  }
}

export async function downloadQuran(): Promise<QuranData> {
  const j = await fetchJSON<any>('https://api.alquran.cloud/v1/quran/quran-uthmani');
  const surahs: Surah[] = [];
  const ayahs: QuranData['ayahs'] = [];
  j.data.surahs.forEach((s: any) => {
    surahs.push({
      n: s.number,
      name: s.name,
      en: s.englishName,
      tr: s.englishNameTranslation,
      type: s.revelationType,
      count: s.ayahs.length,
      start: s.ayahs[0].number,
    });
    s.ayahs.forEach((a: any) => {
      ayahs.push({
        n: a.number,
        s: s.number,
        a: a.numberInSurah,
        t: a.text,
        j: a.juz,
        p: a.page,
        h: a.hizbQuarter,
        sj: !!a.sajda,
      });
    });
  });
  if (ayahs.length !== 6236 || surahs.length !== 114) {
    throw new Error('Incomplete Quran dataset');
  }
  return { v: 1, surahs, ayahs };
}

export interface BuiltQuran {
  surahs: Surah[];
  ayahs: Ayah[];
  pages: Array<[number, number]>;
  juz: number[];
  hizb: number[];
}

export function buildQuranIndex(q: QuranData): BuiltQuran {
  const surahs = q.surahs;
  const ayahs: Ayah[] = q.ayahs.map((y) => ({
    ...y,
    x: stripBismillah(y.t, y.s, y.a),
  }));
  const pages: Array<[number, number]> = [];
  const juz: number[] = [];
  const hizb: number[] = [];

  for (let i = 0; i < ayahs.length; i++) {
    const p = ayahs[i].p;
    if (!pages[p]) pages[p] = [i, i];
    else pages[p][1] = i;
    if (juz[ayahs[i].j] === undefined) juz[ayahs[i].j] = i;
    if (hizb[ayahs[i].h] === undefined) hizb[ayahs[i].h] = i;
  }

  return { surahs, ayahs, pages, juz, hizb };
}

const TR_ED: Record<Exclude<TranslationCode, 'off'>, string> = {
  ar: 'ar.muyassar',
  ha: 'ha.gumi',
  en: 'en.sahih',
};

async function hausaFallback(surahs: Surah[]): Promise<string[]> {
  const arr = new Array<string>(6236).fill('');
  let s = 1;
  const worker = async (): Promise<void> => {
    while (s <= 114) {
      const n = s++;
      const j = await fetchJSON<any>(`https://quranenc.com/api/v1/translation/sura/hausa_gummi/${n}`);
      j.result.forEach((r: any) => {
        arr[surahs[n - 1].start - 1 + Number(r.aya) - 1] = r.translation;
      });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  if (arr.some((x) => !x)) throw new Error('incomplete');
  return arr;
}

export async function fetchAndStoreTranslation(
  code: TranslationCode,
  surahs: Surah[]
): Promise<string[] | null> {
  if (code === 'off') return null;
  const cached = await DB.get<string[]>('kv', `tr:${code}`);
  if (cached && cached.length === 6236) return cached;
  if (!navigator.onLine) throw new Error('offline');

  let arr: string[];
  try {
    const j = await fetchJSON<any>(`https://api.alquran.cloud/v1/quran/${TR_ED[code]}`);
    arr = [];
    j.data.surahs.forEach((s: any) => s.ayahs.forEach((a: any) => arr.push(a.text)));
    if (arr.length !== 6236) throw new Error('short');
  } catch (e) {
    if (code === 'ha') {
      arr = await hausaFallback(surahs);
    } else {
      throw e;
    }
  }

  await DB.set('kv', `tr:${code}`, arr);
  return arr;
}

export const BRS = [128, 64, 192, 48, 40, 32];
export const netAudioUrl = (rid: string, n: number, b: number) =>
  `https://cdn.islamic.network/quran/audio/${b}/${rid}/${n}.mp3`;

interface EveryAyahEntry {
  high: string;
  low: string;
  highMirror?: boolean;
  lowMirror?: boolean;
}

/**
 * Verified CORS-enabled (Access-Control-Allow-Origin: *) EveryAyah + QuranicAudio mirror folders
 * for all 19 Hafs reciters (tested across 001001, 002255, and 114006).
 */
export const EVERYAYAH_FOLDERS: Record<string, EveryAyahEntry> = {
  'ar.alafasy': { high: 'Alafasy_128kbps', low: 'Alafasy_64kbps', highMirror: true },
  'ar.abdurrahmaansudais': {
    high: 'Abdurrahmaan_As-Sudais_192kbps',
    low: 'Abdurrahmaan_As-Sudais_64kbps',
    highMirror: true,
  },
  'ar.saoodshuraym': { high: 'Saood_ash-Shuraym_128kbps', low: 'Saood_ash-Shuraym_64kbps', highMirror: true },
  'ar.abdulbasitmurattal': {
    high: 'Abdul_Basit_Murattal_192kbps',
    low: 'Abdul_Basit_Murattal_64kbps',
    highMirror: true,
    lowMirror: true,
  },
  'ar.husary': { high: 'Husary_128kbps', low: 'Husary_64kbps', highMirror: true, lowMirror: true },
  'ar.minshawi': {
    high: 'Minshawy_Murattal_128kbps',
    low: 'Minshawy_Murattal_128kbps',
    highMirror: true,
    lowMirror: true,
  },
  'ar.mahermuaiqly': { high: 'MaherAlMuaiqly128kbps', low: 'Maher_AlMuaiqly_64kbps', lowMirror: true },
  'ar.hudhaify': { high: 'Hudhaify_128kbps', low: 'Hudhaify_64kbps', highMirror: true },
  'ar.ahmedajamy': {
    high: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net',
    low: 'Ahmed_ibn_Ali_al-Ajamy_64kbps_QuranExplorer.Com',
  },
  'ar.muhammadayyoub': { high: 'Muhammad_Ayyoub_128kbps', low: 'Muhammad_Ayyoub_64kbps', highMirror: true },
  'ar.shaatree': { high: 'Abu_Bakr_Ash-Shaatree_128kbps', low: 'Abu_Bakr_Ash-Shaatree_64kbps', highMirror: true },
  'ar.hanirifai': { high: 'Hani_Rifai_192kbps', low: 'Hani_Rifai_64kbps', highMirror: true },
  'ar.abdullahbasfar': { high: 'Abdullah_Basfar_192kbps', low: 'Abdullah_Basfar_64kbps', highMirror: true },
  'ar.muhammadjibreel': { high: 'Muhammad_Jibreel_128kbps', low: 'Muhammad_Jibreel_64kbps', highMirror: true },
  'ar.aymanswoaid': { high: 'Ayman_Sowaid_64kbps', low: 'Ayman_Sowaid_64kbps', highMirror: true, lowMirror: true },
  'ar.ibrahimakhbar': { high: 'Ibrahim_Akhdar_32kbps', low: 'Ibrahim_Akhdar_32kbps' },
  'ar.husarymujawwad': { high: 'Husary_128kbps_Mujawwad', low: 'Husary_Mujawwad_64kbps', highMirror: true },
  'ar.minshawimujawwad': { high: 'Minshawy_Mujawwad_192kbps', low: 'Minshawy_Mujawwad_64kbps', highMirror: true },
  'ar.parhizgar': { high: 'Parhizgar_48kbps', low: 'Parhizgar_48kbps' },
};

export function ayahDownloadUrls(
  rid: string,
  surah: number,
  ayahInSurah: number,
  quality: 'low' | 'high',
  preferMirror = false
): string[] {
  const entry = EVERYAYAH_FOLDERS[rid];
  if (!entry) return [];
  const folder = quality === 'low' ? entry.low : entry.high;
  const hasMirror = quality === 'low' ? !!entry.lowMirror : !!entry.highMirror;
  const code = `${String(surah).padStart(3, '0')}${String(ayahInSurah).padStart(3, '0')}`;
  const primary = `https://everyayah.com/data/${folder}/${code}.mp3`;
  if (!hasMirror) return [primary];
  const mirror = `https://mirrors.quranicaudio.com/everyayah/${folder}/${code}.mp3`;
  return preferMirror ? [mirror, primary] : [primary, mirror];
}

