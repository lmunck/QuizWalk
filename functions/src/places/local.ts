/**
 * Local questions (spec §8 Next, step 2; docs/generation.md, Local questions), stored per Wikidata place
 * and reused by every later walk:
 *
 * - **From Wikidata's facts**, while a walk is generated: the year, architect, style or height,
 *   built from patterns (facts.ts). They cost nothing and take about a second, so a new place
 *   has questions on its first walk.
 * - **From its Wikipedia article**, in the background after that walk: the writer writes about
 *   five, only from the article, and a stronger model checks them. A place with FACTS_ENOUGH
 *   fact questions is left to Wikidata. placeWrites/{placeKey} is the queue and the lock, as
 *   bankTopUps is for trivia, with a daily cap so a bug can't run up a bill.
 *
 * A place is recorded once either has been at it, even when nothing good came out of the
 * writer, so it isn't tried again on every walk.
 *
 * Each quiz language is separate (docs/generation.md, Quiz languages): a place has its own key, record,
 * questions and background write per language, and a Danish place's questions are written from
 * its Danish article where there is one.
 */
import {
  DEFAULT_QUIZ_LANG,
  isQuizLang,
  placeKeyFor,
  QUESTIONS_PER_PLACE,
  type QuizLang,
} from '@qualk/shared';
import { FieldValue, GeoPoint, Timestamp } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';

import { insertQuestions, placeDoc, placeQuestionsFor, PLACES, recordSpend } from '../bank/store';
import { writePlace } from '../bank/write';
import { within } from '../net';
import type { Services } from '../services';
import { FACTS_ENOUGH, placeFacts, type FactQuestion } from './facts';
import type { OsmFeature } from './overpass';
import { MIN_PLACE_TEXT, placeTexts } from './wiki';

export const PLACE_WRITES = 'placeWrites';
const DAILY_DOC = 'bankMeta/placeWrites';

/** The longest a walk waits for Wikidata's facts. */
export const FACTS_DEADLINE_MS = 4_000;
/** New places a walk looks up on Wikidata (one call takes up to 50). */
export const MAX_FACT_PLACES = 20;
/** Places one walk or Swap sends to the writer, so one call can't queue a large bill. */
export const MAX_WRITES_PER_CALL = 4;
/** A queued or running write older than this has died, and a failed one may be tried again. */
export const PLACE_WRITE_STALE_MS = 15 * 60 * 1000;
/** At most this many places written a day across the app. */
export const PLACE_WRITES_PER_DAY = 100;

export type PlaceState =
  /** Has stored questions. */
  | 'ready'
  /** The writer tried and nothing good came out. */
  | 'none'
  /** New: neither Wikidata nor the writer has given it questions. */
  | 'unknown';

export interface PlaceInfo {
  state: PlaceState;
  /** Worth sending to the writer: not written yet, with fewer than FACTS_ENOUGH fact questions. */
  wantsWriter: boolean;
}

export type PlaceWriteStatus = 'queued' | 'running' | 'done' | 'failed';

/** placeWrites/{placeKey} */
export interface PlaceWriteDoc {
  place: { wikidata: string; wikipedia?: string; name: string; location: GeoPoint };
  /** The language to write in. Missing in older queued writes: English. */
  lang?: QuizLang;
  status: PlaceWriteStatus;
  requestedAt: Timestamp;
  updatedAt: Timestamp;
  added?: number;
  dropped?: number;
  costUsd?: number;
  error?: string;
}

const keyOf = (p: OsmFeature, lang: QuizLang) => placeKeyFor(p.wikidata as string, lang);

/** Places with a Wikidata id, each once, in the order given. */
function documented(places: OsmFeature[]): OsmFeature[] {
  const out = new Map<string, OsmFeature>();
  for (const p of places) if (p.wikidata && !out.has(p.wikidata)) out.set(p.wikidata, p);
  return [...out.values()];
}

/** What is known about each place in a language, by place key, without writing anything. */
export async function placeInfo(
  svc: Services,
  places: OsmFeature[],
  lang: QuizLang = DEFAULT_QUIZ_LANG,
): Promise<Map<string, PlaceInfo>> {
  const keys = documented(places).map((p) => keyOf(p, lang));
  const out = new Map<string, PlaceInfo>();
  if (keys.length === 0) return out;
  const snaps = await svc.db.getAll(...keys.map((k) => svc.db.collection(PLACES).doc(k)));
  snaps.forEach((s, i) => {
    const key = keys[i] as string;
    if (!s.exists) {
      out.set(key, { state: 'unknown', wantsWriter: true });
      return;
    }
    const facts = s.get('facts');
    // A record with no `facts` count was written by the writer alone.
    const written = s.get('writtenAt') != null || typeof facts !== 'number';
    out.set(key, {
      state: Number(s.get('questionCount') ?? 0) > 0 ? 'ready' : 'none',
      wantsWriter: !written && Number(facts) < FACTS_ENOUGH,
    });
  });
  return out;
}

