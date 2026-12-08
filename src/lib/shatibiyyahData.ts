import { DB, fetchJSON } from './db';

export interface ShatibiyyahChapter {
  id: number;
  title: string;
  section: string;
  verse_start: number;
  verse_end: number;
  verse_count: number;
  intro?: string;
}

export interface ShatibiyyahVerse {
  n: number;
  ch: number;
  s: string;
  a: string;
  cid?: string;
}

export interface ShatibiyyahFullData {
  chapters: ShatibiyyahChapter[];
  verses: ShatibiyyahVerse[];
  commentaries: Record<string, string>;
  refs?: {
    individual_groups?: Array<{ code: string; imam: string; r1: string; r2: string }>;
    group_letters?: Array<{ sym: string; readers: string }>;
    word_symbols?: Array<{ sym: string; readers: string }>;
  };
}

export interface ShatibiyyahReciter {
  id: string;
  ar: string;
  en: string;
  styleAr: string;
  styleEn: string;
  trackCount: number;
  urlForTrack: (idx0: number) => string;
}

/**
 * 77 named chapter files matching chapters 1..77 of Matn Ash-Shatibiyyah.
 */
export const SHATIBIYYAH_AUDIO_FILES: string[] = [
  '01 - خطبة الكتاب.mp3',
  '02 - باب الاستعاذة.mp3',
  '03 - باب البسملة .mp3',
  '04 - سورة أم القرآن.mp3',
  '05 - باب الإدغام الكبير.mp3',
  '06 - باب إدغام الحرفين المتقاربين.mp3',
  '07 - باب هاء الكناية.mp3',
  '08 - باب المد والقصر.mp3',
  '09 - باب الهمزتين من كلمة.mp3',
  '10 - باب الهمزتين من كلمتين.mp3',
  '11 - باب الهمز المفرد.mp3',
  '12 - باب نقل حركة الهمزة.mp3',
  '13 - باب وقف حمزة وهشام على الهمز.mp3',
  '14 - باب الإظهار والإدغام.mp3',
  '15 - ذكر ذال إذ.mp3',
  '16 - ذكر دال قد.mp3',
  '17 - ذكر تاء التأنيث.mp3',
  '18 - ذكر لام هل وبل.mp3',
  '19 - باب اتفاقهم في إدغام إذ وقد وتاء التأنيث وهل وبل.mp3',
  '20 - باب حروف قربت مخارجها.mp3',
  '21 - باب أحكام النون الساكنة والتنوين.mp3',
  '22 - باب الفتح والإمالة وبين اللفظين.mp3',
  '23 - باب مذهب الكسائي في إمالة هاء التأنيث.mp3',
  '24 - باب مذاهبهم في الراءات.mp3',
  '25 - باب اللامات.mp3',
  '26 - باب الوقف على أواخر الكلم.mp3',
  '27 - باب الوقف على مرسوم الخط.mp3',
  '28 - باب مذابهم في ياءات الإضافة.mp3',
  '29 - باب ياءات الزوائد.mp3',
  '30 - فرش سورة البقرة.mp3',
  '31 - سورة آل عمران.mp3',
  '32 - سورة النساء.mp3',
  '33 - سورة المائدة.mp3',
  '34 - سورة الأنعام.mp3',
  '35 - سورة الأعراف.mp3',
  '36 - سورة الأنفال.mp3',
  '37 - سورة التوبة.mp3',
  '38 - سورة يونس.mp3',
  '39 - سورة هود.mp3',
  '40 - سورة يوسف.mp3',
  '41 - سورة الرعد.mp3',
  '42 - سورة إبراهيم.mp3',
  '43 - سورة الحجر.mp3',
  '44 - سورة النحل.mp3',
  '45 - سورة الإسراء.mp3',
  '46 - سورة الكهف.mp3',
  '47 - سورة مريم.mp3',
  '48 - سورة طه.mp3',
  '49 - سورة الأنبياء.mp3',
  '50 - سورة الحج.mp3',
  '51 - سورة المؤمنون.mp3',
  '52 - سورة النور.mp3',
  '53 - سورة الفرقان.mp3',
  '54 - سورة الشعراء.mp3',
  '55 - سورة النمل.mp3',
  '56 - سورة القصص.mp3',
  '57 - سورة العنكبوت.mp3',
  '58 - ومن سورة الروم إلى سورة سبأ.mp3',
  '59 - سورة سبأ وفاطر.mp3',
  '60 - سورة يس.mp3',
  '61 - سورة الصافات.mp3',
  '62 - سورة ص.mp3',
  '63 - سورة الزمر.mp3',
  '64 - سورة المؤمن.mp3',
  '65 - سورة فصلت.mp3',
  '66 - سورة الشورى والزخرف والدخان.mp3',
  '67 - سورة الشريعة والأحقاف.mp3',
  '68 - ومن سورة محمد إلى سورة الرحمن.mp3',
  '69 - سورة الرحمن.mp3',
  '70 - سورة الواقعة والحديد.mp3',
  '71 - ومن سورة المجادلة إلى سورة ن.mp3',
  '72 - من سورة ن إلى سورة القيامة.mp3',
  '73 - ومن سورة القيامة إلى سورة النبأ.mp3',
  '74 - ومن سورة النبأ إلى سورة العلق.mp3',
  '75 - ومن سورة العلق إلى آخر القرآن.mp3',
  '76 - باب التكبير.mp3',
  '77 - باب مخارج الحروف وصفاتها.mp3',
];

