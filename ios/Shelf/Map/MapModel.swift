import CoreLocation
import MapKit
import Observation

/// Where the map should go next. Every one is new, so the same place twice still moves it.
struct Move: Equatable {
    enum To: Equatable { case region(Region), all([Point]) }
    struct Point: Equatable { var lat, lng: Double }
    struct Region: Equatable { var center: Point; var meters: Double }

    let id = UUID()
    let to: To

    static func around(_ c: CLLocationCoordinate2D, meters: Double) -> Move {
        Move(to: .region(.init(center: .init(lat: c.latitude, lng: c.longitude), meters: meters)))
    }

    static func showing(_ places: [CLLocationCoordinate2D]) -> Move {
        Move(to: .all(places.map { .init(lat: $0.latitude, lng: $0.longitude) }))
    }
}

@MainActor @Observable
final class MapModel {
    private struct Bookcases: Codable { var bookcases: [Bookcase] }
    private struct Point: Decodable { var lat, lng: Double }
    private struct Circles: Decodable { var circles: [Neighborhood]; var at: Point? }

    private(set) var bookcases: [Bookcase] = []
    private(set) var neighborhoods: [Neighborhood] = []
    private(set) var failed = false
    private(set) var me: CLLocationCoordinate2D?
    var noLocation = false
    var move: Move?
    /// What the cards under the map show: what's closest to the middle of it.
    private(set) var cards: [Spot] = []

    @ObservationIgnored private let locator = Locator()
    @ObservationIgnored private var center: CLLocationCoordinate2D?
    @ObservationIgnored private var moved = false // by them, or to where they are
    @ObservationIgnored private var index: [String: String] = [:]

    private static let kept = URL.cachesDirectory.appending(path: "bookcases.json")

    /// What was there last time shows at once, and then what's new.
    func load() async {
        if bookcases.isEmpty, let data = try? Data(contentsOf: Self.kept), let old = try? JSONDecoder().decode(Bookcases.self, from: data) {
            show(old.bookcases)
        }
        if locator.isAllowed, !moved { await goToMe() }
        do {
            let new: Bookcases = try await ShelfServer.call("getBookcases")
            failed = false
            show(new.bookcases)
            try? JSONEncoder().encode(new).write(to: Self.kept)
        } catch {
            failed = bookcases.isEmpty
        }
    }

    /// Shelves at people's homes, only for someone signed in.
    func loadNeighborhoods(_ session: Session) async {
        guard session.isSignedIn else { neighborhoods = []; refreshCards(); return }
        guard let found: Circles = try? await ShelfServer.call("nearbyShelves", ["action": "map"], session: session) else { return }
        neighborhoods = found.circles
        refreshCards()
        if let at = found.at, !moved {
            moved = true
            move = .around(.init(latitude: at.lat, longitude: at.lng), meters: 4500)
        }
    }

    private func show(_ new: [Bookcase]) {
        guard new != bookcases else { return }
        bookcases = new
        index = Dictionary(new.map { ($0.id, $0.searched) }) { first, _ in first }
        if !moved, move == nil { move = .showing(opening.map(\.coordinate)) }
        refreshCards()
    }

    /// Israel for people there, because nearly all of them are, and otherwise everything.
    private var opening: [Bookcase] {
        let near = bookcases.filter { (29.4...33.4).contains($0.lat) && (34.2...35.9).contains($0.lng) }
        return TimeZone.current.identifier.hasPrefix("Asia/") && !near.isEmpty ? near : bookcases
    }

    // MARK: Where they are. It stays on the phone: it's never sent to Shelf.

    func goToMe() async {
        noLocation = false
        guard let here = await locator.find() else { noLocation = !locator.isAllowed || me == nil; return }
        me = here
        moved = true
        let near = bookcases.map(\.coordinate).filter { $0.meters(to: here) < 50_000 }.sorted { $0.meters(to: here) < $1.meters(to: here) }
        move = near.isEmpty ? .around(here, meters: 5000) : .showing([here] + near.prefix(4))
    }

