import { describe, expect, it } from 'vitest';

import { liftedBy, PIN_LIFT_PT, pinDrop, screenDistancePt, type VisibleMap } from './pinDrag';

// A 400 × 800 pt map showing 0.008° of latitude and 0.004° of longitude: 0.00001° a point.
const view: VisibleMap = { latitudeDelta: 0.008, longitudeDelta: 0.004, width: 400, height: 800 };
const nyhavn = { latitude: 55.6798, longitude: 12.5906 };

describe('lifting a dragged pin', () => {
  it('draws it straight up the screen, PIN_LIFT_PT above the finger', () => {
    const up = liftedBy(nyhavn, view);
    expect(up.longitude).toBe(nyhavn.longitude);
    expect(up.latitude - nyhavn.latitude).toBeCloseTo(PIN_LIFT_PT * 0.00001, 10);
    expect(screenDistancePt(nyhavn, up, view)).toBeCloseTo(PIN_LIFT_PT, 6);
  });

  it('measures across the screen with each axis’s own scale', () => {
    const right = { latitude: nyhavn.latitude, longitude: nyhavn.longitude + 0.0003 };
    expect(screenDistancePt(nyhavn, right, view)).toBeCloseTo(30, 6);
  });

  it('drops it above the finger, and leaves it where it was after a press that barely moves', () => {
    const finger = { latitude: nyhavn.latitude - 0.001, longitude: nyhavn.longitude + 0.0005 };
    expect(pinDrop(nyhavn, finger, view)).toEqual(liftedBy(finger, view));
    const jitter = { latitude: nyhavn.latitude + 0.00003, longitude: nyhavn.longitude };
    expect(pinDrop(nyhavn, jitter, view)).toBeUndefined();
  });
});
