/**
 * Map, markers and lines (spec §10). Apple Maps on iOS, Google Maps on Android. Without an
 * Android Maps key the map is replaced by a calm placeholder, so everything else still works.
 */
import { teamInitials, type LatLng } from '@qualk/shared';
import { forwardRef, useEffect, useState, type ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import MapView, {
  Circle,
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
  type MapViewProps,
  type Region,
} from 'react-native-maps';

import { mapsAvailable } from '@/lib/env';
import { colors, fonts, teamColor } from '@/theme/tokens';

import { Icon } from './Icon';
import { Txt } from './Txt';

export type { Region };
export type QMapRef = MapView;

/** The air between the sheet's top edge and the bottom of Apple Maps' logo. */
const MARK_GAP = 8;
/** The logo's frame has room under the word "Maps"; Legal goes this much higher to sit level. */
const LEGAL_RAISE = 11;

/**
 * `bottomCover` is how much of the map's bottom edge a sheet or card hides. On iPhone Apple Maps'
 * logo and "Legal" link are lifted by that much, so they show above the sheet, where people (and
 * App Review) can see them. It is capped, since at full height there is no map left to show them
 * on. Only the two marks move: a map margin (`mapPadding`) would also move the map's centre, which
 * the screens use to place the Start pin and to fit routes.
 */
export const QMap = forwardRef<
  MapView,
  MapViewProps & { style?: StyleProp<ViewStyle>; children?: ReactNode; bottomCover?: number }
>(function QMap({ style, children, bottomCover, ...props }, ref) {
  const { height: windowH } = useWindowDimensions();
  // Zero leaves that edge where Apple puts it.
  const lift = (raise: number) =>
    Platform.OS === 'ios' && bottomCover
      ? { top: 0, right: 0, left: 0, bottom: Math.min(bottomCover, windowH * 0.6) + raise }
      : undefined;
  if (!mapsAvailable) {
    return (
      <View
        style={[style, styles.placeholder]}
        accessibilityLabel="Map not available in this build"
      >
        <Icon name="map" size={36} color={colors.controlBorder} />
        <Txt variant="caption" color={colors.muted} center>
          Map needs a Google Maps key on Android.{'\n'}Everything else works without it.
        </Txt>
      </View>
    );
  }
  return (
    <MapView
      ref={ref}
      style={style}
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      showsPointsOfInterests={false}
      showsCompass={false}
      toolbarEnabled={false}
      pitchEnabled={false}
      rotateEnabled={false}
      appleLogoInsets={lift(MARK_GAP)}
      legalLabelInsets={lift(MARK_GAP + LEGAL_RAISE)}
      {...props}
    >
      {children}
    </MapView>
  );
});

/** A region that fits all points, with some air around them. */
export function regionFor(points: LatLng[], minDelta = 0.006): Region | undefined {
  if (points.length === 0) return undefined;
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(minDelta, (maxLat - minLat) * 1.6),
    longitudeDelta: Math.max(minDelta, (maxLng - minLng) * 1.6),
  };
}

/**
 * Custom marker views must re-render when their content changes; tracking is switched off
 * again shortly after, which keeps Android smooth.
 */
function useTracks(deps: unknown[]): boolean {
  const key = JSON.stringify(deps);
  const [settled, setSettled] = useState<string>();
  useEffect(() => {
    const t = setTimeout(() => setSettled(key), 500);
    return () => clearTimeout(t);
  }, [key]);
  return settled !== key;
}

/**
 * A pin the creator can drag (features/pinDrag.tsx). `preselect` lets Apple Maps drag a pin
 * nobody has tapped yet; `hidden` hides it while its lifted copy is drawn above the finger.
 */
export interface PinDrag {
  preselect: boolean;
  hidden: boolean;
  onStart: (c: LatLng) => void;
  onMove: (c: LatLng) => void;
  onEnd: (c: LatLng) => void;
}

function dragProps(drag: PinDrag | undefined) {
  if (!drag) return {};
  return {
    draggable: true,
    isPreselected: drag.preselect,
    opacity: drag.hidden ? 0 : 1,
    onDragStart: (e: { nativeEvent: { coordinate: LatLng } }) =>
      drag.onStart(e.nativeEvent.coordinate),
    onDrag: (e: { nativeEvent: { coordinate: LatLng } }) => drag.onMove(e.nativeEvent.coordinate),
    onDragEnd: (e: { nativeEvent: { coordinate: LatLng } }) => drag.onEnd(e.nativeEvent.coordinate),
  };
}

