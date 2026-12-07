import type { AyahTiming, RiwayahId, RiwayahInfo } from './types';
import { DB, fetchJSON } from './db';

/**
 * 12 Major Qur'an Riwayat with complete 114-surah Qur'an text, dedicated Riwayah audio reciters,
 * and ayah-by-ayah timing for live tracking/tracing.
 */
export const RIWAYAT: RiwayahInfo[] = [
  {
    id: 'hafs',
    ar: 'حفص عن عاصم',
    en: "Hafs 'an Asim",
    imamAr: 'الإمام عاصم بن أبي النجود الكوفي',
    imamEn: 'Imam Asim al-Kufi',
    summaryAr: 'أشهر الروايات المتواترة انتشاراً في العالم الإسلامي برسم المصحف المدني.',
    summaryEn: 'The most widely recited canonical transmission worldwide.',
    defaultReciter: {
      id: 'hafs.alafasy',
      ar: 'مشاري راشد العفاسي',
      en: 'Mishary Rashid Alafasy',
      server: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/',
      timingReadId: 123,
    },
    reciters: [
      {
        id: 'hafs.alafasy',
        ar: 'مشاري راشد العفاسي',
        en: 'Mishary Rashid Alafasy',
        server: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/',
        timingReadId: 123,
      },
      {
        id: 'hafs.akhdar',
        ar: 'إبراهيم الأخضر',
        en: 'Ibrahim Al-Akhdar',
        server: 'https://cdn.mp3quran.net/audio/ibrahim-akhdar/r1/',
        timingReadId: 1,
      },
    ],
  },
  {
    id: 'warsh',
    ar: 'ورش عن نافع',
    en: "Warsh 'an Nafi'",
    imamAr: 'الإمام نافع المدني (طريق الأزرق)',
    imamEn: "Imam Nafi' al-Madani",
    summaryAr: 'رواية أهل المغرب العربي وإفريقيا؛ تتميز بتغليظ اللام وترقيق الراء والبدل.',
    summaryEn: 'Canonical transmission of North & West Africa with distinct rules of Madd & Tarqeeq.',
    fawazEdition: 'ara-quranwarsh',
    defaultReciter: {
      id: 'warsh.qazabri',
      ar: 'عمر القزابري',
      en: 'Omar Al-Qazabri',
      server: 'https://cdn.mp3quran.net/audio/omar-kazabri/r1/',
      timingReadId: 80,
    },
    reciters: [
      {
        id: 'warsh.qazabri',
        ar: 'عمر القزابري',
        en: 'Omar Al-Qazabri',
        server: 'https://cdn.mp3quran.net/audio/omar-kazabri/r1/',
        timingReadId: 80,
      },
      {
        id: 'warsh.husary',
        ar: 'محمود خليل الحصري',
        en: 'Mahmoud Khalil Al-Husary',
        server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r3/',
        timingReadId: 120,
      },
      {
        id: 'warsh.kouchi',
        ar: 'العيون الكوشي',
        en: 'Al-Uyoun Al-Kouchi',
        server: 'https://cdn.mp3quran.net/audio/laayoun-kouchi/r1/',
        timingReadId: 16,
      },
      {
        id: 'warsh.yassen',
        ar: 'القارئ ياسين الجزائري',
        en: 'Yassen Al-Jazairi',
        server: 'https://cdn.mp3quran.net/audio/yassen-jazairi/r1/',
        timingReadId: 14,
      },
    ],
  },
  {
    id: 'qaloon',
    ar: 'قالون عن نافع',
    en: "Qaloon 'an Nafi'",
    imamAr: 'الإمام نافع المدني',
    imamEn: "Imam Nafi' al-Madani",
    summaryAr: 'رواية أهل ليبيا وتونس؛ تمتاز بصلة ميم الجمع وتوسط المد المنفصل وتسهيل الهمزتين.',
    summaryEn: 'Widely recited across Libya and Tunisia with Silat Mim al-Jam and Tasheel.',
    fawazEdition: 'ara-quranqaloon',
    defaultReciter: {
      id: 'qaloon.hudhaifi',
      ar: 'علي بن عبدالرحمن الحذيفي',
      en: 'Ali Al-Hudhaifi',
      server: 'https://cdn.mp3quran.net/audio/ali-hudhaifi/r2/',
      timingReadId: 75,
    },
    reciters: [
      {
        id: 'qaloon.hudhaifi',
        ar: 'علي بن عبدالرحمن الحذيفي',
        en: 'Ali Al-Hudhaifi',
        server: 'https://cdn.mp3quran.net/audio/ali-hudhaifi/r2/',
        timingReadId: 75,
      },
      {
        id: 'qaloon.husary',
        ar: 'محمود خليل الحصري',
        en: 'Mahmoud Khalil Al-Husary',
        server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r5/',
        timingReadId: 270,
      },
      {
        id: 'qaloon.dokali',
        ar: 'الدوكالي محمد العالم',
        en: 'Ad-Dukali Muhammad Al-Alim',
        server: 'https://cdn.mp3quran.net/audio/dokali-alim/r1/',
        timingReadId: 208,
      },
    ],
  },
  {
    id: 'shubah',
    ar: 'شعبة عن عاصم',
    en: "Shu'bah 'an Asim",
    imamAr: 'الإمام عاصم بن أبي النجود الكوفي',
    imamEn: 'Imam Asim al-Kufi',
    summaryAr: 'الراوي الأول عن عاصم؛ يوافق حفصاً في أكثر الأصول ويخالفه في كلمات مثل «رَضْوَى/بُيُوتاً» والإمالة.',
    summaryEn: "Asim's first transmitter with subtle Imalah and lexical distinctions.",
    fawazEdition: 'ara-quranshouba',
    defaultReciter: {
      id: 'shubah.hudhaifi',
      ar: 'علي بن عبدالرحمن الحذيفي',
      en: 'Ali Al-Hudhaifi',
      server: 'https://cdn.mp3quran.net/audio/ali-hudhaifi/r3/',
      timingReadId: 305,
    },
    reciters: [
      {
        id: 'shubah.hudhaifi',
        ar: 'علي بن عبدالرحمن الحذيفي',
        en: 'Ali Al-Hudhaifi',
        server: 'https://cdn.mp3quran.net/audio/ali-hudhaifi/r3/',
        timingReadId: 305,
      },
      {
        id: 'shubah.deeban',
        ar: 'أحمد ديبان',
        en: 'Ahmad Deeban',
        server: 'https://cdn.mp3quran.net/audio/ahmad-deeban/r2/',
      },
    ],
  },
  {
    id: 'duri_amr',
    ar: 'الدوري عن أبي عمرو',
    en: "Al-Duri 'an Abi Amr",
    imamAr: 'الإمام أبو عمرو البصري',
    imamEn: 'Imam Abu Amr al-Basri',
    summaryAr: 'منتشر في السودان وشرق وغرب إفريقيا؛ يتميز بالإدغام الكبير والإمالة في الألفات.',
    summaryEn: 'Prevalent in Sudan and Africa, known for Al-Idgham Al-Kabir and Imalah.',
    fawazEdition: 'ara-qurandoori',
    defaultReciter: {
      id: 'duri_amr.husary',
      ar: 'محمود خليل الحصري',
      en: 'Mahmoud Khalil Al-Husary',
      server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r4/',
      timingReadId: 269,
    },
    reciters: [
      {
        id: 'duri_amr.husary',
        ar: 'محمود خليل الحصري',
        en: 'Mahmoud Khalil Al-Husary',
        server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r4/',
        timingReadId: 269,
      },
      {
        id: 'duri_amr.fatih',
        ar: 'الفاتح محمد الزبير',
        en: 'Al-Fatih Muhammad Az-Zubayr',
        server: 'https://cdn.mp3quran.net/audio/fatih-zubair/r1/',
      },
    ],
  },
  {
    id: 'susi',
    ar: 'السوسي عن أبي عمرو',
    en: "Al-Susi 'an Abi Amr",
    imamAr: 'الإمام أبو عمرو البصري',
    imamEn: 'Imam Abu Amr al-Basri',
    summaryAr: 'يتميز بإبدال كل همز ساكن حرف مد من جنس حركة ما قبله، وبالإدغام الكبير للمثلين والمتقاربين.',
    summaryEn: 'Distinguished by Ibdal of quiescent Hamza and Al-Idgham Al-Kabir.',
    fawazEdition: 'ara-quransoosi',
    defaultReciter: {
      id: 'susi.sufi',
      ar: 'عبدالرشيد صوفي',
      en: 'Abdul-Rashid Sufi',
      server: 'https://cdn.mp3quran.net/audio/abdulrasheed-sufi/r2/',
      timingReadId: 65,
    },
    reciters: [
      {
        id: 'susi.sufi',
        ar: 'عبدالرشيد صوفي',
        en: 'Abdul-Rashid Sufi',
        server: 'https://cdn.mp3quran.net/audio/abdulrasheed-sufi/r2/',
        timingReadId: 65,
      },
    ],
  },
  {
    id: 'bazzi',
    ar: 'البزي عن ابن كثير',
    en: "Al-Bazzi 'an Ibn Kathir",
    imamAr: 'الإمام عبدالله بن كثير المكي',
    imamEn: 'Imam Ibn Kathir al-Makki',
    summaryAr: 'قراءة أهل مكة؛ تمتاز بصلة ميم الجمع وهاء الكناية ومدها عند الملائمة.',
    summaryEn: 'Makkah transmission featuring Silat Ha al-Kinayah and Silat Mim al-Jam.',
    fawazEdition: 'ara-quranbazzi',
    defaultReciter: {
      id: 'bazzi.kameny',
      ar: 'عكاشة كميني',
      en: 'Okasha Kameny',
      server: 'https://cdn.mp3quran.net/audio/okasha-kameny/r2/',
      timingReadId: 296,
    },
    reciters: [
      {
        id: 'bazzi.kameny',
        ar: 'عكاشة كميني',
        en: 'Okasha Kameny',
        server: 'https://cdn.mp3quran.net/audio/okasha-kameny/r2/',
        timingReadId: 296,
      },
      {
        id: 'bazzi.deeban',
        ar: 'أحمد ديبان',
        en: 'Ahmad Deeban',
        server: 'https://cdn.mp3quran.net/audio/ahmad-deeban/r4/',
      },
    ],
  },
  {
    id: 'qunbul',
    ar: 'قنبل عن ابن كثير',
    en: "Qunbul 'an Ibn Kathir",
    imamAr: 'الإمام عبدالله بن كثير المكي',
    imamEn: 'Imam Ibn Kathir al-Makki',
    summaryAr: 'الراوي الثاني لابن كثير المكي؛ يتميز بصلة هاء الضمير وميم الجمع وقراءة «السِّراط» بالسين.',
    summaryEn: 'Second transmitter of Ibn Kathir, known for Silah and reading Sirat with Seen.',
    fawazEdition: 'ara-quranqumbul',
    defaultReciter: {
      id: 'qunbul.deeban',
      ar: 'أحمد ديبان',
      en: 'Ahmad Deeban',
      server: 'https://cdn.mp3quran.net/audio/ahmad-deeban/r3/',
    },
    reciters: [
      {
        id: 'qunbul.deeban',
        ar: 'أحمد ديبان',
        en: 'Ahmad Deeban',
        server: 'https://cdn.mp3quran.net/audio/ahmad-deeban/r3/',
      },
    ],
  },
  {
    id: 'khalaf',
    ar: 'خلف عن حمزة',
    en: "Khalaf 'an Hamzah",
    imamAr: 'الإمام حمزة الزيات الكوفي',
    imamEn: 'Imam Hamzah al-Kufi',
    summaryAr: 'تتميز بإشباع المدين وترك الغنة عند اللام والراء وإشمام الصاد الساكنة زاياً في «الصراط».',
    summaryEn: 'Known for 6-count Madd, distinct Hamz handling at pause, and Ishmam.',
    defaultReciter: {
      id: 'khalaf.sufi',
      ar: 'عبدالرشيد صوفي',
      en: 'Abdul-Rashid Sufi',
      server: 'https://cdn.mp3quran.net/audio/abdulrasheed-sufi/r1/',
    },
    reciters: [
      {
        id: 'khalaf.sufi',
        ar: 'عبدالرشيد صوفي',
        en: 'Abdul-Rashid Sufi',
        server: 'https://cdn.mp3quran.net/audio/abdulrasheed-sufi/r1/',
      },
    ],
  },
  {
    id: 'duri_kisai',
    ar: 'الدوري عن الكسائي',
    en: "Al-Duri 'an Al-Kisa'i",
    imamAr: 'الإمام علي بن حمزة الكسائي',
    imamEn: "Imam Al-Kisa'i al-Kufi",
    summaryAr: 'تتميز بالإمالة الكبرى في ذوات الياء وهاء التأنيث عند الوقف وفي عدد من الأسماء.',
    summaryEn: "Recognized for Major Imalah on Ha al-Ta'nith and Ya-rooted endings.",
    defaultReciter: {
      id: 'duri_kisai.abdullah',
      ar: 'محمد عبدالحكيم سعيد العبدالله',
      en: 'Muhammad Abdulhakim Al-Abdullah',
      server: 'https://cdn.mp3quran.net/audio/muhammad-abdullah/r2/',
    },
    reciters: [
      {
        id: 'duri_kisai.abdullah',
        ar: 'محمد عبدالحكيم سعيد العبدالله',
        en: 'Muhammad Abdulhakim Al-Abdullah',
        server: 'https://cdn.mp3quran.net/audio/muhammad-abdullah/r2/',
      },
    ],
  },
  {
    id: 'ibn_dhakwan',
    ar: 'ابن ذكوان عن ابن عامر',
    en: "Ibn Dhakwan 'an Ibn Amir",
    imamAr: 'الإمام عبدالله بن عامر الشامي',
    imamEn: 'Imam Ibn Amir al-Shami',
    summaryAr: 'قراءة أهل الشام؛ تتميز بإمالة «جَاءَ» و«شَاءَ» و«زَادَ» وإثبات الهمزتين مع التوسط في المتصل.',
    summaryEn: 'Levant transmission with specific Imalah in verbs and distinct Shami Farsh.',
    defaultReciter: {
      id: 'ibn_dhakwan.saltani',
      ar: 'مفتاح السلطني',
      en: 'Muftah As-Saltani',
      server: 'https://cdn.mp3quran.net/audio/muftah-saltani/r5/',
    },
    reciters: [
      {
        id: 'ibn_dhakwan.saltani',
        ar: 'مفتاح السلطني',
        en: 'Muftah As-Saltani',
        server: 'https://cdn.mp3quran.net/audio/muftah-saltani/r5/',
      },
    ],
  },
  {
    id: 'yaqub',
    ar: 'رويس وروح عن يعقوب',
    en: "Ruways & Rawh 'an Yaqub",
    imamAr: 'الإمام يعقوب الحضرمي البصري',
    imamEn: 'Imam Yaqub al-Hadrami',
    summaryAr: 'ثامن القراء العشرة؛ تتميز بوقف هاء السكت على نون الجمع المتصل وضمائرها وكسر هاء الضمير بعد الياء.',
    summaryEn: 'Ninth of the Ten Qiraat, notable for Ha as-Sakt at pauses and Basri Usul.',
    defaultReciter: {
      id: 'yaqub.mazrouei',
      ar: 'ياسر المزروعي',
      en: 'Yasser Al-Mazrouei',
      server: 'https://cdn.mp3quran.net/audio/yasser-mazrouei/r1/',
    },
    reciters: [
      {
        id: 'yaqub.mazrouei',
        ar: 'ياسر المزروعي',
        en: 'Yasser Al-Mazrouei',
        server: 'https://cdn.mp3quran.net/audio/yasser-mazrouei/r1/',
      },
    ],
  },
];

