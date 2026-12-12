/**
 * Dragging pins in C4 (spec §3 C4) so the creator can see where a pin goes.
 *
 * - **Straight away.** Apple Maps drags only a selected pin, so every pin is pre-selected: right
 *   after *Generate for me* nothing has been tapped, and a press-and-drag would do nothing.
 * - **Above the finger.** Apple Maps keeps a dragged pin under the finger. On iPhone the pin is
 *   hidden while it moves and a copy is drawn PIN_LIFT_PT above the finger, with a short line
 *   down to it; the pin lands where the copy is (shared/pinDrag.ts). A press that barely moves
 *   leaves it where it was. Google Maps on Android lifts a dragged marker itself, so there the
 *   pin lands where the map says.
 *
 * The copy follows the finger in its own component, so a drag doesn't redraw the whole screen.
 */
import { liftedBy, pinDrop, type LatLng, type VisibleMap } from '@qualk/shared';
import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, type LayoutChangeEvent } from 'react-native';
import { Polyline, type Region } from 'react-native-maps';

import { StartMarker, StopMarker, type PinDrag } from '@/components/MapPieces';
import { colors } from '@/theme/tokens';

const LIFT = Platform.OS === 'ios';

export type PinLook = { kind: 'start' } | { kind: 'stop'; number: number };

interface Dragging {
  key: string;
  look: PinLook;
  finger: LatLng;
}

function dragStore() {
  let current: Dragging | undefined;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(next: Dragging | undefined) {
      current = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}
type DragStore = ReturnType<typeof dragStore>;

interface Frame {
  region?: Region;
  width: number;
  height: number;
}

function visible(frame: Frame): VisibleMap | undefined {
  const r = frame.region;
  if (!r || frame.width <= 0 || frame.height <= 0) return undefined;
  return { ...frame, latitudeDelta: r.latitudeDelta, longitudeDelta: r.longitudeDelta };
}

export function usePinDrag(): {
  /** Spread onto the map: it needs the map's size and visible region. */
  mapProps: {
    onLayout: (e: LayoutChangeEvent) => void;
    onRegionChangeComplete: (r: Region) => void;
  };
  /** A pin's drag; `onDrop` gets where it lands. */
  pin: (key: string, look: PinLook, from: LatLng, onDrop: (to: LatLng) => void) => PinDrag;
  /** The lifted copy, drawn inside the map. */
  overlay: ReactNode;
} {
  const frame = useRef<Frame>({ width: 0, height: 0 });
  const store = useMemo(() => dragStore(), []);
  const [hiddenKey, setHiddenKey] = useState<string>();

  const mapProps = useMemo(
    () => ({
      onLayout: (e: LayoutChangeEvent) => {
        frame.current.width = e.nativeEvent.layout.width;
        frame.current.height = e.nativeEvent.layout.height;
      },
      onRegionChangeComplete: (r: Region) => {
        frame.current.region = r;
      },
    }),
    [],
  );

  const pin = (
    key: string,
    look: PinLook,
    from: LatLng,
    onDrop: (to: LatLng) => void,
  ): PinDrag => ({
    preselect: Platform.OS === 'ios',
    hidden: hiddenKey === key,
    onStart: (c) => {
      if (!LIFT || !visible(frame.current)) return;
      store.set({ key, look, finger: c });
      setHiddenKey(key);
    },
    onMove: (c) => {
      const d = store.get();
      if (d?.key === key) store.set({ ...d, finger: c });
    },
    onEnd: (c) => {
      const lifted = store.get()?.key === key;
      store.set(undefined);
      setHiddenKey(undefined);
      const view = visible(frame.current);
      if (!lifted || !view) {
        onDrop(c);
        return;
      }
      const to = pinDrop(from, c, view);
      if (to) onDrop(to);
    },
  });

  const overlay = <LiftedPin store={store} frame={frame} />;
  return { mapProps, pin, overlay };
}

function LiftedPin({ store, frame }: { store: DragStore; frame: { current: Frame } }) {
  const drag = useSyncExternalStore(store.subscribe, store.get);
  const view = drag ? visible(frame.current) : undefined;
  if (!drag || !view) return null;
  const at = liftedBy(drag.finger, view);
  return (
    <>
      <Polyline
        coordinates={[drag.finger, at]}
        strokeColor={colors.ink}
        strokeWidth={2}
        lineDashPattern={[3, 4]}
      />
      {drag.look.kind === 'start' ? (
        <StartMarker coordinate={at} />
      ) : (
        <StopMarker coordinate={at} number={drag.look.number} tone="selected" />
      )}
    </>
  );
}