/**
 * Stores fact questions for new places and records them. Returns how many each place has, by
 * place key; places with none are left out. Wikidata failing or being slow leaves every place
 * out, and the writer can still cover them.
 */
export async function addFactQuestions(
  svc: Services,
  places: OsmFeature[],
  lang: QuizLang = DEFAULT_QUIZ_LANG,
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const fresh = documented(places).slice(0, MAX_FACT_PLACES);
  if (fresh.length === 0) return out;
  let found: Map<string, FactQuestion[]> | undefined;
  try {
    found = await within(
      placeFacts(
        svc.wiki,
        fresh.map((p) => ({ wikidata: p.wikidata as string, name: p.name })),
        svc.rng,
        new Date(svc.now()).getUTCFullYear(),
        lang,
      ),
      FACTS_DEADLINE_MS,
    );
    if (!found) logger.warn('Wikidata facts took too long', { places: fresh.length });
  } catch (err) {
    logger.warn('Wikidata facts failed', { err: String(err) });
  }
  if (!found) return out;

  const meta = { models: { writer: 'wikidata', checker: 'none' }, rand: svc.rng, nowMs: svc.now() };
  await Promise.all(
    fresh.map(async (p) => {
      const qs = found.get(p.wikidata as string);
      if (!qs?.length) return;
      const key = keyOf(p, lang);
      const source = { title: 'Wikidata', url: `https://www.wikidata.org/wiki/${p.wikidata}` };
      const added = await insertQuestions(
        svc.db,
        qs.map((q) => placeDoc(key, q, source, meta, lang)),
      );
      await svc.db
        .collection(PLACES)
        .doc(key)
        .set(
          {
            name: p.name,
            location: new GeoPoint(p.location.latitude, p.location.longitude),
            generatedAt: Timestamp.fromMillis(svc.now()),
            questionCount: FieldValue.increment(added),
            facts: FieldValue.increment(added),
            source,
          },
          { merge: true },
        );
      out.set(key, qs.length);
    }),
  );
  return out;
}

/**
 * Each place's state after giving the new ones questions from Wikidata's facts. The writer is
 * asked separately (`queueWriter`), once the caller knows which places matter.
 */
export async function preparePlaces(
  svc: Services,
  places: OsmFeature[],
  lang: QuizLang = DEFAULT_QUIZ_LANG,
): Promise<Map<string, PlaceInfo>> {
  const infos = await placeInfo(svc, places, lang);
  const fresh = documented(places).filter((p) => infos.get(keyOf(p, lang))?.state === 'unknown');
  const facts = await addFactQuestions(svc, fresh, lang);
  for (const [key, n] of facts) infos.set(key, { state: 'ready', wantsWriter: n < FACTS_ENOUGH });
  return infos;
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Queues the writer for one place in a language unless it is queued, running, done, or
 * today's cap is reached.
 */
export async function requestPlaceWrite(
  svc: Services,
  place: OsmFeature,
  lang: QuizLang = DEFAULT_QUIZ_LANG,
): Promise<boolean> {
  const ref = svc.db.collection(PLACE_WRITES).doc(keyOf(place, lang));
  const dailyRef = svc.db.doc(DAILY_DOC);
  const nowMs = svc.now();
  return svc.db.runTransaction(async (tx) => {
    const [snap, daily] = await Promise.all([tx.get(ref), tx.get(dailyRef)]);
    const cur = snap.data() as PlaceWriteDoc | undefined;
    if (cur?.status === 'done') return false;
    if (cur && nowMs - cur.updatedAt.toMillis() < PLACE_WRITE_STALE_MS) return false;
    const today = day(nowMs);
    const count = daily.get('day') === today ? Number(daily.get('count') ?? 0) : 0;
    if (count >= PLACE_WRITES_PER_DAY) return false;
    const now = Timestamp.fromMillis(nowMs);
    tx.set(ref, {
      place: {
        wikidata: place.wikidata,
        ...(place.wikipedia ? { wikipedia: place.wikipedia } : {}),
        name: place.name,
        location: new GeoPoint(place.location.latitude, place.location.longitude),
      },
      lang,
      status: 'queued',
      requestedAt: now,
      updatedAt: now,
    });
    tx.set(dailyRef, { day: today, count: count + 1 });
    return true;
  });
}

/**
 * Sends the first `max` places that want it to the writer, in the order given (best first).
 * Returns how many were queued. A failure here never fails the caller.
 */
export async function queueWriter(
  svc: Services,
  places: OsmFeature[],
  infos: Map<string, PlaceInfo>,
  lang: QuizLang = DEFAULT_QUIZ_LANG,
  max = MAX_WRITES_PER_CALL,
): Promise<number> {
  const wanted = documented(places)
    .filter((p) => infos.get(keyOf(p, lang))?.wantsWriter)
    .slice(0, max);
  const results = await Promise.allSettled(wanted.map((p) => requestPlaceWrite(svc, p, lang)));
  let queued = 0;
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') queued += r.value ? 1 : 0;
    else
      logger.warn('Queueing a place write failed', {
        place: keyOf(wanted[i]!, lang),
        err: String(r.reason),
      });
  });
  return queued;
}

