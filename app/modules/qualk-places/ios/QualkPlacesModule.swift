import ExpoModulesCore
import MapKit

/// Landmarks near a point from Apple Maps (MKLocalPointsOfInterestRequest), so the phone can
/// name a generated walk's stops without OpenStreetMap (docs/generation.md, Naming stops). Free, no key;
/// names come in the phone's language.
public class QualkPlacesModule: Module {
  /// The kinds of place worth naming a stop after. Shops, cafés and transport are left out; the
  /// server scores these (functions/src/places/phone.ts).
  private static var categories: [MKPointOfInterestCategory] {
    var list: [MKPointOfInterestCategory] = [
      .museum, .park, .nationalPark, .library, .theater, .zoo, .aquarium, .amusementPark,
      .stadium, .marina, .beach, .university,
    ]
    if #available(iOS 18.0, *) {
      list += [.landmark, .castle, .fortress, .nationalMonument, .planetarium]
    }
    return list
  }

  public func definition() -> ModuleDefinition {
    Name("QualkPlaces")

    AsyncFunction("pointsOfInterest") {
      (latitude: Double, longitude: Double, radius: Double) async throws -> [[String: Any]] in
      let center = CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
      let request = MKLocalPointsOfInterestRequest(center: center, radius: radius)
      request.pointOfInterestFilter = MKPointOfInterestFilter(including: Self.categories)
      do {
        let response = try await MKLocalSearch(request: request).start()
        return response.mapItems.compactMap { item in
          guard let name = item.name, !name.isEmpty else { return nil }
          let coordinate: CLLocationCoordinate2D
          if #available(iOS 26.0, *) {
            coordinate = item.location.coordinate
          } else {
            coordinate = item.placemark.coordinate
          }
          return [
            "name": name,
            "latitude": coordinate.latitude,
            "longitude": coordinate.longitude,
            "kind": item.pointOfInterestCategory?.rawValue ?? "",
          ]
        }
      } catch let error as MKError where error.code == .placemarkNotFound {
        // Nothing of these kinds nearby.
        return []
      }
    }
  }
}
