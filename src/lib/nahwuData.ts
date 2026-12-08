import { DB } from './db';

export interface NahwuChapter {
  id: string;
  num: number;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  bodyAr: string;
  bodyEn: string;
  exampleIrabAr: string;
  ayahNum: number;
}

export const NAHWU_CHAPTERS: NahwuChapter[] = [
  {
    id: 'kalam',
    num: 1,
    titleAr: 'أقسام الكلمة وعلامات الإعراب',
    titleEn: 'Word Classes & Case Markings (I’rab)',
    summaryAr: 'الاسم والفعل والحرف، وعلامات الرفع والنصب والجر والجزم الأصلية والفرعية.',
    bodyAr:
      'ينقسم اللفظ القرآني إلى اسم وفعل وحرف. الأسماء تُرفع بالضمة (أو الواو في جمع المذكر والأسماء الخمسة، والألف في المثنى)، وتُنصب بالفتحة (أو الألف والياء والكسرة لجمع المؤنث)، وتُجر بالكسرة (أو الياء والفتحة للممنوع من الصرف).',
    bodyEn:
      'Arabic words divide into Noun (Ism), Verb (Fi’l), and Particle (Harf). Nouns inflect for Nominative (Raf’), Accusative (Nasb), and Genitive (Jarr).',
    exampleIrabAr: 'بِسْمِ: جار ومجرور بالكسرة · اللَّهِ: لفظ الجلالة مضاف إليه مجرور · الرَّحْمَٰنِ الرَّحِيمِ: نعتان مجروران.',
    ayahNum: 1,
  },
  {
    id: 'jumlah_ismiyyah',
    num: 2,
    titleAr: 'الجملة الاسمية (المبتدأ والخبر)',
    titleEn: 'Nominal Sentence (Mubtada & Khabar)',
    summaryAr: 'أركان الجملة الاسمية وأحوال الخبر مفرداً وجملةً وشبه جملة.',
    bodyAr:
      'تتكون الجملة الاسمية من مبتدأ مرفوع يبتدأ به الكلام، وخبر مرفوع يتمم الفائدة. وقد يأتي الخبر مفرداً نحو «ٱللَّهُ خَٰلِقُ كُلِّ شَىْءٍ» أو شبه جملة نحو «ٱلْحَمْدُ لِلَّهِ».',
    bodyEn:
      'A nominal sentence starts with a subject (Mubtada, nominative) completed by a predicate (Khabar, nominative or prepositional phrase).',
    exampleIrabAr: 'الْحَمْدُ: مبتدأ مرفوع بالضمة · لِلَّهِ: جار ومجرور متعلقان بمحذوف خبر · رَبِّ: نعت أو بدل مجرور.',
    ayahNum: 2,
  },
  {
    id: 'nawasih',
    num: 3,
    titleAr: 'النواسخ (كان وأخواتها وإنّ وأخواتها)',
    titleEn: 'Kana & Inna Sisters in the Qur’an',
    summaryAr: 'رفع المبتدأ ونصب الخبر مع «كان»، ونصب الاسم ورفع الخبر مع «إنّ».',
    bodyAr:
      '«كان وأخواتها» أفعال ناسخة ترفع المبتدأ اسماً لها وتنصب الخبر نحو «وَكَانَ ٱللَّهُ غَفُورًا رَّحِيمًا». أما «إنّ وأخواتها» (إنّ، أنّ، كأنّ، لكنّ، ليت، لعلّ) فتنصب المبتدأ وترفع الخبر نحو «إِنَّ ٱللَّهَ عَلَىٰ كُلِّ شَىْءٍ قَدِيرٌ».',
    bodyEn:
      'Kana & its sisters place the subject in Raf’ and predicate in Nasb. Inna & its sisters place the subject in Nasb and predicate in Raf’.',
    exampleIrabAr: 'إِنَّ: حرف توكيد ونصب · اللَّهَ: اسم إنّ منصوب بالفتحة · قَدِيرٌ: خبر إنّ مرفوع بالضمة.',
    ayahNum: 27,
  },
  {
    id: 'jumlah_filiyyah',
    num: 4,
    titleAr: 'الجملة الفعلية (الفعل والفاعل والمفعول به)',
    titleEn: 'Verbal Sentence (Verb, Subject & Object)',
    summaryAr: 'بناء الماضي والأمر، إعراب المضارع، رفع الفاعل، ونصب المفعول به.',
    bodyAr:
      'الفعل الماضي مبني على الفتح أو الضم أو السكون، والأمر مبني على ما يُجزم به مضارعه. والمضارع مرفوع ما لم يسبقه ناصب (أن، لن، كي، إذن، حتى، لام التعليل) أو جازم (لم، لمّا، لام الأمر، لا الناهية، أدوات الشرط).',
    bodyEn:
      'Past & imperative verbs are indeclinable (Mabni). Imperfect verbs take Raf’ unless preceded by Nasb or Jazm particles. The doer (Fa’il) takes Raf’, the object (Maf’ul bihi) takes Nasb.',
    exampleIrabAr: 'إِيَّاكَ: ضمير منفصل مبني في محل نصب مفعول به مقدم · نَعْبُدُ: فعل مضارع مرفوع بالضمة والفاعل مستتر وجوباً «نحن».',
    ayahNum: 5,
  },
  {
    id: 'mansubat',
    num: 5,
    titleAr: 'المنصوبات (الحال والتمييز والمفعول المطلق ولأجله)',
    titleEn: 'Accusatives: Hal, Tamyiz, Absolute Object',
    summaryAr: 'إعراب المفعول المطلق، المفعول لأجله، الظرف، الحال، والتمييز في الآيات.',
    bodyAr:
      'الحال اسم نكرة منصوب يبين هيئة صاحبه عند وقوع الفعل نحو «وَادْعُوهُ خَوْفًا وَطَمَعًا». والتمييز يرفع الإبهام نحو «أَحَدَ عَشَرَ كَوْكَبًا». والمفعول المطلق يؤكد الفعل نحو «وَكَلَّمَ ٱللَّهُ مُوسَىٰ تَكْلِيمًا».',
    bodyEn:
      'Hal describes state; Tamyiz specifies quantity or ratio; Maf’ul Mutlaq emphasizes verb action; Zarf marks time or place.',
    exampleIrabAr: 'هُدًى: حال أو خبر لمبتدأ محذوف منصوب بفتحة مقدرة · لِلْمُتَّقِينَ: جار ومجرور بالياء لأنه جمع مذكر سالم.',
    ayahNum: 9,
  },
  {
    id: 'tawabi',
    num: 6,
    titleAr: 'التوابع والإضافة والنداء والشرط',
    titleEn: 'Appositives, Idafah, Vocative & Conditional',
    summaryAr: 'النعت، العطف، التوكيد، البدل، المضاف والمضاف إليه، وأسلوب النداء والشرط.',
    bodyAr:
      'التوابع أربعة تتبع ما قبلها في الإعراب: النعت، والعطف (بالواو والفاء وثم وأو)، والتوكيد، والبدل مثل «صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ». والنداء يُنصب إذا كان مضافاً نحو «رَبَّنَا» أو يُبنى على ما يرفع به إن كان مفرداً علمًا.',
    bodyEn:
      'Tawabi’ (Adjective, Conjunction, Emphasis, Apposition) inherit the exact case of their antecedent. Idafah links noun to genitive Mudaf Ilayh.',
    exampleIrabAr: 'ٱهْدِنَا: فعل دعاء وأمر مبني على حذف حرف العلة و(نا) مفعول أول · ٱلصِّرَٰطَ: مفعول ثانٍ منصوب · ٱلْمُسْتَقِيمَ: نعت منصوب.',
    ayahNum: 6,
  },
];

