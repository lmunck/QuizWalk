/**
 * Local questions from Wikidata's facts (m4-generation-design §14): the year a place dates from
 * or opened, who designed it, its architectural style and its height. They are built from
 * patterns, so no model writes or checks them: they cost nothing and are ready while the walk
 * is generated. The wrong answers come from the fact itself (years and heights either side of
 * it), from a fixed list of styles, or from the other new places' architects. A place with
 * FACTS_ENOUGH of them isn't sent to the writer, which saves its tokens. The patterns are in
 * each quiz language (docs/languages-design.md): English and Danish.
 */
import {
  cleanWrittenQuestion,
  normaliseText,
  shuffled,
  writtenQuestionProblem,
  type Difficulty,
  type PlaceFact,
  type QuizLang,
  type Rng,
  type WrittenQuestion,
} from '@qualk/shared';

import type { Wiki, WikidataClaims, WikidataStatement } from './wiki';

/** Inception, official opening, architect, architectural style, height. */
export const FACT_PROPS = ['P571', 'P1619', 'P84', 'P149', 'P2048'] as const;

/** A place with this many fact questions isn't sent to the writer. */
export const FACTS_ENOUGH = 2;

/** Qualifiers that make a date approximate: sourcing circumstances (circa), earliest, latest. */
const APPROXIMATE = ['P1480', 'P1319', 'P1326'];

const METRE = 'http://www.wikidata.org/entity/Q11573';

/**
 * Wrong answers for style questions: Gothic, Baroque, Renaissance, Neoclassical, Romanesque,
 * Art Nouveau, Rococo, modern, Brutalist, Gothic Revival and Art Deco. The ids were checked
 * against Wikidata's labels on 2026-11-29.
 */
export const STYLE_CHOICES = [
  'Q176483',
  'Q840829',
  'Q236122',
  'Q54111',
  'Q46261',
  'Q34636',
  'Q122960',
  'Q245188',
  'Q994776',
  'Q186363',
  'Q173782',
];

/**
 * The styles' Danish names. Wikidata's Danish labels are uneven ("gotik", "barokarkitektur",
 * "Renæssancens arkitektur", "Romansk stil"), and right and wrong answers should read alike.
 */
const STYLE_NAMES_DA: Record<string, string> = {
  Q176483: 'Gotik',
  Q840829: 'Barok',
  Q236122: 'Renæssance',
  Q54111: 'Nyklassicisme',
  Q46261: 'Romansk stil',
  Q34636: 'Jugendstil',
  Q122960: 'Rokoko',
  Q245188: 'Modernisme',
  Q994776: 'Brutalisme',
  Q186363: 'Nygotik',
  Q173782: 'Art deco',
};

export interface PlaceFacts {
  year?: { year: number; opened: boolean };
  /** Wikidata ids. */
  architects: string[];
  styles: string[];
  heightM?: number;
}

export type FactQuestion = WrittenQuestion & { fact: PlaceFact; difficulty: Difficulty };

/** The statements worth reading: the preferred ones if there are any, else the normal ones. */
function usable(statements: WikidataStatement[] = []): WikidataStatement[] {
  const live = statements.filter(
    (s) => s.rank !== 'deprecated' && s.mainsnak?.snaktype === 'value',
  );
  const preferred = live.filter((s) => s.rank === 'preferred');
  return preferred.length > 0 ? preferred : live;
}

const valueOf = (s: WikidataStatement) =>
  s.mainsnak?.datavalue?.value as Record<string, unknown> | undefined;

/** The one year the statements give, known to the year or better and not approximate. */
function yearOf(statements: WikidataStatement[] | undefined, nowYear: number) {
  const years = new Set<number>();
  for (const s of usable(statements)) {
    const v = valueOf(s);
    const m = /^\+(\d{1,4})-/.exec(String(v?.time ?? ''));
    if (!m || Number(v?.precision) < 9) return undefined;
    if (APPROXIMATE.some((q) => s.qualifiers?.[q])) return undefined;
    years.add(Number(m[1]));
  }
  const [year] = [...years];
  return years.size === 1 && year !== undefined && year > 0 && year <= nowYear ? year : undefined;
}

function itemIds(statements: WikidataStatement[] | undefined): string[] {
  return usable(statements)
    .map((s) => String(valueOf(s)?.id ?? ''))
    .filter((id) => /^Q\d+$/.test(id));
}

/** The one height given in metres, rounded; heights in other units are left out. */
function heightOf(statements: WikidataStatement[] | undefined): number | undefined {
  const heights = new Set(
    usable(statements)
      .filter((s) => valueOf(s)?.unit === METRE)
      .map((s) => Math.round(Number(valueOf(s)?.amount))),
  );
  const [h] = [...heights];
  return heights.size === 1 && h !== undefined && h >= 4 && h <= 1000 ? h : undefined;
}

