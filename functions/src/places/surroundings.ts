/**
 * What is around a walk's stops, for naming them and finding Local places (spec §8 Next,
 * step 1; m4-generation-design §13).
 *
 * - **From the phone** (builds from 2026-11-29 on): Apple's landmarks on iPhone and the phone's
 *   street names, sent with generateWalk, plus Wikipedia's documented places for Local
 *   questions. OpenStreetMap isn't asked, so naming waits only for Wikipedia, about a second.
 * - **Without them** (older builds): OpenStreetMap's Overpass gives landmarks and street
 *   names, and Wikipedia is asked at the same time. The public Overpass servers often take half
 *   a minute or don't answer at all, so a walk waits at most NAMING_DEADLINE_MS for them, then
 *   goes on with Wikipedia's answer.
 */
import type { LatLng, PhoneNearby, QuizLang } from '@qualk/shared';
import { logger } from 'firebase-functions';

import { within } from '../net';
import type { Services } from '../services';
import { surroundings, type OsmFeature, type OsmSurroundings } from './overpass';
import { surroundingsFromPhone } from './phone';
import { placeNameFromTitle, surroundingsFromWikipedia, type Wiki } from './wiki';

/** The longest naming waits for Wikipedia's GeoSearch. */
export const WIKI_DEADLINE_MS = 5_000;

export interface StopSurroundings extends OsmSurroundings {
  /** Where the answer came from, for the logs. */
  from: 'phone' | 'overpass' | 'wikipedia' | 'none';
}

export async function stopSurroundings(
  svc: Pick<Services, 'overpass' | 'wiki'>,
  points: LatLng[],
  log: Record<string, unknown> = {},
  phone?: PhoneNearby,
): Promise<StopSurroundings> {
  const fromWiki = within(
    surroundingsFromWikipedia(svc.wiki, points).catch((err: unknown) => {
      logger.warn('Wikipedia GeoSearch failed', { ...log, err: String(err) });
      return undefined;
    }),
    WIKI_DEADLINE_MS,
  );

  if (phone) {
    const own = surroundingsFromPhone(phone);
    const wiki = await fromWiki;
    return {
      features: [...own.features, ...(wiki?.features ?? [])],
      streets: own.streets,
      from: 'phone',
    };
  }

  try {
    return { ...(await surroundings(svc.overpass, points)), from: 'overpass' };
  } catch (err) {
    logger.warn('Overpass failed', { ...log, err: String(err) });
    const wiki = await fromWiki;
    return wiki ? { ...wiki, from: 'wikipedia' } : { features: [], streets: [], from: 'none' };
  }
}

/** The longest a walk waits for its places' names in its language. */
export const NAMES_DEADLINE_MS = 3_000;

/**
 * Places' names in a quiz language. Wikipedia's GeoSearch names places in English; for another
 * language each documented place takes its title on that language's Wikipedia, so a Danish walk
 * says "Rosenborg Slot", and its article is the one its questions are written from. Places with
 * no such article keep their names, and so does every place if Wikidata is slow or fails.
 */
export async function localisePlaces(
  wiki: Wiki,
  features: OsmFeature[],
  lang: QuizLang,
): Promise<OsmFeature[]> {
  if (lang === 'en') return features;
  const ids = [...new Set(features.flatMap((f) => (f.wikidata ? [f.wikidata] : [])))];
  if (ids.length === 0) return features;
  let links: Record<string, Record<string, string>> | undefined;
  try {
    const batches: string[][] = [];
    for (let i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
    links = await within(
      Promise.all(batches.map((b) => wiki.sitelinks(b))).then((all) => Object.assign({}, ...all)),
      NAMES_DEADLINE_MS,
    );
  } catch (err) {
    logger.warn('Place names failed', { lang, err: String(err) });
  }
  if (!links) return features;
  return features.map((f) => {
    const title = f.wikidata ? links[f.wikidata]?.[lang] : undefined;
    if (!title) return f;
    return { ...f, name: placeNameFromTitle(title).slice(0, 80), wikipedia: `${lang}:${title}` };
  });
}
