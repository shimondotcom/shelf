import Foundation

// The website's translations, with the English text as the key (src/i18n/index.jsx).
//
//   t("{ownerName}'s shelf", ["ownerName": name])
//   tn(count, "{count} book", "{count} books")
//
// `node ios/scripts/strings.mjs` collects what the app uses into Strings/<language>.json, from the website's
// dictionaries and ios/scripts/extra.mjs. `npm test` fails when one is missing or out of date.
enum Strings {
    /// The language iOS opened the app in: the phone's, or the one picked for Shelf in Settings.
    static let language = Bundle.main.preferredLocalizations.first ?? "en"
    static let isRightToLeft = Locale.Language(identifier: language).characterDirection == .rightToLeft

    private static let messages: [String: String] = {
        guard let url = Bundle.main.url(forResource: language, withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: String].self, from: data)) ?? [:]
    }()

    /// What the server said, in the phone's language, or nil when there's no translation of it.
    static func fromServer(_ text: String) -> String? {
        text.isEmpty ? nil : messages[text] ?? (language == "en" ? text : nil)
    }

    static func translate(_ text: String) -> String { messages[text] ?? text }

    static func fill(_ text: String, _ values: [String: String]) -> String {
        values.reduce(text) { text, value in
            // An English title or name inside a Hebrew sentence keeps its own direction.
            text.replacingOccurrences(of: "{\(value.key)}", with: isRightToLeft ? "\u{2068}\(value.value)\u{2069}" : value.value)
        }
    }
}

/// "Florentin · 3 shelves". In Hebrew it's read from the right also when it begins with a name in English.
func dotted(_ parts: [String?]) -> String {
    let words = parts.compactMap { $0 }.filter { !$0.isEmpty }
    guard Strings.isRightToLeft else { return words.joined(separator: " · ") }
    return "\u{200F}" + words.map { "\u{2068}\($0)\u{2069}" }.joined(separator: " · ")
}

func t(_ text: String, _ values: [String: String] = [:]) -> String {
    Strings.fill(Strings.translate(text), values)
}

func tn(_ count: Int, _ one: String, _ other: String) -> String {
    t(count == 1 ? one : other, ["count": count.formatted()])
}
