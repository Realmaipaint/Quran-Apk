import type { Reciter } from './types';

const R = Math.PI / 180;
export const KAABA = { lat: 21.4225241, lng: 39.8261818 };

export function qiblaBearing(lat: number, lng: number): number {
  const p1 = lat * R;
  const p2 = KAABA.lat * R;
  const dl = (KAABA.lng - lng) * R;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return ((Math.atan2(y, x) / R) + 360) % 360;
}

export function distanceKm(lat: number, lng: number): number {
  const p1 = lat * R;
  const p2 = KAABA.lat * R;
  const dp = p2 - p1;
  const dl = (KAABA.lng - lng) * R;
  const a =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface PrayerMethod {
  n: string;
  ar: string;
  fajr: number;
  isha?: number;
  ishaMin?: number;
}

export const METHODS: Record<string, PrayerMethod> = {
  MWL: { n: 'Muslim World League', ar: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
  Egypt: { n: 'Egyptian General Authority', ar: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  Makkah: { n: 'Umm al-Qura (Makkah)', ar: 'أم القرى (مكة المكرمة)', fajr: 18.5, ishaMin: 90 },
  Karachi: { n: 'Karachi', ar: 'جامعة العلوم الإسلامية بكراتشي', fajr: 18, isha: 18 },
  ISNA: { n: 'ISNA (North America)', ar: 'الجمعية الإسلامية لأمريكا الشمالية', fajr: 15, isha: 15 },
};

function fix(a: number, b: number) {
  const res = a - b * Math.floor(a / b);
  return res < 0 ? res + b : res;
}
const dsin = (d: number) => Math.sin(d * R);
const dcos = (d: number) => Math.cos(d * R);
const dtan = (d: number) => Math.tan(d * R);
const darcsin = (x: number) => Math.asin(x) / R;
const darccos = (x: number) => Math.acos(x) / R;
const darctan2 = (y: number, x: number) => Math.atan2(y, x) / R;
const darccot = (x: number) => Math.atan(1 / x) / R;

function julian(y: number, m: number, d: number): number {
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPosition(jd: number) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = fix(darctan2(dcos(e) * dsin(L), dcos(L)) / 15, 24);
  return { decl: darcsin(dsin(e) * dsin(L)), eqt: q / 15 - RA };
}

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export const ORDER: PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function prayerTimes(
  date: Date,
  lat: number,
  lng: number,
  methodKey: string,
  asrFactor = 1
): Record<PrayerKey, Date> {
  const m = METHODS[methodKey] || METHODS.MWL;
  const tz = -date.getTimezoneOffset() / 60;
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);

  const midDay = (t: number) => fix(12 - sunPosition(jd + t).eqt, 24);
  const angleTime = (angle: number, t: number, ccw: boolean) => {
    const decl = sunPosition(jd + t).decl;
    const v = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
    if (v > 1 || v < -1) return NaN;
    const tt = darccos(v) / 15;
    return midDay(t) + (ccw ? -tt : tt);
  };
  const asrTime = (t: number) => {
    const decl = sunPosition(jd + t).decl;
    const angle = -darccot(asrFactor + dtan(Math.abs(lat - decl)));
    return angleTime(angle, t, false);
  };

  const p: Record<PrayerKey, number> = {
    fajr: 5 / 24,
    sunrise: 6 / 24,
    dhuhr: 12 / 24,
    asr: 13 / 24,
    maghrib: 18 / 24,
    isha: 18 / 24,
  };
  let h: Record<PrayerKey, number> = { ...p };
  for (let i = 0; i < 2; i++) {
    h = {
      fajr: angleTime(m.fajr, p.fajr, true),
      sunrise: angleTime(0.833, p.sunrise, true),
      dhuhr: midDay(p.dhuhr),
      asr: asrTime(p.asr),
      maghrib: angleTime(0.833, p.maghrib, false),
      isha: m.ishaMin ? 0 : angleTime(m.isha ?? 17, p.isha, false),
    };
    for (const k of ORDER) p[k] = h[k] / 24;
  }
  const adj = tz - lng / 15;
  for (const key of ORDER) h[key] += adj;
  h.dhuhr += 1 / 60;
  if (m.ishaMin) h.isha = h.maghrib + m.ishaMin / 60;

  const base = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const out = {} as Record<PrayerKey, Date>;
  for (const name of ORDER) out[name] = new Date(base + h[name] * 3600000);
  return out;
}

export function nextPrayer(now: Date, lat: number, lng: number, methodKey: string) {
  const today = prayerTimes(now, lat, lng, methodKey);
  const names: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const name of names) {
    if (today[name] > now) return { name, time: today[name] };
  }
  const tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  const t2 = prayerTimes(tmr, lat, lng, methodKey);
  return { name: 'fajr' as PrayerKey, time: t2.fajr };
}

export function normalizeArabic(s: string): string {
  return String(s)
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08D3-\u08FF]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

const BSM = 'بسم الله الرحمن الرحيم';

export function stripBismillah(text: string, surah: number, ayah: number): string {
  if (ayah !== 1 || surah === 1 || surah === 9) return text;
  const words = text.split(' ');
  if (words.length > 4 && normalizeArabic(words.slice(0, 4).join(' ')) === BSM) {
    return words.slice(4).join(' ');
  }
  return text;
}

export function toAr(n: number | string): string {
  return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

export function hizbInfo(hq: number) {
  return { hizb: Math.ceil(hq / 4), part: ((hq - 1) % 4) + 1 };
}

function pad(n: number) {
  return (n < 10 ? '0' : '') + n;
}
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shortArabicSurahName(name: string): string {
  const w = name.split(' ');
  return w.length > 1 && normalizeArabic(w[0]) === 'سوره' ? w.slice(1).join(' ') : name;
}

/**
 * Returns the PUA Unicode character pair for sura_names.woff2:
 * \uE000 = "سورة" calligraphy, and \uE000 + BCD(surahNumber) = calligraphic Surah name.
 */
export function getSurahCalligraphyChars(surahNumber: number): { prefix: string; nameChar: string } {
  const padded = String(surahNumber).padStart(3, '0');
  const codePoint = 0xe000 + parseInt(padded, 16);
  return {
    prefix: String.fromCharCode(0xe000),
    nameChar: String.fromCharCode(codePoint),
  };
}

export const RECITERS: Reciter[] = [
  { id: 'ar.alafasy', ar: 'مشاري راشد العفاسي', en: 'Mishary Rashid Alafasy' },
  { id: 'ar.abdurrahmaansudais', ar: 'عبد الرحمن السديس', en: 'Abdurrahman As-Sudais' },
  { id: 'ar.saoodshuraym', ar: 'سعود الشريم', en: 'Saud Ash-Shuraim' },
  { id: 'ar.abdulbasitmurattal', ar: 'عبد الباسط عبد الصمد', en: 'Abdul Basit Abdus-Samad' },
  { id: 'ar.husary', ar: 'محمود خليل الحصري', en: 'Mahmoud Khalil Al-Husary' },
  { id: 'ar.minshawi', ar: 'محمد صديق المنشاوي', en: 'Muhammad Siddiq Al-Minshawi' },
  { id: 'ar.mahermuaiqly', ar: 'ماهر المعيقلي', en: 'Maher Al-Muaiqly' },
  { id: 'ar.hudhaify', ar: 'علي الحذيفي', en: 'Ali Al-Hudhaify' },
  { id: 'ar.ahmedajamy', ar: 'أحمد بن علي العجمي', en: 'Ahmed Al-Ajamy' },
  { id: 'ar.muhammadayyoub', ar: 'محمد أيوب', en: 'Muhammad Ayyoub' },
  { id: 'ar.shaatree', ar: 'أبو بكر الشاطري', en: 'Abu Bakr Ash-Shatri' },
  { id: 'ar.hanirifai', ar: 'هاني الرفاعي', en: 'Hani Ar-Rifai' },
  { id: 'ar.abdullahbasfar', ar: 'عبد الله بصفر', en: 'Abdullah Basfar' },
  { id: 'ar.muhammadjibreel', ar: 'محمد جبريل', en: 'Muhammad Jibreel' },
  { id: 'ar.aymanswoaid', ar: 'أيمن سويد (المعلم)', en: "Ayman Suwayd (Mu'allim)" },
  { id: 'ar.ibrahimakhbar', ar: 'إبراهيم الأخضر', en: 'Ibrahim Al-Akhdar' },
  { id: 'ar.husarymujawwad', ar: 'محمود الحصري (المجود)', en: 'Al-Husary (Mujawwad)' },
  { id: 'ar.minshawimujawwad', ar: 'محمد المنشاوي (المجود)', en: 'Al-Minshawi (Mujawwad)' },
  { id: 'ar.parhizgar', ar: 'شهريار برهيزكار', en: 'Shahriar Parhizgar' },
];

export const recOf = (id: string): Reciter => RECITERS.find((r) => r.id === id) || RECITERS[0];

export const CITIES: Array<[string, string, number, number]> = [
  ['مكة المكرمة', 'Makkah', 21.4225, 39.8262],
  ['المدينة المنورة', 'Madinah', 24.4672, 39.6111],
  ['الرياض', 'Riyadh', 24.7136, 46.6753],
  ['القاهرة', 'Cairo', 30.0444, 31.2357],
  ['كانو', 'Kano', 12.0022, 8.592],
  ['أبوجا', 'Abuja', 9.0765, 7.3986],
  ['لاغوس', 'Lagos', 6.5244, 3.3792],
  ['كادونا', 'Kaduna', 10.5105, 7.4165],
  ['صكتو', 'Sokoto', 13.0059, 5.2476],
  ['كاتسينا', 'Katsina', 12.9908, 7.6018],
  ['زاريا', 'Zaria', 11.0855, 7.7199],
  ['مايدوغوري', 'Maiduguri', 11.8311, 13.151],
  ['باوتشي', 'Bauchi', 10.3158, 9.8442],
  ['غومبي', 'Gombe', 10.2897, 11.1673],
  ['جوس', 'Jos', 9.8965, 8.8583],
  ['إيبادان', 'Ibadan', 7.3775, 3.947],
  ['إيلورين', 'Ilorin', 8.4966, 4.5421],
  ['مينا', 'Minna', 9.6139, 6.5569],
  ['بيرنين كيبي', 'Birnin Kebbi', 12.4539, 4.1975],
  ['دوتسي', 'Dutse', 11.7594, 9.3389],
  ['يولا', 'Yola', 9.2035, 12.4954],
  ['نيامي', 'Niamey', 13.5116, 2.1254],
  ['أكرا', 'Accra', 5.6037, -0.187],
  ['إسطنبول', 'Istanbul', 41.0082, 28.9784],
];

export const TASBIH_PRESETS: Array<[string, string, number]> = [
  ['سُبْحَانَ ٱللَّهِ', 'SubhanAllah', 33],
  ['ٱلْحَمْدُ لِلَّهِ', 'Alhamdulillah', 33],
  ['ٱللَّهُ أَكْبَرُ', 'Allahu Akbar', 34],
  ['لَا إِلَٰهَ إِلَّا ٱللَّهُ', 'La ilaha illallah', 100],
  ['أَسْتَغْفِرُ ٱللَّهَ', 'Astaghfirullah', 100],
  ['ٱللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ', 'Salati ga Annabi ﷺ', 100],
];

export const ARABIC_SURAH_TRANSLATIONS: Record<string, string> = {
  Meccan: 'مكية',
  Medinan: 'مدنية',
};

export function dayAyahNumber(): number {
  const d = new Date();
  const seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
  return (((seed * 2654435761) >>> 0) % 6236) + 1;
}