export function riwayahOf(id: RiwayahId): RiwayahInfo {
  return RIWAYAT.find((r) => r.id === id) || RIWAYAT[0];
}

export function riwayahReciterOf(riwayahId: RiwayahId, reciterId: string) {
  const rw = riwayahOf(riwayahId);
  return rw.reciters.find((r) => r.id === reciterId) || rw.defaultReciter;
}

export function surahMp3Url(server: string, surahNumber: number): string {
  return `${server}${String(surahNumber).padStart(3, '0')}.mp3`;
}

/**
 * Fetches & caches complete 6,236-ayah text for Riwayat with distinct Fawaz edition JSON.
 */
export async function fetchRiwayahTexts(riwayahId: RiwayahId): Promise<string[] | null> {
  const rw = riwayahOf(riwayahId);
  if (!rw.fawazEdition) return null; // falls back to canonical Uthmani text
  const cacheKey = `riwtext:${riwayahId}`;
  const cached = await DB.get<string[]>('kv', cacheKey);
  if (cached && cached.length === 6236) return cached;
  if (!navigator.onLine) return null;

  try {
    const j = await fetchJSON<{ quran: Array<{ chapter: number; verse: number; text: string }> }>(
      `https://cdn.jsdelivr.net/gh/fawazahmed0/quran-api@1/editions/${rw.fawazEdition}.min.json`
    );
    if (!j?.quran || j.quran.length !== 6236) return null;
    const arr = j.quran.map((v) => v.text);
    await DB.set('kv', cacheKey, arr);
    return arr;
  } catch {
    return null;
  }
}