    // MARK: The cards

    func looked(at center: CLLocationCoordinate2D, byHand: Bool) {
        self.center = center
        if byHand { moved = true }
        refreshCards()
    }

    private func refreshCards() {
        guard let center else { return }
        let homes = neighborhoods.map(Spot.home).filter { $0.coordinate.meters(to: center) < 10_000 }
        cards = Self.nearest(homes, to: center, 6) + Self.nearest(bookcases.map(Spot.street), to: center, 10)
    }

    private static func nearest(_ spots: [Spot], to center: CLLocationCoordinate2D, _ most: Int) -> [Spot] {
        Array(spots.map { ($0, $0.coordinate.meters(to: center)) }.sorted { $0.1 < $1.1 }.prefix(most).map(\.0))
    }

    func distance(to spot: Spot) -> String? {
        guard let me, case .street = spot else { return nil } // a neighborhood's distance would say where a home is
        let meters = spot.coordinate.meters(to: me)
        let shown = Measurement(value: meters < 950 ? max(10, (meters / 10).rounded() * 10) : meters / 1000, unit: meters < 950 ? UnitLength.meters : .kilometers)
        return shown.formatted(.measurement(width: .abbreviated, usage: .asProvided, numberFormatStyle: .number.precision(.fractionLength(0...(meters >= 950 && meters < 9500 ? 1 : 0)))))
    }

    // MARK: Searching

    func neighborhoods(matching query: String) -> [Neighborhood] {
        let words = query.plain.split(separator: " ")
        return neighborhoods.filter { area in words.allSatisfy { area.area.plain.contains($0) } }
    }

    func bookcases(matching query: String) -> [Bookcase] {
        let words = query.plain.split(separator: " ")
        let found = words.isEmpty ? bookcases : bookcases.filter { b in words.allSatisfy { index[b.id]?.contains($0) == true } }
        guard let from = me ?? center else { return found }
        return found.map { ($0, $0.coordinate.meters(to: from)) }.sorted { $0.1 < $1.1 }.map(\.0)
    }

    /// Any place in the world, asked of Apple Maps only when someone presses search.
    func find(_ query: String) async -> Bool {
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = query
        request.resultTypes = [.address, .pointOfInterest]
        guard let found = try? await MKLocalSearch(request: request).start(), !found.mapItems.isEmpty else { return false }
        moved = true
        let span = found.boundingRegion.span.latitudeDelta * 111_000
        move = .around(found.boundingRegion.center, meters: max(800, span))
        return true
    }

    func go(to spot: Spot) {
        moved = true
        move = .around(spot.coordinate, meters: 1600)
    }
}

/// Asks for the location once, when someone taps the button.
@MainActor
final class Locator: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var waiting: [CheckedContinuation<CLLocationCoordinate2D?, Never>] = []

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    var isAllowed: Bool { [.authorizedWhenInUse, .authorizedAlways].contains(manager.authorizationStatus) }

    func find() async -> CLLocationCoordinate2D? {
        await withCheckedContinuation { done in
            waiting.append(done)
            guard waiting.count == 1 else { return }
            switch manager.authorizationStatus {
            case .notDetermined: manager.requestWhenInUseAuthorization()
            case .denied, .restricted: finish(nil)
            default: manager.requestLocation()
            }
        }
    }

    private func finish(_ place: CLLocationCoordinate2D?) {
        let done = waiting
        waiting = []
        done.forEach { $0.resume(returning: place) }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            guard !waiting.isEmpty else { return }
            switch self.manager.authorizationStatus {
            case .notDetermined: break
            case .denied, .restricted: finish(nil)
            default: self.manager.requestLocation()
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        let place = locations.last?.coordinate
        Task { @MainActor in finish(place) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in finish(nil) }
    }
}
