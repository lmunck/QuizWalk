/**
 * swapQuestion: C5's *Swap* and G2's *Suggest a question* (spec §3 C5, G2; §8). Proposes
 * another question for one stop, which the creator accepts or discards; nothing is written
 * here. A Local stop gets another question about its place while there are any; a stop next
 * to a documented place gets a Local question; everything else gets trivia from the bank.
 */
import {
  DIFFICULTIES,
  distanceM,
  TOP_UP_BELOW_UNUSED,
  normaliseCategories,
  langHasCategory,
  placeKeyFor,
  quizLangOf,
  shuffled,
  subcategoriesFor,
  type BankQuestionDoc,
  type CategoryId,
  type Difficulty,
  type LatLng,
  type PoolRef,
  type QuizLang,
  type SwapQuestionResponse,
  type TriviaCategoryId,
} from '@qualk/shared';
import { logger } from 'firebase-functions';

import {
  BANK,
  pickFromPool,
  placeQuestionsFor,
  toProposal,
  usedByCreator,
  type Avoid,
  type BankQuestion,
} from './bank/store';
import { ownedWalk } from './core';
import { QualkError } from './errors';
import { pickTrivia, requestTopUps } from './generate';
import { within } from './net';
import { preparePlaces, queueWriter } from './places/local';
import { PLACE_MAX_DISTANCE_M } from './places/naming';
import type { OsmFeature } from './places/overpass';
import { WIKI_DEADLINE_MS } from './places/surroundings';
import { localisePlaces } from './places/surroundings';
import { surroundingsFromWikipedia } from './places/wiki';
import type { Services } from './services';

function isLatLng(v: unknown): v is LatLng {
  const p = v as LatLng;
  return typeof p?.latitude === 'number' && typeof p?.longitude === 'number';
}

export function parseSwap(data: unknown) {
  const req = (data ?? {}) as Record<string, unknown>;
  if (typeof req.walkId !== 'string' || !req.walkId || req.walkId.includes('/')) {
    throw new QualkError('invalid-argument', 'No walk given.');
  }
  const stopId =
    typeof req.stopId === 'string' && req.stopId && !req.stopId.includes('/')
      ? req.stopId
      : undefined;
  const location = isLatLng(req.location) ? req.location : undefined;
  if (!stopId && !location) throw new QualkError('invalid-argument', 'No stop given.');
  const exclude = Array.isArray(req.exclude)
    ? req.exclude.filter((x): x is string => typeof x === 'string').slice(0, 100)
    : [];
  return { walkId: req.walkId, stopId, location, exclude };
}

/**
 * The nearest documented place to a point, from Wikipedia's GeoSearch, named in the quiz
 * language. Only documented places get Local questions, so OpenStreetMap, slow as it often is,
 * isn't asked.
 */
async function placeNear(
  svc: Services,
  p: LatLng,
  lang: QuizLang,
): Promise<OsmFeature | undefined> {
  try {
    const env = await within(surroundingsFromWikipedia(svc.wiki, [p]), WIKI_DEADLINE_MS);
    const nearest = (env?.features ?? [])
      .filter((f) => f.wikidata && f.notable)
      .map((f) => ({ f, d: distanceM(f.location, p) }))
      .filter(({ d }) => d <= PLACE_MAX_DISTANCE_M)
      .sort((a, b) => b.f.score - a.f.score || a.d - b.d)[0]?.f;
    return nearest ? (await localisePlaces(svc.wiki, [nearest], lang))[0] : undefined;
  } catch (err) {
    logger.warn('Wikipedia GeoSearch failed', { err: String(err) });
    return undefined;
  }
}

/**
 * A question about a place. A place no walk has used gets questions from Wikidata's facts at
 * once, and its article goes to the writer in the background, so a later Swap finds more.
 */
async function placeProposal(
  svc: Services,
  feature: OsmFeature,
  difficulty: Difficulty,
  exclude: Set<string>,
  lang: QuizLang,
): Promise<BankQuestion | undefined> {
  const infos = await preparePlaces(svc, [feature], lang);
  await queueWriter(svc, [feature], infos, lang);
  const key = placeKeyFor(feature.wikidata as string, lang);
  return (await placeQuestionsFor(svc.db, key, difficulty, exclude, svc.rng))[0];
}

