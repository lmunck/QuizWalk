import { seededRng, writtenQuestionProblem } from '@qualk/shared';
import { describe, expect, it } from 'vitest';

import { fakeFetch, fixture, recordedWiki } from '../testing';
import { FACT_PROPS, factQuestions, parseFacts, placeFacts, STYLE_CHOICES } from './facts';
import { wikiClient, type WikidataClaims, type WikidataStatement } from './wiki';

const recorded = fixture<{
  claims: Record<string, WikidataClaims>;
  labels: Record<string, string>;
}>('wikidata-facts');
const NOW = 2026;

const year = (time: string, extra: Partial<WikidataStatement> = {}, precision = 9) => ({
  rank: 'normal' as const,
  mainsnak: { snaktype: 'value', datavalue: { value: { time, precision } } },
  ...extra,
});
const item = (id: string, rank: WikidataStatement['rank'] = 'normal') => ({
  rank,
  mainsnak: { snaktype: 'value', datavalue: { value: { id } } },
});
const height = (amount: string, unit = 'http://www.wikidata.org/entity/Q11573') => ({
  rank: 'normal' as const,
  mainsnak: { snaktype: 'value', datavalue: { value: { amount, unit } } },
});

describe('reading Wikidata facts', () => {
  it('reads the year, preferring the opening, the architects, the styles and the height', () => {
    const f = parseFacts(
      {
        P571: [year('+1606-00-00T00:00:00Z')],
        P1619: [year('+1624-05-01T00:00:00Z', {}, 11)],
        P84: [item('Q1'), item('Q2', 'deprecated')],
        P149: [item('Q840829')],
        P2048: [height('+36.4')],
      },
      NOW,
    );
    expect(f).toEqual({
      year: { year: 1624, opened: true },
      architects: ['Q1'],
      styles: ['Q840829'],
      heightM: 36,
    });
  });

  it('leaves out years that are approximate, to the decade, disputed or still to come', () => {
    const circa = { qualifiers: { P1480: true } };
    expect(parseFacts({ P571: [year('+1700-00-00T00:00:00Z', circa)] }, NOW).year).toBeUndefined();
    expect(parseFacts({ P571: [year('+1700-00-00T00:00:00Z', {}, 8)] }, NOW).year).toBeUndefined();
    expect(
      parseFacts({ P571: [year('+1956-00-00T00:00:00Z'), year('+1976-09-01T00:00:00Z')] }, NOW)
        .year,
    ).toBeUndefined();
    expect(parseFacts({ P571: [year('+2031-00-00T00:00:00Z')] }, NOW).year).toBeUndefined();
    // A preferred statement settles it.
    const preferred = year('+1976-09-01T00:00:00Z', { rank: 'preferred' });
    expect(parseFacts({ P571: [year('+1956-00-00T00:00:00Z'), preferred] }, NOW).year).toEqual({
      year: 1976,
      opened: false,
    });
  });

  it('leaves out heights in other units, and two different heights', () => {
    expect(
      parseFacts({ P2048: [height('+120', 'http://www.wikidata.org/entity/Q3710')] }, NOW).heightM,
    ).toBeUndefined();
    expect(parseFacts({ P2048: [height('+12'), height('+15')] }, NOW).heightM).toBeUndefined();
  });
});

