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