export async function swapQuestion(
  svc: Services,
  uid: string,
  data: unknown,
): Promise<SwapQuestionResponse> {
  const req = parseSwap(data);
  const { db } = svc;
  const { ref: walkRef, walk } = await ownedWalk(db, uid, req.walkId);
  if (walk.status !== 'draft' && walk.status !== 'ready') {
    throw new QualkError('failed-precondition', 'Questions can’t change once the walk is open.');
  }

  const [stopsSnap, used] = await Promise.all([
    walkRef.collection('stops').get(),
    usedByCreator(db, uid),
  ]);
  const exclude = new Set([...used, ...req.exclude]);
  for (const s of stopsSnap.docs) {
    const id = s.get('bankQuestionId');
    if (typeof id === 'string') exclude.add(id);
  }
  const stop = req.stopId ? stopsSnap.docs.find((d) => d.id === req.stopId) : undefined;
  // The other stops' questions, so the proposal isn't about the same thing as one of them.
  const avoid: Avoid = stopsSnap.docs
    .filter((d) => d.id !== req.stopId && typeof d.get('question') === 'string')
    .map((d) => ({
      question: d.get('question') as string,
      correct: ((d.get('options') as string[] | undefined) ?? [])[d.get('correctIndex') ?? 0] ?? '',
    }));
  if (req.stopId && !stop) throw new QualkError('not-found', 'This stop no longer exists.');

  const currentId = stop?.get('bankQuestionId') as string | undefined;
  const current = currentId
    ? ((await db.collection(BANK).doc(currentId).get()).data() as BankQuestionDoc | undefined)
    : undefined;
  const difficulty: Difficulty = DIFFICULTIES.includes(walk.difficulty)
    ? walk.difficulty
    : (current?.difficulty ?? 'mixed');
  // Proposals are in the walk's quiz language; a current question in another one only says
  // which category to look in.
  const lang = quizLangOf(walk);
  const sameLang = quizLangOf(current) === lang;

  // A Local stop: another question about the same place.
  if (current?.kind === 'place' && current.placeKey && sameLang) {
    const q = (await placeQuestionsFor(db, current.placeKey, difficulty, exclude, svc.rng))[0];
    if (q) return { proposal: toProposal(q, svc.rng, stop?.get('placeName') as string) };
  }

  // G2: a new stop next to a documented place gets a Local question.
  if (!stop && req.location) {
    const feature = await placeNear(svc, req.location, lang);
    if (feature) {
      const q = await placeProposal(svc, feature, difficulty, exclude, lang);
      if (q) return { proposal: toProposal(q, svc.rng, feature.name) };
    }
  }

  // Trivia: another subcategory of the current question's category first, then the walk's.
  const pools: PoolRef[] = [];
  if (current?.kind === 'trivia' && langHasCategory(lang, current.category)) {
    const cat = current.category as TriviaCategoryId;
    const subs = shuffled(subcategoriesFor(cat, difficulty), svc.rng).sort(
      (a, b) => Number(a.id === current.subcategory) - Number(b.id === current.subcategory),
    );
    for (const s of subs) {
      pools.push({
        category: cat,
        subcategory: s.id,
        difficulty,
        ...(lang === 'en' ? {} : { lang }),
      });
    }
  }
  for (const pool of pools.slice(0, 3)) {
    const res = await pickFromPool(db, pool, 1, exclude, svc.rng, avoid);
    const q = res.picked[0];
    if (q) {
      if (res.unusedSeen - 1 < TOP_UP_BELOW_UNUSED) await requestTopUps(svc, [pool]);
      return { proposal: toProposal(q, svc.rng) };
    }
  }
  const categories: CategoryId[] = normaliseCategories(walk.categories);
  const trivia = await pickTrivia(svc, categories, difficulty, 1, exclude, avoid, lang);
  await requestTopUps(svc, trivia.low);
  const q = trivia.picked[0];
  return { proposal: q ? toProposal(q, svc.rng) : null };
}
