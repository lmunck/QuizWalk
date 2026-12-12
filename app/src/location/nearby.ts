/**
 * What the phone finds around a generated walk's stops (docs/generation.md, Naming stops): street names
 * from the phone's geocoder (Apple's on iPhone, Google's on Android) and, on iPhone, landmarks
 * from Apple Maps (modules/qualk-places). generateWalk names the stops from them and Wikipedia
 * instead of waiting for OpenStreetMap, whose public servers are often slow or down.
 *
 * C2 starts the lookups as soon as Refresh draws a route, so they are usually done by the time
 * the creator taps Next. The points are `namingPoints`, the same ones generateWalk names.
 * Lookups run one at a time, since Apple throttles bursts, and a new Refresh drops the old
 * route's lookups that haven't started. Anything that fails is left out: the walk still gets
 * Wikipedia's names.
 */
import {
  decodePolyline,
  namingPoints,
  PHONE_PLACE_SEARCH_M,
  PHONE_PLACES_MAX,
  PHONE_STREETS_MAX,
  type LatLng,
  type PhoneNearby,
  type PhonePlace,
  type PhoneStreet,
} from '@qualk/shared';
import * as Location from 'expo-location';

import QualkPlaces from '../../modules/qualk-places';

/** The longest Next waits for lookups still running. */
export const NEARBY_WAIT_MS = 4000;

interface PointResult {
  street?: string;
  places: PhonePlace[];
}

const keyOf = (p: LatLng) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;

/** Finished and running lookups, by point. Failed ones are removed so they can be tried again. */
const cache = new Map<string, Promise<PointResult>>();
/** The points still worth looking up: the latest route's, and any Next is waiting for. */
let wanted = new Set<string>();
let queue: Promise<unknown> = Promise.resolve();

class NotWanted extends Error {}

async function streetAt(p: LatLng): Promise<string | undefined> {
  try {
    const [first] = await Location.reverseGeocodeAsync(p);
    return first?.street?.trim() || undefined;
  } catch {
    // Android without location permission, or a geocoder that is throttled or missing.
    return undefined;
  }
}

async function placesNear(p: LatLng): Promise<PhonePlace[]> {
  if (!QualkPlaces) return [];
  try {
    const found = await QualkPlaces.pointsOfInterest(p.latitude, p.longitude, PHONE_PLACE_SEARCH_M);
    return found.map((f) => ({
      name: f.name,
      location: { latitude: f.latitude, longitude: f.longitude },
      kind: f.kind,
    }));
  } catch {
    return [];
  }
}

function lookUp(p: LatLng): Promise<PointResult> {
  const key = keyOf(p);
  const known = cache.get(key);
  if (known) return known;
  const task = async (): Promise<PointResult> => {
    if (!wanted.has(key)) throw new NotWanted();
    const [street, places] = await Promise.all([streetAt(p), placesNear(p)]);
    return { street, places };
  };
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  cache.set(key, run);
  run.catch(() => cache.delete(key));
  return run;
}

/** The value, or undefined once `ms` have passed or it fails. */
function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  return Promise.race([promise.catch(() => undefined), late]).finally(() => clearTimeout(timer));
}

function pointsFor(polyline: string, count: number): LatLng[] {
  try {
    return namingPoints(decodePolyline(polyline), count);
  } catch {
    return [];
  }
}

/** Starts looking up the points a walk on this route would name. Returns at once. */
export function prefetchNearby(polyline: string, count: number): void {
  const points = pointsFor(polyline, count);
  wanted = new Set(points.map(keyOf));
  for (const p of points) void lookUp(p).catch(() => undefined);
}

/**
 * What the phone found around the stops of a walk on this route, for generateWalk. Waits at
 * most `waitMs` for lookups still running; finished ones (from C2's prefetch) come at once.
 */
export async function nearbyFor(
  polyline: string,
  count: number,
  waitMs = NEARBY_WAIT_MS,
): Promise<PhoneNearby> {
  const points = pointsFor(polyline, count);
  points.forEach((p) => wanted.add(keyOf(p)));
  const results = await Promise.all(points.map((p) => within(lookUp(p), waitMs)));
  const streets: PhoneStreet[] = [];
  const places: PhonePlace[] = [];
  const seen = new Set<string>();
  results.forEach((r, i) => {
    if (!r) return;
    if (r.street) streets.push({ name: r.street, location: points[i] as LatLng });
    for (const place of r.places) {
      // Neighbouring stops' searches overlap; send each place once.
      const key = `${place.name}@${keyOf(place.location)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      places.push(place);
    }
  });
  return {
    places: places.slice(0, PHONE_PLACES_MAX),
    streets: streets.slice(0, PHONE_STREETS_MAX),
  };
}
