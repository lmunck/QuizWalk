/**
 * Local questions from Wikidata's facts (m4-generation-design §14): the year a place dates from
 * or opened, who designed it, its architectural style and its height. They are built from
 * patterns, so no model writes or checks them: they cost nothing and are ready while the walk
 * is generated. The wrong answers come from the fact itself (years and heights either side of
 * it), from a fixed list of styles, or from the other new places' architects. A place with
 * FACTS_ENOUGH of them isn't sent to the writer, which saves its tokens.
 */
import {
  cleanWrittenQuestion,
  normaliseText,
  shuffled,
  writtenQuestionProblem,
  type Difficulty,
  type PlaceFact,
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

const the = (name: string) =>
  TAKES_THE.test(name) && !/^the\s/i.test(name) ? `the ${name}` : name;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** "baroque architecture" → "Baroque". */
const styleName = (label: string) => cap(label.replace(/\s+(architecture|style)$/i, '').trim());

/** "Gothic" and "Gothic Revival" are too close to be a right and a wrong answer. */
function overlaps(a: string, b: string): boolean {
  const x = ` ${normaliseText(a)} `;
  const y = ` ${normaliseText(b)} `;
  return x.includes(y) || y.includes(x);
}

/**
 * The fact questions for one place. `labels` names the Wikidata items; `otherArchitects` are
 * the other places' architects, for wrong answers.
 */
export function factQuestions(
  name: string,
  facts: PlaceFacts,
  labels: Record<string, string>,
  otherArchitects: string[],
  rng: Rng,
  nowYear: number,
): FactQuestion[] {
  const out: FactQuestion[] = [];
  const it = the(name);
  const It = cap(it);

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
        question: opened ? `In which year did ${it} open?` : `Which year does ${it} date from?`,
        correct: String(year),
        wrong: wrong.map(String),
        explanation: opened ? `${It} opened in ${year}.` : `${It} dates from ${year}.`,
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
        question: `Who designed ${it}?`,
        correct: architects[0] as string,
        wrong,
        explanation: `${It} was designed by ${list(architects)}.`,
      });
    }
  }

  const styles = facts.styles
    .map((id) => labels[id])
    .filter((l): l is string => !!l)
    .map(styleName);
  if (styles.length > 0) {
    const wrong = shuffled(
      STYLE_CHOICES.filter((id) => !facts.styles.includes(id))
        .map((id) => labels[id])
        .filter((l): l is string => !!l)
        .map(styleName)
        .filter((c) => !styles.some((s) => overlaps(s, c))),
      rng,
    ).slice(0, 3);
    if (wrong.length === 3) {
      out.push({
        fact: 'style',
        difficulty: 'mixed',
        question: `In which architectural style is ${it} built?`,
        correct: styles[0] as string,
        wrong,
        explanation:
          styles.length > 1
            ? `${It} is built in the ${list(styles)} styles.`
            : `${It} is built in the ${styles[0]} style.`,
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
        question: `How tall is ${it}?`,
        correct: `${h} m`,
        wrong: wrong.map((v) => `${v} m`),
        explanation: `${It} is ${h} metres tall.`,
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
 * Fact questions for places, by Wikidata id; places with none are left out. Two Wikidata calls:
 * the places' statements, then the names of the architects and styles they point to.
 */
export async function placeFacts(
  wiki: Wiki,
  places: { wikidata: string; name: string }[],
  rng: Rng,
  nowYear: number,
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
    items.length > 0 ? await wiki.labels([...items, ...(withStyles ? STYLE_CHOICES : [])]) : {};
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
    );
    if (qs.length > 0) out.set(p.wikidata, qs);
  }
  return out;
}
