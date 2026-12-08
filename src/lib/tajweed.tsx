import React, { useState } from 'react';
import { DB, fetchJSON } from './db';

/**
 * Tajweed color & scholarly rule metadata.
 * Colors harmonize with the emerald/cream Mushaf palette while staying crystal clear in Light, Sepia, and Dark themes.
 */
export interface TajweedRuleMeta {
  code: string;
  ar: string;
  en: string;
  descAr: string;
  descEn: string;
  color: string;
  example: string;
  sampleAyahNum: number;
}

export const TAJWEED_RULES: TajweedRuleMeta[] = [
  {
    code: 'g',
    ar: 'غنة (حركتان)',
    en: 'Ghunnah (2 counts)',
    descAr: 'صوت رخيم يخرج من الخيشوم بمقدار حركتين عند النون والميم المشددتين.',
    descEn: 'Nasalized resonance held for 2 beats on doubled Noon (نّ) or Meem (مّ).',
    color: '#15803D',
    example: 'قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ',
    sampleAyahNum: 6231,
  },
  {
    code: 'f',
    ar: 'إخفاء حقيقي / شفوي',
    en: 'Ikhfa (Concealment)',
    descAr: 'النطق بالنون الساكنة أو التنوين بحالة بين الإظهار والإدغام مع بقاء الغنة عند ١٥ حرفاً، أو الميم عند الباء.',
    descEn: 'Soft nasal concealment of Noon Sakinah/Tanween before 15 letters, or Meem before Ba.',
    color: '#0284C7',
    example: 'مِن شَرِّ مَا خَلَقَ',
    sampleAyahNum: 6227,
  },
  {
    code: 'q',
    ar: 'قلقلة',
    en: 'Qalqalah (Echo)',
    descAr: 'اهتزاز المخرج عند النطق بأحد حروف (ق ط ب ج د) حال سكونها صغرى أو كبرى.',
    descEn: 'Crisp echoing bounce on Qaf, Ta, Ba, Jeem, or Dal when quiescent.',
    color: '#DC2626',
    example: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ',
    sampleAyahNum: 6222,
  },
  {
    code: 'n',
    ar: 'مد واجب / جائز / لازم',
    en: 'Madd (Elongation 4-6)',
    descAr: 'إطالة الصوت بحرف المد (ا و ي) بمقدار ٤-٥ حركات للمتصل والمنفصل و٦ حركات للازم.',
    descEn: 'Elongation of vowel letters for 4-5 counts (Muttasil/Munfasil) or 6 counts (Lazim).',
    color: '#D97706',
    example: 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ',
    sampleAyahNum: 7,
  },
  {
    code: 'i',
    ar: 'إقلاب',
    en: 'Iqlab (Conversion)',
    descAr: 'قلب النون الساكنة أو التنوين ميماً مخفاة بغنة عند حرف الباء.',
    descEn: 'Converting Noon Sakinah or Tanween into a soft Meem with Ghunnah before Ba (ب).',
    color: '#7C3AED',
    example: 'كَلَّا ۖ لَيُنۢبَذَنَّ فِي ٱلْحُطَمَةِ',
    sampleAyahNum: 6183,
  },
  {
    code: 'a',
    ar: 'إدغام بغنة / متماثلين',
    en: 'Idgham with Ghunnah',
    descAr: 'إدخال النون الساكنة أو التنوين في حروف (ينمو) أو الميم في الميم مع غنة حركتين.',
    descEn: 'Merging Noon Sakinah/Tanween into Ya, Noon, Meem, or Waw with 2-count Ghunnah.',
    color: '#0D9488',
    example: 'فَمَن يَعْمَلْ مِثْقَالَ ذَرَّةٍ خَيْرًا يَرَهُۥ',
    sampleAyahNum: 6145,
  },
  {
    code: 'u',
    ar: 'إدغام بغير غنة',
    en: 'Idgham without Ghunnah',
    descAr: 'إدخال النون الساكنة أو التنوين في اللام والراء إدغاماً كاملاً بلا غنة.',
    descEn: 'Complete merging of Noon Sakinah or Tanween into Lam (ل) or Ra (ر) without nasal sound.',
    color: '#64748B',
    example: 'وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ',
    sampleAyahNum: 6225,
  },
  {
    code: 'h',
    ar: 'همزة وصل / لام شمسية / صامت',
    en: 'Silent / Wasl / Shamsiyyah',
    descAr: 'حروف تُكتب ولا تُنطق في الوصل كهمزة الوصل واللام الشمسية والواو أو الألف الفارقة.',
    descEn: 'Letters silent during continuous recitation (Hamzat Wasl, Lam Shamsiyyah, silent Alef).',
    color: '#94A3B8',
    example: 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
    sampleAyahNum: 3,
  },
];

