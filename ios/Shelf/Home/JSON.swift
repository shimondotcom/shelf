import Foundation

/// Any JSON, for what the app only passes on, like a book from the catalogue on its way to the shelf.
enum JSON: Decodable, Hashable {
    case text(String), number(Double), flag(Bool), list([JSON]), object([String: JSON]), none

    init(from decoder: Decoder) throws {
        let value = try decoder.singleValueContainer()
        if value.decodeNil() { self = .none } else if let it = try? value.decode(Bool.self) { self = .flag(it) }
        else if let it = try? value.decode(Double.self) { self = .number(it) } else if let it = try? value.decode(String.self) { self = .text(it) }
        else if let it = try? value.decode([JSON].self) { self = .list(it) } else { self = .object(try value.decode([String: JSON].self)) }
    }

    /// For JSONSerialization.
    var any: Any {
        switch self {
        case .text(let it): it
        case .number(let it): it == it.rounded() && abs(it) < 1e12 ? Int(it) as Any : it as Any
        case .flag(let it): it
        case .list(let it): it.map(\.any)
        case .object(let it): it.mapValues(\.any)
        case .none: NSNull()
        }
    }

    var string: String {
        switch self {
        case .text(let it): it
        case .number: "\(any)"
        default: ""
        }
    }

    var isEmpty: Bool {
        switch self {
        case .none: true
        case .text(let it): it.isEmpty
        case .list(let it): it.isEmpty
        default: false
        }
    }
}