describe('questions from facts', () => {
  const labels = recorded.labels;
  const others = ['Nicolai Eigtved', 'Kay Fisker', 'Vilhelm Dahlerup', 'Caspar Frederik Harsdorff'];

  it('asks Amalienborg’s year, architect and style, with fair wrong answers', () => {
    const facts = parseFacts(recorded.claims.Q211053!, NOW);
    const qs = factQuestions('Amalienborg', facts, labels, others, seededRng(1), NOW);
    expect(qs.map((q) => q.fact)).toEqual(['year', 'architect', 'style']);
    for (const q of qs) expect(writtenQuestionProblem(q)).toBeUndefined();

    const [y, a, s] = qs as [(typeof qs)[number], (typeof qs)[number], (typeof qs)[number]];
    expect(y).toMatchObject({
      question: 'Which year does Amalienborg date from?',
      correct: '1760',
    });
    // Twenty years apart, all four on one row.
    const years = [y.correct, ...y.wrong].map(Number).sort((p, q) => p - q);
    expect(years.slice(1).map((v, i) => v - years[i]!)).toEqual([20, 20, 20]);

    expect(a).toMatchObject({ question: 'Who designed Amalienborg?', correct: 'Nicolai Eigtved' });
    expect(a.wrong).not.toContain('Nicolai Eigtved');
    expect(a.explanation).toBe('Amalienborg was designed by Nicolai Eigtved.');

    expect(s).toMatchObject({
      correct: 'Rococo',
      explanation: 'Amalienborg is built in the Rococo style.',
    });
    expect(s.wrong).toHaveLength(3);
  });

  it('puts the right year anywhere in the row, and asks no year of a place a year or two old', () => {
    const facts = { year: { year: 1760, opened: false }, architects: [], styles: [] };
    const places = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const [q] = factQuestions('Amalienborg', facts, {}, [], seededRng(seed), NOW);
      const sorted = [q!.correct, ...q!.wrong].map(Number).sort((p, r) => p - r);
      places.add(sorted.indexOf(1760));
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
    const recent = { year: { year: 2025, opened: true }, architects: [], styles: [] };
    expect(factQuestions('Ofelia Plads', recent, {}, [], seededRng(1), NOW)).toEqual([]);
  });

  it('asks the height for players to guess by looking, and says "the" where a name needs it', () => {
    const facts = { heightM: 12, architects: [], styles: [] };
    const [q] = factQuestions('Equestrian statue of Frederick V', facts, {}, [], seededRng(2), NOW);
    expect(q).toMatchObject({
      fact: 'height',
      difficulty: 'kids',
      question: 'How tall is the Equestrian statue of Frederick V?',
      correct: '12 m',
      explanation: 'The Equestrian statue of Frederick V is 12 metres tall.',
    });
  });

  it('asks no architect question without three other architects, nor a style one too close to the answer', () => {
    const facts = { architects: ['Q962029'], styles: ['Q186363'] };
    expect(
      factQuestions('St. Paul’s Church', facts, labels, ['Kay Fisker'], seededRng(1), NOW),
    ).toEqual(expect.not.arrayContaining([expect.objectContaining({ fact: 'architect' })]));
    const [style] = factQuestions('St. Paul’s Church', facts, labels, [], seededRng(1), NOW);
    expect(style!.correct).toBe('Gothic Revival');
    expect(style!.wrong).not.toContain('Gothic');
  });
});

describe('questions from facts in Danish', () => {
  const labels = recorded.labels;
  const others = ['Nicolai Eigtved', 'Kay Fisker', 'Vilhelm Dahlerup', 'Caspar Frederik Harsdorff'];

  it('asks Amalienborg’s year, architect and style in Danish, with Danish style names', () => {
    const facts = parseFacts(recorded.claims.Q211053!, NOW);
    const qs = factQuestions('Amalienborg', facts, labels, others, seededRng(1), NOW, 'da');
    expect(qs.map((q) => q.question)).toEqual([
      'Hvilket år er Amalienborg fra?',
      'Hvem tegnede Amalienborg?',
      'Hvilken stilart hører Amalienborg til?',
    ]);
    for (const q of qs) expect(writtenQuestionProblem(q)).toBeUndefined();
    const [y, a, s] = qs as [(typeof qs)[number], (typeof qs)[number], (typeof qs)[number]];
    expect(y.explanation).toBe('Amalienborg er fra 1760.');
    expect(a.explanation).toBe('Amalienborg er tegnet af Nicolai Eigtved.');
    expect(s).toMatchObject({
      correct: 'Rokoko',
      explanation: 'Amalienborg hører til stilarten rokoko.',
    });
    const danish = ['Gotik', 'Barok', 'Renæssance', 'Nyklassicisme', 'Romansk stil', 'Jugendstil'];
    const more = ['Modernisme', 'Brutalisme', 'Nygotik', 'Art deco'];
    for (const w of s.wrong) expect([...danish, ...more]).toContain(w);
  });

  it('keeps Gotik out of a Nygotik question, and asks the height without "the"', () => {
    const [style] = factQuestions(
      'Sankt Pauls Kirke',
      { architects: [], styles: ['Q186363'] },
      labels,
      [],
      seededRng(1),
      NOW,
      'da',
    );
    expect(style!.correct).toBe('Nygotik');
    expect(style!.wrong).not.toContain('Gotik');
    const [h] = factQuestions(
      'Rundetårn',
      { heightM: 35, architects: [], styles: [] },
      {},
      [],
      seededRng(2),
      NOW,
      'da',
    );
    expect(h).toMatchObject({
      question: 'Hvor høj er Rundetårn?',
      correct: '35 m',
      explanation: 'Rundetårn er 35 meter høj.',
    });
  });
});