export interface MorphSegment {
  form: string;
  tag: string;
  feat: string;
}

export interface WordIrab {
  wordIndex: number;
  arabic: string;
  posAr: string;
  posEn: string;
  caseAr: string;
  rootAr?: string;
  detailAr: string;
}

const POS_AR: Record<string, [string, string]> = {
  N: ['اسم', 'Noun'],
  PN: ['اسم علم', 'Proper Noun'],
  V: ['فعل', 'Verb'],
  P: ['حرف', 'Particle'],
  PRON: ['ضمير', 'Pronoun'],
  REL: ['اسم موصول', 'Relative Pronoun'],
  DEM: ['اسم إشارة', 'Demonstrative'],
  ADJ: ['صفة / نعت', 'Adjective'],
  COND: ['أداة شرط', 'Conditional'],
  NEG: ['حرف نفي', 'Negation'],
  INTG: ['استفهام', 'Interrogative'],
  CONJ: ['حرف عطف', 'Conjunction'],
  DET: ['أل التعريف', 'Definite Article'],
  PREP: ['حرف جر', 'Preposition'],
};

function parseMorphLineFeature(segTag: string, feat: string) {
  const parts = feat.split('|');
  let posAr = POS_AR[segTag]?.[0] || 'كلمة';
  let posEn = POS_AR[segTag]?.[1] || 'Word';
  let caseAr = '';
  let rootAr = '';
  const extra: string[] = [];

  for (const p of parts) {
    if (p.startsWith('ROOT:')) rootAr = p.slice(5);
    else if (p === 'NOM') caseAr = 'مرفوع';
    else if (p === 'ACC') caseAr = 'منصوب';
    else if (p === 'GEN') caseAr = 'مجرور';
    else if (p === 'JUS') caseAr = 'مجزوم';
    else if (p === 'SUBJ') caseAr = 'منصوب';
    else if (p === 'IMPF') {
      posAr = 'فعل مضارع';
      posEn = 'Imperfect Verb';
    } else if (p === 'PERF') {
      posAr = 'فعل ماضٍ مبني';
      posEn = 'Perfect Verb';
    } else if (p === 'IMPV') {
      posAr = 'فعل أمر مبني';
      posEn = 'Imperative Verb';
    } else if (p === 'PASS') extra.push('مبني للمجهول');
    else if (p === 'PN') {
      posAr = 'اسم علم';
      posEn = 'Proper Noun';
    } else if (p === 'ADJ') extra.push('نعت/صفة');
    else if (p === 'PRON') {
      posAr = 'ضمير';
      posEn = 'Pronoun';
    } else if (p === 'REL') {
      posAr = 'اسم موصول';
      posEn = 'Relative Pronoun';
    } else if (p === 'DEM') {
      posAr = 'اسم إشارة';
      posEn = 'Demonstrative';
    } else if (p === 'M') extra.push('مذكر');
    else if (p === 'F') extra.push('مؤنث');
    else if (p === 'P' && segTag === 'N') extra.push('جمع');
    else if (p === 'D') extra.push('مثنى');
    else if (p === 'ACT|PCPL' || p === 'PCPL') extra.push('اسم فاعل/مشتق');
    else if (p === 'PASS|PCPL') extra.push('اسم مفعول');
    else if (p === 'DET') extra.push('معرّف بأل');
  }

  if (!caseAr) {
    if (segTag === 'P' || feat.includes('PERF') || feat.includes('IMPV') || feat.includes('PRON')) {
      caseAr = 'مبني';
    } else if (feat.includes('IMPF')) {
      caseAr = 'مرفوع (ما لم يسبقه ناصب أو جازم)';
    }
  }

  const detailAr = [posAr, caseAr, ...extra].filter(Boolean).join(' · ');
  return { posAr, posEn, caseAr, rootAr, detailAr };
}

