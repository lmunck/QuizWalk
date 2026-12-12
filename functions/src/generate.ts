/**
 * generateWalk: C2's Next (spec §8 "Generated walks"; docs/generation.md, Naming stops). Names the
 * stops, picks questions from the bank, gives places no walk has used questions from Wikidata's
 * facts, titles the walk and writes its stops. Questions from the places' Wikipedia articles
 * are written in the background afterwards, for the next walk. Progress goes to
 * generationJobs/{walkId} for C3. Everything a player reads is in the walk's quiz language
 * (docs/generation.md, Quiz languages): its pools, its place questions and the places' names.
 */
import {
  allPools,
  autoCategories,
  DEFAULT_STOP_RADIUS_M,
  decodePolyline,
  DIFFICULTIES,
  GENERATION_STALE_MS,
  generatedWalkTitle,
  namingPoints,
  normaliseCategories,
  placeKeyFor,
  planTriviaPools,
  plural,
  poolKey,
  poolLang,
  QUESTION_COUNT_MAX,
  QUESTION_COUNT_MIN,
  quizLangOf,
  routeKey,
  shuffled,
  spaceStops,
  TOP_UP_BELOW_UNUSED,
  type CategoryId,
  type Difficulty,
  type GenerateWalkResponse,
  type GenerationStep,
  type LatLng,
  type PhoneNearby,
  type PlaceFact,
  type PoolRef,
  type ProposedQuestion,
  type QuizLang,
  type StopWarning,
} from '@qualk/shared';
import {
  FieldValue,
  GeoPoint,
  Timestamp,
  type DocumentReference,
  type Firestore,
} from 'firebase-admin/firestore';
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
import { requestTopUp } from './bank/topup';
import { ownedWalk } from './core';
import { QualkError } from './errors';
import { preparePlaces, queueWriter, type PlaceInfo } from './places/local';
import { nameStops, streetNameAt, type NamedStop } from './places/naming';
import type { OsmFeature, OsmSurroundings } from './places/overpass';
import { parsePhoneNearby } from './places/phone';
import { localisePlaces, stopSurroundings } from './places/surroundings';
import type { Services } from './services';

export const JOBS = 'generationJobs';
/** No more than this many questions built from the same kind of fact in one walk. */
export const MAX_SAME_FACT = 2;

/** The question part of a stop, from the bank or kept from the walk's earlier stops. */
interface StopQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  hint?: string;
  source?: { title: string; url: string };
  origin: 'ai' | 'manual';
  bankQuestionId?: string;
  warnings: StopWarning[];
  /** Picked now, so the bank's `used` count goes up. */
  fresh: boolean;
  local: boolean;
}

function fromProposal(p: ProposedQuestion): StopQuestion {
  return {
    question: p.question,
    options: p.options,
    correctIndex: p.correctIndex,
    explanation: p.explanation,
    ...(p.source ? { source: p.source } : {}),
    origin: 'ai',
    bankQuestionId: p.bankQuestionId,
    warnings: p.warnings,
    fresh: true,
    local: p.kind === 'place',
  };
}

export function parseGenerateWalk(data: unknown): {
  walkId: string;
  questionCount: number;
  nearby?: PhoneNearby;
} {
  const req = (data ?? {}) as { walkId?: unknown; questionCount?: unknown; nearby?: unknown };
  if (typeof req.walkId !== 'string' || !req.walkId || req.walkId.includes('/')) {
    throw new QualkError('invalid-argument', 'No walk given.');
  }
  const n = req.questionCount;
  if (
    !Number.isInteger(n) ||
    (n as number) < QUESTION_COUNT_MIN ||
    (n as number) > QUESTION_COUNT_MAX
  ) {
    throw new QualkError(
      'invalid-argument',
      `Choose ${QUESTION_COUNT_MIN} to ${QUESTION_COUNT_MAX} questions.`,
    );
  }
  const nearby = parsePhoneNearby(req.nearby);
  return { walkId: req.walkId, questionCount: n as number, ...(nearby ? { nearby } : {}) };
}

/**
 * The questions of a walk's current stops worth keeping on New route: all but Local ones, and
 * none from the bank in another language (the creator changed it).
 */