export const TAJWEED_MAP: Record<string, TajweedRuleMeta> = {
  g: TAJWEED_RULES[0],
  f: TAJWEED_RULES[1],
  c: TAJWEED_RULES[1],
  q: TAJWEED_RULES[2],
  n: TAJWEED_RULES[3],
  m: TAJWEED_RULES[3],
  o: TAJWEED_RULES[3],
  p: TAJWEED_RULES[3],
  i: TAJWEED_RULES[4],
  a: TAJWEED_RULES[5],
  w: TAJWEED_RULES[5],
  u: TAJWEED_RULES[6],
  h: TAJWEED_RULES[7],
  l: TAJWEED_RULES[7],
  s: TAJWEED_RULES[7],
};

/**
 * Fetches & caches the complete 6,236-ayah scholarly quran-tajweed annotations in IndexedDB.
 */
export async function fetchAndCacheTajweedTexts(): Promise<string[] | null> {
  const cached = await DB.get<string[]>('kv', 'tajweed.v1');
  if (cached && cached.length === 6236) return cached;
  if (!navigator.onLine) return null;

  try {
    const j = await fetchJSON<any>('https://api.alquran.cloud/v1/quran/quran-tajweed');
    const arr: string[] = [];
    j.data.surahs.forEach((s: any) => s.ayahs.forEach((a: any) => arr.push(a.text)));
    if (arr.length === 6236) {
      await DB.set('kv', 'tajweed.v1', arr);
      return arr;
    }
  } catch {
    // ignore offline errors; fallback engine handles colorization seamlessly
  }
  return null;
}

export interface TajweedSpan {
  text: string;
  rule?: TajweedRuleMeta;
}

/**
 * Parses AlQuran.cloud bracket syntax like:
 *   بِسْمِ [h:1[ٱ]للَّهِ [h:2[ٱ][l[ل]رَّحْمَ[n[ـٰ]نِ
 */
