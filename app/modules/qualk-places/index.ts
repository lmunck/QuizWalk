/**
 * Landmarks near a point from Apple Maps (see ios/QualkPlacesModule.swift). Null on Android,
 * which has no free equivalent, and on iPhone builds made before the module existed.
 */
import { NativeModule, requireOptionalNativeModule } from 'expo';

export interface NativePlace {
  name: string;
  latitude: number;
  longitude: number;
  /** Apple's category, for example 'MKPOICategoryMuseum'. */
  kind: string;
}

declare class QualkPlacesModule extends NativeModule {
  pointsOfInterest(latitude: number, longitude: number, radiusM: number): Promise<NativePlace[]>;
}

export default requireOptionalNativeModule<QualkPlacesModule>('QualkPlaces');