let memoryMorphIndex: Map<string, WordIrab[]> | null = null;
let loadingPromise: Promise<Map<string, WordIrab[]> | null> | null = null;

function buildMorphMap(rawText: string): Map<string, WordIrab[]> {
  const grouped = new Map<string, Map<number, MorphSegment[]>>();
  const lines = rawText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line[0] === '#') continue;
    const cols = line.split('\t');
    if (cols.length < 4) continue;
    const loc = cols[0].split(':');
    if (loc.length < 4) continue;
    const ayahKey = `${loc[0]}:${loc[1]}`;
    const wordIdx = Number(loc[2]);
    let wMap = grouped.get(ayahKey);
    if (!wMap) {
      wMap = new Map();
      grouped.set(ayahKey, wMap);
    }
    let arr = wMap.get(wordIdx);
    if (!arr) {
      arr = [];
      wMap.set(wordIdx, arr);
    }
    arr.push({ form: cols[1], tag: cols[2], feat: cols[3] });
  }

  const out = new Map<string, WordIrab[]>();
  grouped.forEach((wMap, ayahKey) => {
    const words: WordIrab[] = [];
    Array.from(wMap.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([wIdx, segs]) => {
        const arabic = segs.map((s) => s.form).join('');
        // Pick primary stem segment (non-DET / non-CONJ prefix preferred)
        const mainSeg =
          segs.find((s) => s.tag !== 'P' || !s.feat.includes('DET')) || segs[segs.length - 1];
        const parsed = parseMorphLineFeature(mainSeg.tag, mainSeg.feat);
        const prefixSegs = segs.filter((s) => s !== mainSeg && s.feat.includes('PREF'));
        const suffixPron = segs.find((s) => s !== mainSeg && s.feat.includes('PRON'));
        let detail = parsed.detailAr;
        if (prefixSegs.some((s) => s.feat.startsWith('P|PREF'))) {
          detail = `سبقه حرف جر/عطف (${prefixSegs.map((s) => s.form).join('')}) · ${detail}`;
        }
        if (suffixPron) {
          detail += ` + ضمير متصل (${suffixPron.form})`;
        }
        words.push({
          wordIndex: wIdx,
          arabic,
          posAr: parsed.posAr,
          posEn: parsed.posEn,
          caseAr: parsed.caseAr,
          rootAr: parsed.rootAr,
          detailAr: detail,
        });
      });
    out.set(ayahKey, words);
  });
  return out;
}

