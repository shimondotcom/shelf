import CoreLocation
import Foundation

/// A public street bookcase (functions/getBookcases.ts).
struct Bookcase: Codable, Identifiable, Hashable {
    var id: String
    var name, name_he, address, address_he, area, area_he, city, city_he: String?
    var lat, lng: Double
    var about, hours, website, photo, photo_credit, photo_page: String?

    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }

    /// The name in the phone's language when there is one.
    private func pick(_ main: String?, _ hebrew: String?) -> String? {
        let order = Strings.language == "he" ? [hebrew, main] : [main, hebrew]
        return order.compactMap { $0 }.first { !$0.isEmpty }
    }

    var cityName: String? { pick(city, city_he) }
    private var parts: [String?] { [pick(address, address_he), pick(area, area_he), cityName] }

    /// Many have no name of their own, so they go by their street.
    var title: String { ([pick(name, name_he)] + parts).compactMap { $0 }.first ?? t("Street bookcase") }

    /// The rest of where it is, without repeating the name.
    var place: String {
        parts.compactMap { $0 }.reduce(into: [String]()) { if $1 != title, !$0.contains($1) { $0.append($1) } }.joined(separator: ", ")
    }

    var searched: String { [name, name_he, address, address_he, area, area_he, city, city_he].compactMap { $0 }.joined(separator: " ").plain }
    /// Links on OpenStreetMap are typed by anyone, so only ordinary web addresses open.
    var webPage: URL? { website.flatMap(URL.init(string:)).flatMap { ["http", "https"].contains($0.scheme?.lowercased()) ? $0 : nil } }
}

/// A neighborhood where people lend from home (functions/shared/nearby.ts). It is never the spot of anyone's
/// home: `line` goes around the neighborhood, and without one it's a circle around its middle.
struct Neighborhood: Codable, Identifiable, Hashable {
    struct Shelf: Codable, Hashable { var who: String; var books: Int }

    var id: String
    var area: String
    var lat, lng, radius: Double
    var line: [[Double]]?
    var shelves: [Shelf]
    var books: Int
    var mine: Bool

    /// "Florentin" from "Florentin, Tel Aviv-Yafo".
    var title: String { area.split(separator: ",").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? area }
    var place: String { area.split(separator: ",").dropFirst().joined(separator: ",").trimmingCharacters(in: .whitespaces) }

    /// "S.C.", or "3 shelves" when there are several.
    var label: String {
        if shelves.count == 1, let who = shelves.first?.who, who != Book.reader { return who }
        return tn(shelves.count, "{count} shelf", "{count} shelves")
    }

    var outline: [CLLocationCoordinate2D] {
        if let line, line.count > 2 { return line.filter { $0.count == 2 }.map { .init(latitude: $0[1], longitude: $0[0]) } }
        return (0..<64).map { i in
            let angle = Double(i) / 64 * 2 * .pi
            return .init(latitude: lat + radius * cos(angle) / 110_540, longitude: lng + radius * sin(angle) / (111_320 * cos(lat * .pi / 180)))
        }
    }

    /// Where its number goes: the point inside that is farthest from the line, because the middle of a bent
    /// neighborhood can be outside it.
    var middle: CLLocationCoordinate2D {
        guard let line, line.count > 2 else { return .init(latitude: lat, longitude: lng) }
        return Self.roomiest(line) ?? .init(latitude: lat, longitude: lng)
    }

    static func roomiest(_ line: [[Double]]) -> CLLocationCoordinate2D? {
        let wide = cos((line.first?[1] ?? 0) * .pi / 180)
        let points = line.map { (x: $0[0] * wide, y: $0[1]) }
        guard let left = points.map(\.x).min(), let right = points.map(\.x).max(),
              let low = points.map(\.y).min(), let high = points.map(\.y).max() else { return nil }
        var best: (room: Double, x: Double, y: Double)?
        for i in 1..<24 {
            for j in 1..<24 {
                let x = left + (right - left) * Double(i) / 24, y = low + (high - low) * Double(j) / 24
                var inside = false
                var room = Double.infinity
                for (a, b) in zip(points, points.dropFirst() + points.prefix(1)) {
                    if (a.y > y) != (b.y > y), x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x { inside.toggle() }
                    let length = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)
                    let along = length == 0 ? 0 : max(0, min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / length))
                    room = min(room, hypot(x - a.x - along * (b.x - a.x), y - a.y - along * (b.y - a.y)))
                }
                if inside, room > (best?.room ?? 0) { best = (room, x, y) }
            }
        }
        return best.map { .init(latitude: $0.y, longitude: $0.x / wide) }
    }
}

/// A book on someone's shelf, as a neighbor sees it: initials, never a name.
struct Book: Decodable, Identifiable, Hashable {
    static let reader = "A reader near you" // for someone whose initials would say too much

    var id: String
    var title: String
    var author: String?
    var cover_image: String?
    var description: String?
    var status: String?
    var ownerName: String?
    var deposit: String?
    var mine: Bool?
    var shelf: Int?

    var isFree: Bool { status == "available" }
    var isMine: Bool { mine == true }
    var owner: String { ownerName == Self.reader || ownerName == nil ? t("A reader near you") : ownerName! }
    var ownerLine: String {
        if isMine { return t("Your book") }
        return ownerName == Self.reader || ownerName == nil ? owner : t("{ownerName}'s shelf", ["ownerName": owner])
    }
    /// What the little sign on the plank says.
    var sign: String {
        guard isMine else { return owner }
        return ownerName == Self.reader || ownerName == nil ? t("You") : "\(t("You")) (\(owner))"
    }
}

/// Something on the map someone can open.
enum Spot: Identifiable, Hashable {
    case street(Bookcase), home(Neighborhood)

    var id: String {
        switch self {
        case .street(let bookcase): bookcase.id
        case .home(let area): "home:\(area.id)"
        }
    }

    var coordinate: CLLocationCoordinate2D {
        switch self {
        case .street(let bookcase): bookcase.coordinate
        case .home(let area): .init(latitude: area.lat, longitude: area.lng)
        }
    }
}

extension CLLocationCoordinate2D {
    func meters(to other: CLLocationCoordinate2D) -> Double {
        CLLocation(latitude: latitude, longitude: longitude).distance(from: CLLocation(latitude: other.latitude, longitude: other.longitude))
    }
}

extension String {
    /// For searching: without capitals, accents, Hebrew vowels or punctuation.
    var plain: String {
        let spaced = lowercased().map { "-־–'\"׳״’.,".contains($0) ? " " : String($0) }.joined()
        let bare = spaced.decomposedStringWithCompatibilityMapping.unicodeScalars.filter { !(0x300...0x36f).contains($0.value) && !(0x591...0x5c7).contains($0.value) }
        return String(String.UnicodeScalarView(bare)).split(whereSeparator: \.isWhitespace).joined(separator: " ")
    }
}