const EXTRA_SHATIBIYYAH_TITLES: Record<number, string> = {
  77: '78 - باب خاتمة الشاطبية',
  78: '79 - خاتمة حرز الأماني',
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const pad3 = (n: number) => String(n).padStart(3, '0');

/**
 * 6 Verified Complete Archive.org Matn Ash-Shatibiyyah Reciters (live-verified audio/mpeg).
 */
export const SHATIBIYYAH_RECITERS: ShatibiyyahReciter[] = [
  {
    id: 'munshid',
    ar: 'الشيخ محمد المنشد',
    en: 'Sheikh Muhammad Al-Munshid',
    styleAr: 'قراءة منغّمة متقنة · ٧٧ باباً',
    styleEn: 'Melodic Classical Recitation · 77 Tracks',
    trackCount: 77,
    urlForTrack: (idx0) => {
      const safe = Math.min(Math.max(0, idx0), SHATIBIYYAH_AUDIO_FILES.length - 1);
      return `https://archive.org/download/ramy_30/${encodeURIComponent(SHATIBIYYAH_AUDIO_FILES[safe])}`;
    },
  },
  {
    id: 'ayman',
    ar: 'د. أيمن رشدي سويد',
    en: 'Dr. Ayman Rushdi Suwayd',
    styleAr: 'تحقيق تعليمي متقن · ٧٧ باباً',
    styleEn: 'Scholarly Instructional · 77 Tracks',
    trackCount: 77,
    urlForTrack: (idx0) => {
      const n = Math.min(Math.max(1, idx0 + 1), 77);
      return `https://archive.org/download/shatibiyyah_ayman/${pad2(n)}.mp3`;
    },
  },
  {
    id: 'sofi',
    ar: 'الشيخ عبد الرشيد صوفي',
    en: 'Sheikh Abdul Rashid Sufi',
    styleAr: 'إلقاء رصين خاشع · ٧٧ باباً',
    styleEn: 'Measured Reverent Style · 77 Tracks',
    trackCount: 77,
    urlForTrack: (idx0) => {
      const n = Math.min(Math.max(1, idx0 + 1), 77);
      return `https://archive.org/download/shatibiyyah_sofi/${pad2(n)}.mp3`;
    },
  },
  {
    id: 'afasy',
    ar: 'الشيخ مشاري راشد العفاسي',
    en: 'Sheikh Mishary Alafasy',
    styleAr: 'صوت نديّ مشهور · ٧٧ باباً',
    styleEn: 'Clear Melodious Voice · 77 Tracks',
    trackCount: 77,
    urlForTrack: (idx0) => {
      const n = Math.min(Math.max(1, idx0 + 1), 77);
      return `https://archive.org/download/shatibiyyah_afasy/${pad2(n)}.mp3`;
    },
  },
  {
    id: 'yaser',
    ar: 'الشيخ ياسر سلامة',
    en: 'Sheikh Yasser Salamah',
    styleAr: 'نظم تعليمي واضح · ٧٧ باباً',
    styleEn: 'Clear Didactic Recitation · 77 Tracks',
    trackCount: 77,
    urlForTrack: (idx0) => {
      const n = Math.min(Math.max(1, idx0 + 1), 77);
      return `https://archive.org/download/shatibiyyah_yaser/${pad2(n)}.mp3`;
    },
  },
  {
    id: 'abunoor',
    ar: 'الشيخ هاشم أبو نور',
    en: 'Sheikh Hashim Abu Noor',
    styleAr: 'متن كامل منسّق · ٧٩ مقطعاً',
    styleEn: 'Complete Structured Matn · 79 Tracks',
    trackCount: 79,
    urlForTrack: (idx0) => {
      const n = Math.min(Math.max(1, idx0 + 1), 79);
      return `https://archive.org/download/2.Herz_Al_Ameni_uP_bY_mUSLEm/${pad3(n)}_uP_bY_mUSLEm.mp3`;
    },
  },
];

export const SHATIBIYYAH_DEFAULT_RECITER_ID = 'abunoor';

export function shatibiyyahReciterOf(reciterId?: string): ShatibiyyahReciter {
  return (
    SHATIBIYYAH_RECITERS.find((r) => r.id === reciterId) ||
    SHATIBIYYAH_RECITERS.find((r) => r.id === SHATIBIYYAH_DEFAULT_RECITER_ID) ||
    SHATIBIYYAH_RECITERS[0]
  );
}

export function shatibiyyahTrackTitle(trackIdx0: number, reciterId?: string): string {
  const rec = shatibiyyahReciterOf(reciterId);
  const clamped = Math.min(Math.max(0, trackIdx0), rec.trackCount - 1);
  if (rec.id === 'abunoor') {
    if (clamped === 0) return '00 - المقدمة الصوتية';
    if (clamped === 78) return '78 - باب خاتمة الشاطبية';
    const fileTitle = SHATIBIYYAH_AUDIO_FILES[clamped - 1];
    if (fileTitle) return fileTitle.replace('.mp3', '');
  }
  if (clamped < SHATIBIYYAH_AUDIO_FILES.length) {
    return SHATIBIYYAH_AUDIO_FILES[clamped].replace('.mp3', '');
  }
  return EXTRA_SHATIBIYYAH_TITLES[clamped] || `${clamped + 1}`;
}

export function shatibiyyahAudioUrl(trackIdx0: number, reciterId = 'abunoor'): string {
  return shatibiyyahReciterOf(reciterId).urlForTrack(trackIdx0);
}

export function matchAudioTrackForChapter(chapterId: number, reciterId?: string): number {
  const rec = shatibiyyahReciterOf(reciterId);
  if (rec.id === 'abunoor') {
    if (chapterId <= 1) return 1; // 002_uP_bY_mUSLEm.mp3 = مقدمة المتن (Chapter 1)
    if (chapterId >= 78) return 78; // 079_uP_bY_mUSLEm.mp3 = الخاتمة (Chapter 78)
    return Math.min(78, Math.max(1, chapterId));
  }
  if (chapterId <= 1) return 0;
  return Math.min(chapterId - 1, Math.max(0, rec.trackCount - 1));
}

export function matchChapterForTrack(trackIdx0: number, reciterId?: string): number {
  const rec = shatibiyyahReciterOf(reciterId);
  if (rec.id === 'abunoor') {
    if (trackIdx0 <= 1) return 1;
    return Math.min(78, trackIdx0);
  }
  return Math.min(77, Math.max(1, trackIdx0 + 1));
}

export const SHATIBIYYAH_FALLBACK: ShatibiyyahFullData = {
  chapters: [
    { id: 1, title: 'باب التقديم للشاطبية وبيان رموزها', section: 'osool', verse_start: 1, verse_end: 5, verse_count: 5 },
    { id: 2, title: 'باب الاستعاذة', section: 'osool', verse_start: 95, verse_end: 97, verse_count: 3 },
  ],
  verses: [
    { n: 1, ch: 1, s: 'بَدَأْتُ بِبِسْمِ اللهِ فيِ النَّظْمِ أوَّلاَ', a: 'تَبَارَكَ رَحْمَاناً رَحِيماً وَمَوْئِلَا' },
    { n: 2, ch: 1, s: 'وَثَنَّيْتُ صَلَّى اللهُ رَبِّي عَلَى الِرَّضَا', a: 'مُحَمَّدٍ الْمُهْدى إلَى النَّاسِ مُرْسَلَا' },
    { n: 3, ch: 1, s: 'وَعِتْرَتِهِ ثُمَّ الصَّحَابَةِ ثُمَّ مَنْ', a: 'تَلاَهُمْ عَلَى الإِحْسَانِ بِالْخَيْرِ وُبَّلَا' },
    { n: 4, ch: 1, s: 'وَثَلَّثْتُ أَنَّ الْحَمْدَ لِلَّهِ دَائِماً', a: 'وَمَا لَيْسَ مَبْدُوءًا بِهِ أَجْذَمُ الْعُلَا' },
    { n: 5, ch: 1, s: 'وَبَعْدُ فَحَبْلُ اللهِ فِينَا كِتَابُهُ', a: 'فَجَاهِدْ بِهِ حَبْلَ الْعِدَا مُتَحَبِّلَا' },
    { n: 95, ch: 2, s: 'إِذَا مَا أَرَدْتَ الدَّهْرَ تَقْرَأُ فَاسْتَعِذْ', a: 'جِهَاراً مِنَ الشَّيْطَانِ بِاللهِ مُسْجَلَا' },
    { n: 96, ch: 2, s: 'عَلَى مَا أَتَى فِي النَّحْلِ يُسْراً وَإِنْ تَزِدْ', a: 'لِرَبِّكَ تَنْزِيهاً فَلَسْتَ مُجَهَّلَا' },
  ],
  commentaries: {},
  refs: {
    individual_groups: [
      { code: 'أبج', imam: 'نافع المدني (ا)', r1: 'قالون (ب)', r2: 'ورش (ج)' },
      { code: 'دهز', imam: 'ابن كثير المكي (د)', r1: 'البزي (ه)', r2: 'قنبل (ز)' },
      { code: 'حطي', imam: 'أبو عمرو البصري (ح)', r1: 'الدوري (ط)', r2: 'السوسي (ي)' },
      { code: 'كلم', imam: 'ابن عامر الشامي (ك)', r1: 'هشام (ل)', r2: 'ابن ذكوان (م)' },
      { code: 'نصع', imam: 'عاصم الكوفي (ن)', r1: 'شعبة (ص)', r2: 'حفص (ع)' },
      { code: 'فضق', imam: 'حمزة الكوفي (ف)', r1: 'خلف (ض)', r2: 'خلاد (ق)' },
      { code: 'رست', imam: 'الكسائي الكوفي (ر)', r1: 'أبو الحارث (س)', r2: 'الدوري (ت)' },
    ],
  },
};

export async function fetchAndCacheShatibiyyah(): Promise<ShatibiyyahFullData> {
  const cached = await DB.get<ShatibiyyahFullData>('kv', 'shatibiyyah.v1');
  if (cached && cached.verses && cached.verses.length > 500) return cached;
  if (!navigator.onLine) return cached || SHATIBIYYAH_FALLBACK;

  try {
    const raw = await fetchJSON<any>(
      'https://cdn.jsdelivr.net/gh/ibra700m/Shatibiyyah@main/shatibiyyah_full.json'
    );
    if (raw && Array.isArray(raw.chapters) && Array.isArray(raw.verses)) {
      const compact: ShatibiyyahFullData = {
        chapters: raw.chapters,
        verses: raw.verses.map((v: any) => ({
          n: v.n,
          ch: v.ch,
          s: v.s,
          a: v.a,
          cid: v.cid,
        })),
        commentaries: raw.commentaries || {},
        refs: raw.refs,
      };
      await DB.set('kv', 'shatibiyyah.v1', compact);
      return compact;
    }
  } catch {
    // fallback cleanly
  }
  return cached || SHATIBIYYAH_FALLBACK;
}
