import { describe, expect, it } from 'vitest';

import {
  normaliseText,
  placeKeyFor,
  planTriviaPools,
  seededRng,
  writtenQuestionProblem,
} from './bank';
import { allPools, autoCategories, langHasCategory, parsePoolKey, poolKey } from './categories';
import { quizLangForLocale, quizLangOf } from './langs';

describe('quiz languages', () => {
  it('suggests the phone’s language when there are questions in it, else English', () => {
    expect(quizLangForLocale('da-DK')).toBe('da');
    expect(quizLangForLocale('da')).toBe('da');
    expect(quizLangForLocale('en-GB')).toBe('en');
    expect(quizLangForLocale('sv-SE')).toBe('en');
    expect(quizLangForLocale(undefined)).toBe('en');
  });

  it('reads a walk’s language, English for walks from before languages', () => {
    expect(quizLangOf({})).toBe('en');
    expect(quizLangOf({ lang: 'da' })).toBe('da');
    expect(quizLangOf({ lang: 'xx' })).toBe('en');
    expect(quizLangOf(undefined)).toBe('en');
  });
});

describe('pools and places per language', () => {
  it('keeps English pool keys as they were and prefixes the others', () => {
    const pool = { category: 'history', subcategory: 'medieval', difficulty: 'kids' } as const;
    expect(poolKey(pool)).toBe('history.medieval.kids');
    expect(poolKey({ ...pool, lang: 'en' })).toBe('history.medieval.kids');
    expect(poolKey({ ...pool, lang: 'da' })).toBe('da.history.medieval.kids');
    expect(parsePoolKey('da.history.medieval.kids')).toEqual({ ...pool, lang: 'da' });
    expect(parsePoolKey('history.medieval.kids')).toEqual(pool);
    expect(parsePoolKey('da.space.solar.kids')).toBeUndefined();
    expect(parsePoolKey('xx.history.medieval.kids')).toBeUndefined();
  });

  it('has Danish pools only in the categories Danish has questions in', () => {
    const da = new Set(allPools('da').map((p) => p.category));
    expect([...da].sort()).toEqual(['geography', 'history', 'nature', 'words']);
    expect(allPools('da').every((p) => p.lang === 'da')).toBe(true);
    expect(allPools().every((p) => p.lang === undefined)).toBe(true);
    expect(autoCategories('mixed', 'da').every((c) => langHasCategory('da', c))).toBe(true);
    expect(langHasCategory('da', 'local')).toBe(true);
    expect(langHasCategory('da', 'space')).toBe(false);
  });

  it('plans a Danish walk from Danish pools, leaving out categories it has none in', () => {
    const plan = planTriviaPools(['space', 'history'], 'mixed', 6, seededRng(3), 'da');
    expect(plan).toHaveLength(6);
    expect(plan.every((p) => p.lang === 'da' && p.category === 'history')).toBe(true);
    const auto = planTriviaPools(['space'], 'mixed', 4, seededRng(3), 'da');
    expect(auto.every((p) => langHasCategory('da', p.category))).toBe(true);
  });

  it('gives a place its own key per language', () => {
    expect(placeKeyFor('Q211053')).toBe('wikidata:Q211053');
    expect(placeKeyFor('Q211053', 'da')).toBe('wikidata:Q211053:da');
  });
});

describe('screening Danish questions', () => {
  const ok = {
    question: 'Hvilken konge byggede Rundetårn?',
    correct: 'Christian 4.',
    wrong: ['Frederik 3.', 'Christian 5.', 'Frederik 4.'],
    explanation: 'Rundetårn blev bygget af Christian 4.',
  };

  it('passes a good one, and fails words that tie a fact to now', () => {
    expect(writtenQuestionProblem(ok)).toBeUndefined();
    const now = { ...ok, question: 'Hvem er Danmarks nuværende statsminister?' };
    expect(writtenQuestionProblem(now)).toBe('time-bound fact');
    const today = { ...ok, question: 'Hvad hedder Københavns borgmester i dag?' };
    expect(writtenQuestionProblem(today)).toBe('time-bound fact');
    const above = { ...ok, wrong: ['Frederik 3.', 'Christian 5.', 'Alle ovenstående'] };
    expect(writtenQuestionProblem(above)).toBe('all/none of the above');
  });

  it('spells out æ and ø when comparing texts', () => {
    expect(normaliseText('Høj Æble på Ærø')).toBe('hoej aeble pa aeroe');
  });
});