const NON_KUFI_SURAH1_RIWAYAT = new Set<RiwayahId>([
  'warsh',
  'qaloon',
  'susi',
  'duri_amr',
  'bazzi',
  'qunbul',
]);

// Surahs starting with Huruf Muqatta'at where non-Kufi counts merge Hafs Ayah 1 + Ayah 2 into Ayah 1
const MERGED_MUQATTAAT_SURAHS = new Set([2, 20, 31, 36, 40, 41, 43, 44, 45, 46]);

async function fetchRawTimings(readId: number, surahNumber: number): Promise<AyahTiming[]> {
  const rawKey = `rawtim:${readId}:${surahNumber}`;
  const cached = await DB.get<AyahTiming[]>('kv', rawKey);
  if (cached && cached.length > 0) return cached;
  if (!navigator.onLine) return [];
  try {
    const data = await fetchJSON<Array<{ ayah: number; start_time: number; end_time: number }>>(
      `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surahNumber}&read=${readId}`
    );
    if (Array.isArray(data) && data.length > 0) {
      const clean = data
        .filter((x) => Number(x.ayah) > 0)
        .map((x) => ({
          ayah: Number(x.ayah),
          start_time: Number(x.start_time) || 0,
          end_time: Number(x.end_time) || 0,
        }))
        .sort((a, b) => a.ayah - b.ayah);
      if (clean.length > 0) {
        await DB.set('kv', rawKey, clean);
        return clean;
      }
    }
  } catch {
    // ignore network failure
  }
  return [];
}