describe('placeFacts', () => {
  it('builds every place’s questions from two Wikidata calls, using the others’ architects', async () => {
    const wiki = recordedWiki();
    let labelCalls = 0;
    const counted = { ...wiki, labels: (ids: string[]) => (labelCalls++, wiki.labels(ids)) };
    const found = await placeFacts(
      counted,
      [
        { wikidata: 'Q211053', name: 'Amalienborg' },
        { wikidata: 'Q28225788', name: 'Jan von Osten House' },
        { wikidata: 'Q5308340', name: 'Dronningegården' },
        { wikidata: 'Q3121408', name: "Hotel d'Angleterre" },
        { wikidata: 'Q7591041', name: "St. Paul's Church" },
        { wikidata: 'Q1589941', name: 'Kongens Nytorv' },
      ],
      seededRng(4),
      NOW,
    );
    expect(wiki.claimCalls).toHaveLength(1);
    expect(labelCalls).toBe(1);
    expect(found.has('Q1589941')).toBe(false);
    expect(found.get('Q211053')!.map((q) => q.fact)).toEqual(['year', 'architect', 'style']);
    // Amalienborg and Jan von Osten House share their architect, so neither has him as a wrong answer.
    const osten = found.get('Q28225788')!.find((q) => q.fact === 'architect')!;
    expect(osten.correct).toBe('Nicolai Eigtved');
    expect(osten.wrong.sort()).toEqual([
      'Johannes Emil Gnudtzmann',
      'Kay Fisker',
      'Vilhelm Dahlerup',
    ]);
  });
});

describe('Wikidata client', () => {
  it('asks for statements in batches of 50 and keeps only the properties asked for', async () => {
    const calls: { url: string }[] = [];
    const wiki = wikiClient(
      fakeFetch(
        [
          {
            match: (u) => u.includes('props=claims'),
            body: {
              entities: {
                Q1: { claims: { P571: [year('+1606-00-00T00:00:00Z')], P31: [item('Q5')] } },
              },
            },
          },
          {
            match: (u) => u.includes('props=labels'),
            body: {
              entities: {
                Q1: { labels: { en: { value: 'Rosenborg' } } },
                Q2: { labels: { mul: { value: 'Christian IV' } } },
                Q3: { labels: {} },
              },
            },
          },
        ],
        calls,
      ),
    );
    const ids = Array.from({ length: 60 }, (_, i) => `Q${i + 1}`);
    const claims = await wiki.claims(ids, FACT_PROPS);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.url).toContain('ids=Q1|Q2|');
    expect(claims.Q1).toEqual({ P571: [year('+1606-00-00T00:00:00Z')] });
    expect(await wiki.labels(['Q1', 'Q2', 'Q3'])).toEqual({ Q1: 'Rosenborg', Q2: 'Christian IV' });
    expect(calls[2]!.url).toContain('languages=en%7Cmul');
  });

  it('knows the names of every wrong-answer style', () => {
    for (const id of STYLE_CHOICES) expect(recorded.labels[id]).toBeTruthy();
  });
});