export function parseAlQuranTajweed(tagged: string): TajweedSpan[] {
  const out: TajweedSpan[] = [];
  let i = 0;
  let plain = '';

  const flushPlain = () => {
    if (plain) {
      out.push({ text: plain });
      plain = '';
    }
  };

  while (i < tagged.length) {
    if (tagged[i] === '[' && i + 2 < tagged.length && /[a-z]/i.test(tagged[i + 1])) {
      const code = tagged[i + 1].toLowerCase();
      const openIdx = tagged.indexOf('[', i + 2);
      const closeMeta = tagged.indexOf(']', i + 2);
      if (openIdx !== -1 && (closeMeta === -1 || openIdx < closeMeta)) {
        // Nested bracket `[code:meta[inner]]` -> read inner up to matching `]`
        let depth = 1;
        let j = openIdx + 1;
        while (j < tagged.length && depth > 0) {
          if (tagged[j] === '[') depth++;
          else if (tagged[j] === ']') depth--;
          j++;
        }
        const inner = tagged.slice(openIdx + 1, j - 1);
        const cleanInner = inner.replace(/\[[a-z](?::[^\[]+)?\[/gi, '').replace(/\]/g, '');
        flushPlain();
        if (cleanInner) {
          out.push({ text: cleanInner, rule: TAJWEED_MAP[code] });
        }
        i = j;
        continue;
      }
    }
    plain += tagged[i];
    i++;
  }
  flushPlain();
  return out;
}

/**
 * Algorithmic client-side Tajweed detector for any Arabic Qur'anic script (including Warsh, Qaloon, Duri, etc.).
 */
const DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/;
const SUKOON = '\u0652';
const SHADDAH = '\u0651';
const MADD_MARK = '\u0653';
const TANWEEN_RE = /[\u064B\u064C\u064D]/;
const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const IKHFA_LETTERS = new Set(['ت', 'ث', 'ج', 'د', 'ذ', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ف', 'ق', 'ك']);
const IDGHAM_GHUNNAH = new Set(['ي', 'ن', 'م', 'و']);
const IDGHAM_NO_GHUNNAH = new Set(['ل', 'ر']);

interface Cluster {
  base: string;
  marks: string;
  raw: string;
}

function splitClusters(text: string): Cluster[] {
  const clusters: Cluster[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (DIACRITICS_RE.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1].marks += ch;
      clusters[clusters.length - 1].raw += ch;
    } else {
      clusters.push({ base: ch, marks: '', raw: ch });
    }
  }
  return clusters;
}

export function analyzeArabicTajweed(text: string): TajweedSpan[] {
  const clusters = splitClusters(text);
  const out: TajweedSpan[] = [];

  const nextLetterIndex = (from: number) => {
    for (let k = from + 1; k < clusters.length; k++) {
      const b = clusters[k].base;
      if (b === ' ' || b === 'ٱ' || b === '\u0640') continue;
      if (/[\u0621-\u064A\u0671]/.test(b)) return k;
    }
    return -1;
  };

  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    let rule: TajweedRuleMeta | undefined;

    // 1. Hamzat al-Wasl
    if (c.base === 'ٱ') {
      rule = TAJWEED_MAP.h;
    }
    // 2. Ghunnah (Noon or Meem with Shaddah)
    else if ((c.base === 'ن' || c.base === 'م') && c.marks.includes(SHADDAH)) {
      rule = TAJWEED_MAP.g;
    }
    // 3. Madd with Madda sign (~)
    else if (c.marks.includes(MADD_MARK) || c.base === 'آ') {
      rule = TAJWEED_MAP.n;
    }
    // 4. Qalqalah (ق ط ب ج د with Sukoon or at end of ayah/word pause)
    else if (QALQALAH_LETTERS.has(c.base) && (c.marks.includes(SUKOON) || i === clusters.length - 1)) {
      rule = TAJWEED_MAP.q;
    }
    // 5. Noon Sakinah or Tanween rules
    else if (
      (c.base === 'ن' && (c.marks.includes(SUKOON) || c.marks === '')) ||
      TANWEEN_RE.test(c.marks)
    ) {
      const nxtIdx = nextLetterIndex(i);
      if (nxtIdx !== -1) {
        const nb = clusters[nxtIdx].base;
        if (nb === 'ب' || c.marks.includes('\u06E2')) {
          rule = TAJWEED_MAP.i; // Iqlab
        } else if (IDGHAM_GHUNNAH.has(nb)) {
          rule = TAJWEED_MAP.a; // Idgham with Ghunnah
        } else if (IDGHAM_NO_GHUNNAH.has(nb)) {
          rule = TAJWEED_MAP.u; // Idgham without Ghunnah
        } else if (IKHFA_LETTERS.has(nb)) {
          rule = TAJWEED_MAP.f; // Ikhfa Haqiqi
        }
      }
    }
    // 6. Meem Sakinah before ب (Ikhfa Shafawi) or م (Idgham Shafawi)
    else if (c.base === 'م' && (c.marks.includes(SUKOON) || c.marks === '')) {
      const nxtIdx = nextLetterIndex(i);
      if (nxtIdx !== -1) {
        const nb = clusters[nxtIdx].base;
        if (nb === 'ب') rule = TAJWEED_MAP.f;
        else if (nb === 'م') rule = TAJWEED_MAP.a;
      }
    }

    if (out.length > 0 && out[out.length - 1].rule?.code === rule?.code) {
      out[out.length - 1].text += c.raw;
    } else {
      out.push({ text: c.raw, rule });
    }
  }
  return out;
}

interface TajweedTextProps {
  text: string;
  taggedText?: string;
  enabled?: boolean;
  onRuleTap?: (rule: TajweedRuleMeta) => void;
}

export const TajweedText: React.FC<TajweedTextProps> = ({
  text,
  taggedText,
  enabled = true,
  onRuleTap,
}) => {
  if (!enabled) return <>{text}</>;

  const spans = taggedText ? parseAlQuranTajweed(taggedText) : analyzeArabicTajweed(text);

  return (
    <>
      {spans.map((sp, idx) =>
        sp.rule ? (
          <span
            key={idx}
            style={{ color: sp.rule.color }}
            title={`${sp.rule.ar} — ${sp.rule.descAr}`}
            onClick={
              onRuleTap
                ? (e) => {
                    e.stopPropagation();
                    onRuleTap(sp.rule!);
                  }
                : undefined
            }
          >
            {sp.text}
          </span>
        ) : (
          <React.Fragment key={idx}>{sp.text}</React.Fragment>
        )
      )}
    </>
  );
};

interface TajweedLegendBarProps {
  lang: 'ar' | 'en' | 'ha';
  compact?: boolean;
}

export const TajweedLegendBar: React.FC<TajweedLegendBarProps> = ({ lang, compact = false }) => {
  const [activeRule, setActiveRule] = useState<TajweedRuleMeta | null>(null);
  const isAr = lang === 'ar';

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap gap-1.5 ${compact ? 'justify-center' : ''}`}>
        {TAJWEED_RULES.map((r) => (
          <button
            key={r.code}
            type="button"
            onClick={() => setActiveRule((prev) => (prev?.code === r.code ? null : r))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--card)] border border-[var(--line)] text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--green)]/50 transition-colors"
          >
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
            <span>{isAr ? r.ar : r.en}</span>
          </button>
        ))}
      </div>
      {activeRule && (
        <div className="rounded-xl bg-[var(--mint)] border border-[var(--line)] p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold" style={{ color: activeRule.color }}>
              {isAr ? activeRule.ar : activeRule.en}
            </span>
            <span className="font-quran text-base text-[var(--ink)]" dir="rtl">
              {activeRule.example}
            </span>
          </div>
          <p className="text-[var(--mute)] mt-1 leading-relaxed">
            {isAr ? activeRule.descAr : activeRule.descEn}
          </p>
        </div>
      )}
    </div>
  );
};