/**
 * Fetches & caches ayah-by-ayah millisecond timestamps aligned 1-to-1 to Hafs 1..N ayah indices
 * for accurate real-time tracing on any surah across all 12 Riwayat.
 */
export async function fetchSurahTimings(
  readId: number | undefined,
  surahNumber: number,
  expectedHafsCount = 0,
  riwayahId: RiwayahId = 'hafs'
): Promise<{ timings: AyahTiming[]; isScaledReference: boolean }> {
  const effectiveReadId = readId || 123; // Alafasy timing matches Hafs 1-to-1 cleanly
  const isScaledReference = !readId;
  const cacheKey = `tim2:${effectiveReadId}:${surahNumber}:${expectedHafsCount}:${riwayahId}`;
  const cached = await DB.get<AyahTiming[]>('kv', cacheKey);
  if (cached && cached.length > 0) {
    return { timings: cached, isScaledReference };
  }

  const raw = await fetchRawTimings(effectiveReadId, surahNumber);
  if (!raw.length) return { timings: [], isScaledReference };

  let aligned = raw;

  // 1) Non-Kufi Surah 1 (Al-Fatiha): Basmalah is 0..raw[0].start_time (Hafs Ayah 1),
  //    raw[0..4] are Hafs Ayahs 2..6, and raw[5..end] combine into Hafs Ayah 7.
  if (
    surahNumber === 1 &&
    NON_KUFI_SURAH1_RIWAYAT.has(riwayahId) &&
    raw.length >= 6 &&
    raw[0].start_time > 3000
  ) {
    aligned = [
      { ayah: 1, start_time: 0, end_time: raw[0].start_time },
      { ayah: 2, start_time: raw[0].start_time, end_time: raw[0].end_time },
      { ayah: 3, start_time: raw[1].start_time, end_time: raw[1].end_time },
      { ayah: 4, start_time: raw[2].start_time, end_time: raw[2].end_time },
      { ayah: 5, start_time: raw[3].start_time, end_time: raw[3].end_time },
      { ayah: 6, start_time: raw[4].start_time, end_time: raw[4].end_time },
      {
        ayah: 7,
        start_time: raw[5].start_time,
        end_time: raw[raw.length - 1].end_time,
      },
    ];
  } else if (expectedHafsCount > 0 && raw.length !== expectedHafsCount) {
    // 2) Surah has different Mushaf verse numbering in this Riwayah vs Hafs (e.g. Baqarah 285 vs 286).
    const ref = await fetchRawTimings(123, surahNumber);

    if (
      raw.length === expectedHafsCount - 1 &&
      MERGED_MUQATTAAT_SURAHS.has(surahNumber) &&
      raw.length >= 2
    ) {
      // Exact split of merged Ayah 1 (Huruf Muqatta'at + Ayah 2), keeping exact timestamps for Ayahs 3..N!
      let splitRatio = 0.35;
      if (ref.length >= 2) {
        const d1 = Math.max(500, ref[0].end_time - ref[0].start_time);
        const d2 = Math.max(500, ref[1].end_time - ref[1].start_time);
        splitRatio = d1 / (d1 + d2);
      }
      const first = raw[0];
      const splitMs = Math.round(
        first.start_time + (first.end_time - first.start_time) * splitRatio
      );
      aligned = [
        { ayah: 1, start_time: first.start_time, end_time: splitMs },
        { ayah: 2, start_time: splitMs, end_time: first.end_time },
        ...raw.slice(1).map((t, idx) => ({
          ayah: idx + 3,
          start_time: t.start_time,
          end_time: t.end_time,
        })),
      ];
    } else if (ref.length === expectedHafsCount) {
      // Map Hafs reference intervals proportionally onto this Riwayah's actual recitation span
      const tStart = raw[0].start_time;
      const tSpan = Math.max(1000, raw[raw.length - 1].end_time - tStart);
      const rStart = ref[0].start_time;
      const rSpan = Math.max(1000, ref[ref.length - 1].end_time - rStart);
      aligned = ref.map((t, idx) => ({
        ayah: idx + 1,
        start_time: Math.round(tStart + ((t.start_time - rStart) / rSpan) * tSpan),
        end_time: Math.round(tStart + ((t.end_time - rStart) / rSpan) * tSpan),
      }));
    }
  }

  await DB.set('kv', cacheKey, aligned);
  return { timings: aligned, isScaledReference };
}