async function keptQuestions(db: Firestore, walkRef: DocumentReference, lang: QuizLang) {
  const snap = await walkRef.collection('stops').get();
  const stops = snap.docs.map((d) => d.data()).sort((a, b) => a.order - b.order);
  const ids = stops
    .map((s) => s.bankQuestionId)
    .filter((id): id is string => typeof id === 'string');
  const kinds = new Map<string, { kind: string; lang: QuizLang }>();
  if (ids.length > 0) {
    const bank = await db.getAll(...ids.map((id) => db.collection(BANK).doc(id)), {
      fieldMask: ['kind', 'lang'],
    });
    bank.forEach((b) =>
      kinds.set(b.id, { kind: String(b.get('kind') ?? 'trivia'), lang: quizLangOf(b.data()) }),
    );
  }
  const kept: StopQuestion[] = [];
  for (const s of stops) {
    if (typeof s.question !== 'string' || s.question.trim() === '') continue;
    const from = s.bankQuestionId ? kinds.get(s.bankQuestionId) : undefined;
    if (from && (from.kind === 'place' || from.lang !== lang)) continue;
    kept.push({
      question: s.question,
      options: s.options ?? [],
      correctIndex: s.correctIndex ?? 0,
      explanation: s.explanation ?? '',
      ...(s.hint ? { hint: s.hint } : {}),
      ...(s.source ? { source: s.source } : {}),
      origin: s.origin === 'manual' ? 'manual' : 'ai',
      ...(s.bankQuestionId ? { bankQuestionId: s.bankQuestionId } : {}),
      warnings: (s.warnings ?? []).filter((w: string) => w === 'unverified'),
      fresh: false,
      local: false,
    });
  }
  return { kept, hadStops: snap.size > 0, oldIds: snap.docs.map((d) => d.ref) };
}

export interface TriviaPick {
  picked: BankQuestion[];
  /** Pools where the creator has fewer than TOP_UP_BELOW_UNUSED unused questions. */
  low: PoolRef[];
}

/**
 * `count` trivia questions in a quiz language, spread over the categories' subcategories,
 * leaving out `exclude`. A pool that runs dry is made up from other pools of the same
 * categories, then from Auto's. Categories the language has no questions in are left out.
 */
export async function pickTrivia(
  svc: Services,
  categories: CategoryId[],
  difficulty: Difficulty,
  count: number,
  exclude: Set<string>,
  avoid: Avoid = [],
  lang: QuizLang = 'en',
): Promise<TriviaPick> {
  if (count <= 0) return { picked: [], low: [] };
  const plan = planTriviaPools(categories, difficulty, count, svc.rng, lang);
  const want = new Map<string, { pool: PoolRef; n: number }>();
  for (const p of plan) {
    const k = poolKey(p);
    want.set(k, { pool: p, n: (want.get(k)?.n ?? 0) + 1 });
  }
  const picked: BankQuestion[] = [];
  const low: PoolRef[] = [];
  const seen = new Set<string>();
  const take = async (pool: PoolRef, n: number) => {
    seen.add(poolKey(pool));
    const res = await pickFromPool(svc.db, pool, n, exclude, svc.rng, avoid);
    res.picked.forEach((q) => exclude.add(q.id));
    picked.push(...res.picked);
    if (res.unusedSeen - res.picked.length < TOP_UP_BELOW_UNUSED) low.push(pool);
    return res.picked.length;
  };
  let short = 0;
  for (const { pool, n } of want.values()) short += n - (await take(pool, n));

  if (short > 0) {
    const trivia = categories.filter((c) => c !== 'local');
    const auto = autoCategories(difficulty, lang);
    const own = trivia.length > 0 ? trivia : auto;
    const pools = allPools(lang).filter((p) => p.difficulty === difficulty);
    const spare = [
      ...shuffled(
        pools.filter((p) => own.includes(p.category)),
        svc.rng,
      ),
      ...shuffled(
        pools.filter((p) => auto.includes(p.category)),
        svc.rng,
      ),
    ].filter((p) => !seen.has(poolKey(p)));
    for (const pool of spare.slice(0, 16)) {
      if (short <= 0) break;
      if (seen.has(poolKey(pool))) continue;
      short -= await take(pool, short);
    }
  }
  // Spread the categories through the walk rather than in blocks.
  return { picked: shuffled(picked, svc.rng), low };
}

