/**
 * Dragging a pin with it lifted above the finger (spec §3 C4; the app's features/pinDrag.tsx).
 * Apple Maps keeps a dragged pin under the finger, where it can't be seen, so on iPhone the pin
 * is drawn PIN_LIFT_PT above the finger and dropped there. The visible region and the map's size
 * turn points on screen into degrees, for a north-up map without tilt, as C4's is.
 */
import type { LatLng } from './types';

/** The part of the map on screen: its region's spans in degrees and the view's size in points. */
export interface VisibleMap {
  latitudeDelta: number;
  longitudeDelta: number;
  width: number;
  height: number;
}

/** How far above the finger a dragged pin is drawn, in points: clear of a fingertip. */
export const PIN_LIFT_PT = 64;
/** A drag shorter than this, in points, leaves the pin where it was. */
export const PIN_MIN_MOVE_PT = 8;

/** The point `pts` above `p` on screen. */
export function liftedBy(p: LatLng, view: VisibleMap, pts = PIN_LIFT_PT): LatLng {
  return {
    latitude: p.latitude + (pts * view.latitudeDelta) / view.height,
    longitude: p.longitude,
  };
}

/** How far apart two points are on screen, in points. */
export function screenDistancePt(a: LatLng, b: LatLng, view: VisibleMap): number {
  const dy = ((a.latitude - b.latitude) / view.latitudeDelta) * view.height;
  const dx = ((a.longitude - b.longitude) / view.longitudeDelta) * view.width;
  return Math.hypot(dx, dy);
}

/**
 * Where a lifted pin lands when the finger lets go at `finger`: above the finger, where the
 * player saw it, or nowhere new (undefined) if the finger barely moved from `from`, so a long
 * press alone doesn't shift the pin.
 */
export function pinDrop(from: LatLng, finger: LatLng, view: VisibleMap): LatLng | undefined {
  if (screenDistancePt(from, finger, view) < PIN_MIN_MOVE_PT) return undefined;
  return liftedBy(finger, view);
}
