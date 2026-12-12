/**
 * What the creator's phone found around the stops (docs/generation.md, Naming stops): landmarks from
 * Apple's map search on iPhone, and street names from the phone's geocoder on both platforms.
 * They take OpenStreetMap's place in naming stops. The phone sends them with generateWalk, so
 * they are checked like any other input: a creator can already name a stop anything in C5, so
 * the names are trusted as far as that, and no further.
 */
import {
  PHONE_PLACES_MAX,
  PHONE_STREETS_MAX,
  type LatLng,
  type PhoneNearby,
  type PhonePlace,
  type PhoneStreet,
} from '@qualk/shared';

import type { OsmFeature, OsmSurroundings } from './overpass';

/**
 * Stop-name scores for Apple's point-of-interest categories, on the same scale as the
 * OpenStreetMap tags in `featureScore` (Wikipedia articles score 4). Landmarks, castles and
 * monuments are reliable. Apple also files small businesses as museums, theatres, libraries,
 * universities and marinas ("Anna Schiøler Holding" came back as a university), so those score
 * low and name a stop only when nothing better is near. Categories not listed
 * (shops, cafés, transport) score 0 and are left out.
 */
const APPLE_SCORES: Record<string, number> = {
  Landmark: 5,
  Castle: 5,
  NationalMonument: 5,
  Fortress: 5,
  Zoo: 4,
  Aquarium: 4,
  Planetarium: 4,
  Park: 3,
  NationalPark: 3,
  Beach: 3,
  Stadium: 3,
  Museum: 2,
  Theater: 2,
  AmusementPark: 2,
  Library: 1,
  Marina: 1,
  University: 1,
};

export function appleKindScore(kind: string): number {
  return APPLE_SCORES[kind.replace(/^MKPOICategory/, '')] ?? 0;
}

function isLatLng(v: unknown): v is LatLng {
  const p = v as LatLng | undefined;
  return (
    typeof p?.latitude === 'number' &&
    typeof p.longitude === 'number' &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  );
}

function cleanName(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
}

/** The `nearby` field of a generateWalk call, cleaned; undefined when the phone sent none. */
export function parsePhoneNearby(data: unknown): PhoneNearby | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const d = data as { places?: unknown; streets?: unknown };
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);
  const places = list(d.places, PHONE_PLACES_MAX).flatMap((raw): PhonePlace[] => {
    const p = raw as Partial<PhonePlace> | undefined;
    const name = cleanName(p?.name);
    if (!name || !isLatLng(p?.location)) return [];
    const kind = typeof p.kind === 'string' ? p.kind.slice(0, 60) : '';
    return [{ name, location: p.location, kind }];
  });
  const streets = list(d.streets, PHONE_STREETS_MAX).flatMap((raw): PhoneStreet[] => {
    const s = raw as Partial<PhoneStreet> | undefined;
    const name = cleanName(s?.name);
    return name && isLatLng(s?.location) ? [{ name, location: s.location }] : [];
  });
  return { places, streets };
}

/**
 * The phone's findings in the shape `nameStops` reads. A street is the single point the phone
 * asked about, so a stop that stays where it was planned takes that street's name.
 */
export function surroundingsFromPhone(nearby: PhoneNearby): OsmSurroundings {
  const features: OsmFeature[] = [];
  const seen = new Set<string>();
  nearby.places.forEach((p, i) => {
    const score = appleKindScore(p.kind);
    // Apple often lists the same place twice nearby (the castle and its museum, say).
    const key = `${p.name.toLowerCase()}@${p.location.latitude.toFixed(4)},${p.location.longitude.toFixed(4)}`;
    if (score === 0 || seen.has(key)) return;
    seen.add(key);
    features.push({ id: `phone/${i}`, name: p.name, location: p.location, score, notable: true });
  });
  const streets = nearby.streets.map((s) => ({ name: s.name, points: [s.location] }));
  return { features, streets };
}