/** The meeting point: an ink circle with "S" (spec §14: ink is the start pin). */
export function StartMarker({
  coordinate,
  drag,
  onPress,
}: {
  coordinate: LatLng;
  drag?: PinDrag;
  onPress?: () => void;
}) {
  const tracks = useTracks([]);
  return (
    <Marker
      coordinate={coordinate}
      {...dragProps(drag)}
      onPress={onPress}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracks}
      accessibilityLabel="Start"
      zIndex={5}
    >
      <View style={[styles.pin, { backgroundColor: colors.ink }]}>
        <Txt style={styles.pinText} color={colors.white} maxFontSizeMultiplier={1}>
          S
        </Txt>
      </View>
    </Marker>
  );
}

export type StopTone = 'normal' | 'selected' | 'problem' | 'done' | 'muted';

export function StopMarker({
  coordinate,
  number,
  tone = 'normal',
  drag,
  onPress,
  label,
}: {
  coordinate: LatLng;
  number: number;
  tone?: StopTone;
  drag?: PinDrag;
  onPress?: () => void;
  label?: string;
}) {
  const tracks = useTracks([tone, number]);
  const bg =
    tone === 'problem'
      ? colors.error
      : tone === 'done'
        ? '#8FA197'
        : tone === 'muted'
          ? colors.controlBorder
          : colors.accent;
  const selected = tone === 'selected';
  return (
    <Marker
      coordinate={coordinate}
      {...dragProps(drag)}
      onPress={onPress}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracks}
      accessibilityLabel={label ?? `Stop ${number}`}
      zIndex={selected ? 10 : 4}
    >
      <View
        style={[
          styles.pin,
          { backgroundColor: selected ? colors.ink : bg },
          selected ? styles.pinSelected : null,
        ]}
      >
        <Txt style={styles.pinText} color={colors.white} maxFontSizeMultiplier={1}>
          {number}
        </Txt>
      </View>
    </Marker>
  );
}

export function TeamMapMarker({
  coordinate,
  name,
  colorIndex,
  dimmed,
  onPress,
  label,
}: {
  coordinate: LatLng;
  name: string;
  colorIndex: number;
  dimmed?: boolean;
  onPress?: () => void;
  label: string;
}) {
  const tracks = useTracks([dimmed, name]);
  return (
    <Marker
      coordinate={coordinate}
      onPress={onPress}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={tracks}
      accessibilityLabel={label}
      zIndex={8}
      opacity={dimmed ? 0.5 : 1}
    >
      <View style={[styles.team, { backgroundColor: teamColor(colorIndex) }]}>
        <Txt style={styles.teamText} color={colors.white} maxFontSizeMultiplier={1}>
          {teamInitials(name)}
        </Txt>
      </View>
    </Marker>
  );
}

/** Straight legs between pins, dashed: there is no routed path before M4 (m1-design §1). */
export function RouteLine({ points, color = colors.accent }: { points: LatLng[]; color?: string }) {
  if (points.length < 2) return null;
  return (
    <Polyline
      coordinates={points}
      strokeColor={color}
      strokeWidth={3}
      lineDashPattern={[8, 8]}
      lineCap="round"
    />
  );
}

/** The credit for routes and place names from OpenStreetMap via openrouteservice (spec §10). */
export const MAP_ATTRIBUTION = '© OpenStreetMap contributors · openrouteservice';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';

/**
 * The OSM credit over a map, small and quiet (ODbL). Place it with `style`; it takes no touches,
 * so the map under it still pans. Settings carries the same line with a link.
 */
export function MapAttribution({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[styles.attribution, style]}>
      <Txt variant="caption" color={colors.secondary} maxFontSizeMultiplier={1.4}>
        {MAP_ATTRIBUTION}
      </Txt>
    </View>
  );
}

export function RadiusCircle({ center, radiusM }: { center: LatLng; radiusM: number }) {
  return (
    <Circle
      center={center}
      radius={radiusM}
      strokeColor={colors.accent}
      strokeWidth={1.5}
      fillColor="rgba(31, 111, 74, 0.12)"
    />
  );
}

const styles = StyleSheet.create({
  attribution: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  placeholder: {
    backgroundColor: colors.mapBase,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 24,
  },
  pin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: colors.white,
  },
  pinSelected: { width: 42, height: 42, borderRadius: 21, borderWidth: 3 },
  pinText: { fontFamily: fonts.heading, fontSize: 15, lineHeight: 18 },
  team: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: colors.white,
  },
  teamText: { fontFamily: fonts.heading, fontSize: 13, lineHeight: 16 },
});