/**
 * Writes one place's questions from its Wikipedia article and records the place. Throws when
 * Wikipedia or the writer fails, so the queue can try again later.
 */
async function writeFromArticle(
  svc: Services & { llm: NonNullable<Services['llm']> },
  key: string,
  place: PlaceWriteDoc['place'],
  lang: QuizLang,
): Promise<{ added: number; dropped: number; costUsd: number }> {
  const { db } = svc;
  const texts = await placeTexts(
    svc.wiki,
    [{ wikidata: place.wikidata, wikipedia: place.wikipedia }],
    lang,
  );
  const text = texts.get(place.wikidata);
  const record = (added: number, source?: { title: string; url: string }) =>
    db
      .collection(PLACES)
      .doc(key)
      .set(
        {
          name: place.name,
          location: place.location,
          generatedAt: Timestamp.fromMillis(svc.now()),
          writtenAt: Timestamp.fromMillis(svc.now()),
          questionCount: FieldValue.increment(added),
          ...(source ? { source } : {}),
        },
        { merge: true },
      );
  if (!text || text.text.length < MIN_PLACE_TEXT) {
    await record(0);
    return { added: 0, dropped: 0, costUsd: 0 };
  }
  const existing = await placeQuestionsFor(db, key, 'mixed', new Set(), svc.rng);
  const res = await writePlace(
    svc.llm,
    svc.models,
    { name: place.name, ...text },
    QUESTIONS_PER_PLACE,
    existing.map((q) => ({ question: q.question, correct: q.correct })),
    lang,
  );
  const costUsd = await recordSpend(db, 'place', res.usage, svc.now());
  const source = { title: text.title, url: text.url };
  const added = await insertQuestions(
    db,
    res.kept.map((q) =>
      placeDoc(key, q, source, { models: svc.models, rand: svc.rng, nowMs: svc.now() }, lang),
    ),
  );
  await record(added, source);
  return { added, dropped: res.dropped.length, costUsd };
}

/**
 * Runs one queued place write (the writePlaceQuestions trigger). Safe to call twice: only one
 * call moves it from queued to running.
 */
export async function runPlaceWrite(
  svc: Services,
  key: string,
): Promise<{ added: number } | undefined> {
  const llm = svc.llm;
  if (!llm) return undefined;
  const ref = svc.db.collection(PLACE_WRITES).doc(key);
  const job = await svc.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.data() as PlaceWriteDoc | undefined;
    if (cur?.status !== 'queued') return undefined;
    tx.update(ref, { status: 'running', updatedAt: Timestamp.fromMillis(svc.now()) });
    return cur;
  });
  if (!job) return undefined;
  const lang = isQuizLang(job.lang) ? job.lang : DEFAULT_QUIZ_LANG;

  try {
    const res = await writeFromArticle({ ...svc, llm }, key, job.place, lang);
    await ref.update({ status: 'done', ...res, updatedAt: FieldValue.serverTimestamp() });
    return { added: res.added };
  } catch (err) {
    await ref.update({
      status: 'failed',
      error: String(err).slice(0, 300),
      updatedAt: Timestamp.fromMillis(svc.now()),
    });
    throw err;
  }
}