export function parseFacts(claims: WikidataClaims, nowYear: number): PlaceFacts {
  const opened = yearOf(claims.P1619, nowYear);
  const dated = yearOf(claims.P571, nowYear);
  const year =
    opened !== undefined
      ? { year: opened, opened: true }
      : dated !== undefined
        ? { year: dated, opened: false }
        : undefined;
  const heightM = heightOf(claims.P2048);
  return {
    ...(year ? { year } : {}),
    architects: itemIds(claims.P84),
    styles: itemIds(claims.P149),
    ...(heightM !== undefined ? { heightM } : {}),
  };
}

/**
 * Three wrong answers in a row with the right one, `at(k)` being k steps from it. The right
 * answer's place in the row is random among the rows whose answers are all `ok`, so it isn't
 * always in the middle; with only one such row it would always be at one end, so there is none.
 */
function row(
  at: (k: number) => number,
  ok: (v: number) => boolean,
  rng: Rng,
): number[] | undefined {
  const rows = [0, 1, 2, 3]
    .map((j) => [0, 1, 2, 3].filter((i) => i !== j).map((i) => at(i - j)))
    .filter((r) => r.every(ok) && new Set([...r, at(0)]).size === 4);
  return rows.length >= 2 ? rows[Math.floor(rng() * rows.length)] : undefined;
}

/** Years further back are guessed in bigger steps. */
function yearStep(age: number): number {
  return age < 30 ? 3 : age < 100 ? 10 : age < 300 ? 20 : 50;
}

/** Names that read as a description take "the": "the Royal Danish Playhouse". */
const TAKES_THE =
  /^(equestrian|statue|church|cathedral|chapel|monument|memorial|tower|bridge|museum|palace|house|castle|fountain|gardens?|park|square|old|new|royal|national|former|great|little|grand|central)\b/i;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** The wording of the fact questions in one language. `it` is the place as it reads mid-sentence. */
interface FactWords {
  it: (name: string) => string;
  and: string;
  year: (it: string) => string;
  opened: (it: string) => string;
  yearSays: (It: string, year: number) => string;
  openedSays: (It: string, year: number) => string;
  architect: (it: string) => string;
  architectSays: (It: string, names: string) => string;
  style: (it: string) => string;
  styleSays: (It: string, styles: string[], list: (xs: string[]) => string) => string;
  /** A style's name as an answer, from its id and its Wikidata label. */
  styleName: (id: string, label: string) => string;
  height: (it: string) => string;
  heightSays: (It: string, metres: number) => string;
}

const WORDS: Record<QuizLang, FactWords> = {
  en: {
    it: (name) => (TAKES_THE.test(name) && !/^the\s/i.test(name) ? `the ${name}` : name),
    and: 'and',
    year: (it) => `Which year does ${it} date from?`,
    opened: (it) => `In which year did ${it} open?`,
    yearSays: (It, y) => `${It} dates from ${y}.`,
    openedSays: (It, y) => `${It} opened in ${y}.`,
    architect: (it) => `Who designed ${it}?`,
    architectSays: (It, names) => `${It} was designed by ${names}.`,
    style: (it) => `In which architectural style is ${it} built?`,
    styleSays: (It, styles, list) =>
      styles.length > 1
        ? `${It} is built in the ${list(styles)} styles.`
        : `${It} is built in the ${styles[0]} style.`,
    // "baroque architecture" → "Baroque".
    styleName: (_id, label) => cap(label.replace(/\s+(architecture|style)$/i, '').trim()),
    height: (it) => `How tall is ${it}?`,
    heightSays: (It, h) => `${It} is ${h} metres tall.`,
  },
  da: {
    it: (name) => name,
    and: 'og',
    year: (it) => `Hvilket år er ${it} fra?`,
    opened: (it) => `Hvilket år åbnede ${it}?`,
    yearSays: (It, y) => `${It} er fra ${y}.`,
    openedSays: (It, y) => `${It} åbnede i ${y}.`,
    architect: (it) => `Hvem tegnede ${it}?`,
    architectSays: (It, names) => `${It} er tegnet af ${names}.`,
    style: (it) => `Hvilken stilart hører ${it} til?`,
    styleSays: (It, styles, list) =>
      styles.length > 1
        ? `${It} hører til stilarterne ${list(styles.map(lower))}.`
        : `${It} hører til stilarten ${lower(styles[0] as string)}.`,
    // "barokarkitektur" → "Barok", "Romansk stil" stays; the wrong answers' names are fixed.
    styleName: (id, label) =>
      STYLE_NAMES_DA[id] ?? cap(label.replace(/(?:ns|s)?\s*arkitektur$/i, '').trim()),
    height: (it) => `Hvor høj er ${it}?`,
    heightSays: (It, h) => `${It} er ${h} meter høj.`,
  },
};

/**
 * "Gothic" and "Gothic Revival", or "Gotik" and "Nygotik", are too close to be a right and a
 * wrong answer.
 */