async function setJob(ref: DocumentReference, data: Record<string, unknown>): Promise<void> {
  await ref.set({ ...data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
}

function startLabelFor(
  start: LatLng,
  named: NamedStop[],
  env: OsmSurroundings,
  fallback: string,
): string {
  const last = named[named.length - 1];
  if (last?.featureId) return last.placeName;
  return streetNameAt(start, env.streets) || fallback.trim();
}

export async function generateWalk(
  svc: Services,
  uid: string,
  data: unknown,
): Promise<GenerateWalkResponse> {
  const { walkId, questionCount: n, nearby } = parseGenerateWalk(data);
  const { db } = svc;
  const { ref: walkRef, walk } = await ownedWalk(db, uid, walkId);
  if (walk.status !== 'draft' && walk.status !== 'ready') {
    throw new QualkError('failed-precondition', 'Only a draft or a walk not yet open can change.');
  }
  const polyline = walk.route?.polyline;
  if (typeof polyline !== 'string' || polyline.length === 0) {
    throw new QualkError('failed-precondition', 'Refresh the map to make a route first.');
  }
  let points: LatLng[];
  try {
    points = decodePolyline(polyline);
  } catch {
    throw new QualkError('invalid-argument', 'The route is damaged. Refresh the map again.');
  }
  if (points.length < 2) {
    throw new QualkError('invalid-argument', 'The route is too short. Refresh the map again.');
  }

  const jobRef = db.collection(JOBS).doc(walkId);
  const job = await jobRef.get();
  if (
    job.get('status') === 'running' &&
    svc.now() - ((job.get('updatedAt') as Timestamp | undefined)?.toMillis() ?? 0) <
      GENERATION_STALE_MS
  ) {
    throw new QualkError('failed-precondition', 'This walk is already being generated.');
  }
  const steps: GenerationStep[] = ['naming', 'picking'];
  const stepDetail: string[] = [];
  await jobRef.set({
    ownerUid: uid,
    walkId,
    status: 'running',
    steps,
    step: 1,
    stepDetail,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  try {
    return await run();
  } catch (err) {
    const message =
      err instanceof QualkError ? err.message : 'Something went wrong while making the walk.';
    await setJob(jobRef, { status: 'failed', error: message });
    if (!(err instanceof QualkError))
      logger.error('generateWalk failed', { walkId, err: String(err) });
    throw err;
  }

  async function run(): Promise<GenerateWalkResponse> {
    // ---------------------------------------------------------------- 1. naming
    const planned = spaceStops(points, n);
    const start = points[0] as LatLng;
    // The phone looked up the same points after Refresh (`nearby`). Without its names or
    // Overpass, Wikipedia still names stops after documented places and finds Local ones;
    // without any, stops keep their place on the route and go unnamed.
    const around = namingPoints(points, n);
    const namingStarted = svc.now();
    const lang = quizLangOf(walk);
    const found = await stopSurroundings(svc, around, { walkId }, nearby);
    // Wikipedia's names are English; a Danish walk calls places by their Danish names.
    const env = { ...found, features: await localisePlaces(svc.wiki, found.features, lang) };
    const named = nameStops(points, planned, env.features, env.streets);
    const startLabel = startLabelFor(start, named, env, walk.startLabel ?? '');
    const namedCount = named.filter((s) => s.placeName).length;
    logger.info('Named stops', {
      walkId,
      from: env.from,
      ms: svc.now() - namingStarted,
      named: namedCount,
      stops: n,
    });
    stepDetail.push(`${plural(n, 'stop')} along the route, ${namedCount} named`);
    await setJob(jobRef, { step: 2, stepDetail });

    // ---------------------------------------------------------------- 2. picking
    const categories = normaliseCategories(walk.categories);
    const difficulty: Difficulty = DIFFICULTIES.includes(walk.difficulty)
      ? walk.difficulty
      : 'mixed';
    const { kept, hadStops, oldIds } = await keptQuestions(db, walkRef, lang);
    const exclude = await usedByCreator(db, uid);
    const questions: (StopQuestion | undefined)[] = new Array(n).fill(undefined);

    const auto = categories.length === 0;
    const localTarget = categories.includes('local')
      ? Math.ceil(n / categories.length)
      : auto
        ? Math.ceil(n / 2)
        : 0;
    const candidates = named
      .map((s, i) => ({ s, i }))
      .filter((c): c is { s: NamedStop & { place: OsmFeature }; i: number } => !!c.s.place)
      .sort((a, b) => b.s.place.score - a.s.place.score);
    const places = candidates.map((c) => c.s.place);
    // New places get questions from Wikidata's facts, which cost nothing.
    const infos =
      localTarget > 0 ? await preparePlaces(svc, places, lang) : new Map<string, PlaceInfo>();
    const factUses = new Map<PlaceFact, number>();
    let localCount = 0;
    for (const c of candidates) {
      if (localCount >= localTarget) break;
      const key = placeKeyFor(c.s.place.wikidata as string, lang);
      if (infos.get(key)?.state !== 'ready') continue;
      const qs = await placeQuestionsFor(db, key, difficulty, exclude, svc.rng);
      // Not "Which year does … date from?" at every stop.
      const q = qs.find((x) => !x.fact || (factUses.get(x.fact) ?? 0) < MAX_SAME_FACT);
      if (!q) continue;
      exclude.add(q.id);
      if (q.fact) factUses.set(q.fact, (factUses.get(q.fact) ?? 0) + 1);
      questions[c.i] = fromProposal(toProposal(q, svc.rng, c.s.place.name));
      localCount++;
    }

    // Trivia for every other stop: kept questions first, in their order, then fresh ones.
    const triviaSlots = questions.map((q, i) => (q === undefined ? i : -1)).filter((i) => i >= 0);
    for (const q of kept) if (q.bankQuestionId) exclude.add(q.bankQuestionId);
    const keptQueue = [...kept];
    const needFresh = Math.max(0, triviaSlots.length - keptQueue.length);
    // Never two questions about the same thing in one walk.
    const avoid: Avoid = [
      ...kept.map((q) => ({ question: q.question, correct: q.options[q.correctIndex] ?? '' })),
      ...questions.flatMap((q) =>
        q ? [{ question: q.question, correct: q.options[q.correctIndex] ?? '' }] : [],
      ),
    ];
    const trivia = await pickTrivia(svc, categories, difficulty, needFresh, exclude, avoid, lang);
    const freshQueue = trivia.picked.map((q) => fromProposal(toProposal(q, svc.rng)));
    for (const i of triviaSlots) questions[i] = keptQueue.shift() ?? freshQueue.shift();

    if (questions.every((q) => q === undefined)) {
      throw new QualkError(
        'failed-precondition',
        'There are no questions for this walk yet. Try other categories, or add stops by hand.',
        { reason: 'noQuestions' },
      );
    }
    const pickedCount = questions.filter(Boolean).length;
    stepDetail.push(`${plural(pickedCount, 'question')} picked`);
    await setJob(jobRef, { stepDetail });

    // ---------------------------------------------------------------- write the walk
    const batch = db.batch();
    for (const old of oldIds) batch.delete(old);
    const locations: LatLng[] = [];
    named.forEach((s, i) => {
      const q = questions[i];
      const place = q?.local ? s.place : undefined;
      locations.push(s.location);
      batch.set(walkRef.collection('stops').doc(), {
        order: i,
        location: new GeoPoint(s.location.latitude, s.location.longitude),
        placeName: (place?.name ?? s.placeName).slice(0, 80),
        radiusM: DEFAULT_STOP_RADIUS_M,
        question: q?.question ?? '',
        options: q?.options ?? ['', ''],
        correctIndex: q?.correctIndex ?? 0,
        explanation: q?.explanation ?? '',
        ...(q?.hint ? { hint: q.hint } : {}),
        ...(q?.source ? { source: q.source } : {}),
        origin: q?.origin ?? 'manual',
        ...(q?.bankQuestionId ? { bankQuestionId: q.bankQuestionId } : {}),
        warnings: q?.warnings ?? [],
        skippedForAll: false,
      });
      if (q?.fresh && q.bankQuestionId) {
        batch.update(db.collection(BANK).doc(q.bankQuestionId), {
          'stats.used': FieldValue.increment(1),
        });
      }
    });
    const title = hadStops ? walk.title : generatedWalkTitle(categories, startLabel);
    batch.update(walkRef, {
      title,
      categories,
      difficulty,
      shape: 'loop',
      start: new GeoPoint(start.latitude, start.longitude),
      startLabel: startLabel.slice(0, 80),
      route: { ...walk.route, key: routeKey(start, locations) },
      stopCount: n,
      distanceM: Math.round(walk.route.distanceM ?? 0),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await batch.commit();
    await setJob(jobRef, { status: 'done', step: steps.length, stepDetail });

    // The best places still short of questions are written from Wikipedia for the next walk.
    if (localTarget > 0) await queueWriter(svc, places, infos, lang);
    await requestTopUps(svc, trivia.low);
    return { jobId: walkId, title, stopCount: n, localCount };
  }
}

/**
 * Asks for top-ups of English pools running low. A failure here never fails the caller. Other
 * languages' banks are written by Claude and imported (content/question-bank/da), so the
 * Gemini top-ups leave them alone.
 */
export async function requestTopUps(svc: Services, pools: PoolRef[]): Promise<void> {
  const english = pools.filter((p) => poolLang(p) === 'en');
  const unique = [...new Map(english.map((p) => [poolKey(p), p])).values()];
  await Promise.allSettled(
    unique.map((pool) =>
      requestTopUp(svc.db, pool, svc.now()).catch((err) =>
        logger.warn('Top-up request failed', { pool: poolKey(pool), err: String(err) }),
      ),
    ),
  );
}