export async function ensureQuranMorphology(): Promise<Map<string, WordIrab[]> | null> {
  if (memoryMorphIndex) return memoryMorphIndex;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      let raw = await DB.get<string>('kv', 'nahwu.morph.v1');
      if (!raw && navigator.onLine) {
        const res = await fetch(
          'https://cdn.jsdelivr.net/gh/mustafa0x/quran-morphology@master/quran-morphology.txt'
        );
        if (res.ok) {
          raw = await res.text();
          if (raw && raw.length > 500000) {
            await DB.set('kv', 'nahwu.morph.v1', raw);
          }
        }
      }
      if (raw) {
        memoryMorphIndex = buildMorphMap(raw);
        return memoryMorphIndex;
      }
    } catch {
      // fallback to offline syntactic tagger below
    }
    return null;
  })();

  const res = await loadingPromise;
  loadingPromise = null;
  return res;
}

const PREPOSITIONS = new Set(['من', 'إلى', 'عن', 'على', 'في', 'رب', 'ب', 'ل', 'ك', 'حتي', 'حتى']);
const INNA_SISTERS = new Set(['إن', 'أن', 'كأن', 'لكن', 'ليت', 'لعل']);
const RELATIVE_PRONOUNS = new Set(['الذي', 'التي', 'الذين', 'اللائي', 'اللاتي', 'ما', 'من']);
const DEMONSTRATIVES = new Set(['هذا', 'هذه', 'ذلك', 'تلك', 'أولئك', 'هؤلاء']);

const stripDiac = (s: string) =>
  s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[ٱإأآ]/g, 'ا').trim();

/**
 * Guaranteed offline syntactic & diacritic-based I'rab analyzer when corpus is still downloading.
 */
export function analyzeAyahNahwuOffline(ayahText: string): WordIrab[] {
  const words = ayahText
    .replace(/[\u06D6-\u06ED]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  return words.map((w, idx) => {
    const bare = stripDiac(w);
    let posAr = 'اسم / كلمة';
    let posEn = 'Word';
    let caseAr = 'مبني';
    const last = w[w.length - 1] || '';

    if (PREPOSITIONS.has(bare)) {
      posAr = 'حرف جر';
      posEn = 'Preposition';
      caseAr = 'حرف مبني لا محل له من الإعراب';
    } else if (INNA_SISTERS.has(bare)) {
      posAr = 'حرف ناسخ';
      posEn = 'Inna Particle';
      caseAr = 'ينصب الاسم ويرفع الخبر';
    } else if (RELATIVE_PRONOUNS.has(bare)) {
      posAr = 'اسم موصول';
      posEn = 'Relative Pronoun';
      caseAr = 'مبني في محل إعرابي';
    } else if (DEMONSTRATIVES.has(bare)) {
      posAr = 'اسم إشارة';
      posEn = 'Demonstrative';
      caseAr = 'مبني في محل إعرابي';
    } else if (last === '\u064F' || last === '\u064C' || w.endsWith('ُونَ')) {
      caseAr = w.endsWith('ُونَ') ? 'مرفوع بالواو' : 'مرفوع بالضمة';
      posAr = bare.startsWith('ي') || bare.startsWith('ت') || bare.startsWith('ن') ? 'كلمة / فعل مرفوع' : 'اسم مرفوع';
      posEn = 'Nominative (Raf’)';
    } else if (last === '\u064E' || last === '\u064B') {
      caseAr = 'منصوب بالفتحة / مبني على الفتح';
      posAr = 'اسم منصوب أو فعل ماضٍ';
      posEn = 'Accusative / Fath';
    } else if (last === '\u0650' || last === '\u064D' || w.endsWith('ِينَ')) {
      caseAr = w.endsWith('ِينَ') ? 'مجرور/منصوب بالياء' : 'مجرور بالكسرة';
      posAr = 'اسم مجرور';
      posEn = 'Genitive (Jarr)';
    } else if (last === '\u0652') {
      caseAr = 'ساكن (جزم أو بناء)';
      posAr = 'فعل مجزوم / أمر / حرف';
      posEn = 'Jussive / Sukoon';
    }

    return {
      wordIndex: idx + 1,
      arabic: w,
      posAr,
      posEn,
      caseAr,
      detailAr: `${posAr} · ${caseAr}`,
    };
  });
}