function overlaps(a: string, b: string): boolean {
  const x = normaliseText(a).replace(/\s+/g, '');
  const y = normaliseText(b).replace(/\s+/g, '');
  return x.includes(y) || y.includes(x);
}

/**
 * The fact questions for one place, in a quiz language. `labels` names the Wikidata items (in
 * that language where Wikidata has it); `otherArchitects` are the other places' architects,
 * for wrong answers.
 */
export function factQuestions(
  name: string,
  facts: PlaceFacts,
  labels: Record<string, string>,
  otherArchitects: string[],
  rng: Rng,
  nowYear: number,
  lang: QuizLang = 'en',
): FactQuestion[] {
  const w = WORDS[lang];
  const out: FactQuestion[] = [];
  const it = w.it(name);
  const It = cap(it);
  const list = (names: string[]) =>
    names.length <= 1
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} ${w.and} ${names.at(-1)}`;

  if (facts.year) {
    const { year, opened } = facts.year;
    const step = yearStep(nowYear - year);
    const wrong = row(
      (k) => year + k * step,
      (v) => v > 0 && v <= nowYear,
      rng,
    );
    if (wrong) {
      out.push({
        fact: 'year',
        difficulty: 'mixed',
        question: opened ? w.opened(it) : w.year(it),
        correct: String(year),
        wrong: wrong.map(String),
        explanation: opened ? w.openedSays(It, year) : w.yearSays(It, year),
      });
    }
  }

  const architects = facts.architects.map((id) => labels[id]).filter((l): l is string => !!l);
  if (architects.length > 0) {
    const wrong = shuffled(
      [...new Set(otherArchitects)].filter((a) => !architects.some((o) => overlaps(o, a))),
      rng,
    ).slice(0, 3);
    if (wrong.length === 3) {
      out.push({
        fact: 'architect',
        difficulty: 'expert',
        question: w.architect(it),
        correct: architects[0] as string,
        wrong,
        explanation: w.architectSays(It, list(architects)),
      });
    }
  }

  const styles = facts.styles.flatMap((id) => (labels[id] ? [w.styleName(id, labels[id])] : []));
  if (styles.length > 0) {
    const wrong = shuffled(
      STYLE_CHOICES.filter((id) => !facts.styles.includes(id))
        .flatMap((id) => (labels[id] ? [w.styleName(id, labels[id])] : []))
        .filter((c) => !styles.some((s) => overlaps(s, c))),
      rng,
    ).slice(0, 3);
    if (wrong.length === 3) {
      out.push({
        fact: 'style',
        difficulty: 'mixed',
        question: w.style(it),
        correct: styles[0] as string,
        wrong,
        explanation: w.styleSays(It, styles, list),
      });
    }
  }

  if (facts.heightM !== undefined) {
    const h = facts.heightM;
    const wrong = row(
      (k) => Math.round(h * 1.5 ** k),
      (v) => v >= 2,
      rng,
    );
    if (wrong) {
      out.push({
        fact: 'height',
        // Players standing next to it can look up and guess.
        difficulty: 'kids',
        question: w.height(it),
        correct: `${h} m`,
        wrong: wrong.map((v) => `${v} m`),
        explanation: w.heightSays(It, h),
      });
    }
  }

  return out.flatMap((q) =>
    writtenQuestionProblem(q)
      ? []
      : [{ ...cleanWrittenQuestion(q), fact: q.fact, difficulty: q.difficulty }],
  );
}

/**
 * Fact questions for places in a quiz language, by Wikidata id; places with none are left out.
 * Two Wikidata calls: the places' statements, then the names of the architects and styles they
 * point to, in that language.
 */
export async function placeFacts(
  wiki: Wiki,
  places: { wikidata: string; name: string }[],
  rng: Rng,
  nowYear: number,
  lang: QuizLang = 'en',
): Promise<Map<string, FactQuestion[]>> {
  const out = new Map<string, FactQuestion[]>();
  if (places.length === 0) return out;
  const claims = await wiki.claims(
    places.map((p) => p.wikidata),
    FACT_PROPS,
  );
  const facts = new Map(
    places.map((p) => [p.wikidata, parseFacts(claims[p.wikidata] ?? {}, nowYear)]),
  );
  const all = [...facts.values()];
  const items = all.flatMap((f) => [...f.architects, ...f.styles]);
  const withStyles = all.some((f) => f.styles.length > 0);
  const labels =
    items.length > 0
      ? await wiki.labels([...items, ...(withStyles ? STYLE_CHOICES : [])], lang)
      : {};
  // Every new place's architects are wrong answers for the others.
  const architects = [
    ...new Set(all.flatMap((f) => f.architects).flatMap((id) => (labels[id] ? [labels[id]] : []))),
  ];
  for (const p of places) {
    const qs = factQuestions(
      p.name,
      facts.get(p.wikidata) as PlaceFacts,
      labels,
      architects,
      rng,
      nowYear,
      lang,
    );
    if (qs.length > 0) out.set(p.wikidata, qs);
  }
  return out;
}
