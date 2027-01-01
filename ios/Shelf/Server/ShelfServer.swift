import Foundation

/// Where Shelf runs. A copy of Shelf of your own: change these in ios/Config.xcconfig.
enum Settings {
    private static func value(_ key: String) -> String { Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "" }
    static let site = "https://\(value("ShelfSiteHost"))"
    static let authURL = "https://\(value("ShelfAuthHost"))"
    static let authKey = value("ShelfAuthKey") // the public key every visitor of the website gets
}

enum ServerError: LocalizedError {
    case signedOut, failed

    var errorDescription: String? { t("Something went wrong. Please try again.") }
}

/// The website's own functions (functions/*.ts), so the rules about who sees what stay in one place.
enum ShelfServer {
    @MainActor
    static func call<T: Decodable>(_ name: String, _ body: [String: Any] = [:], session: Session? = nil, as type: T.Type = T.self) async throws -> T {
        if let stub = Stubs.answer(name, body) { return try JSONDecoder().decode(T.self, from: stub) }
        let sent = try JSONSerialization.data(withJSONObject: body)
        var (data, status) = try await send(name, sent, token: await session?.accessToken())
        if status == 401, let session, let token = await session.accessToken(renew: true) {
            (data, status) = try await send(name, sent, token: token)
        }
        if status == 401 { throw ServerError.signedOut }
        guard (200..<300).contains(status) else { throw ServerError.failed }
        return try JSONDecoder().decode(T.self, from: data)
    }

    private static func send(_ name: String, _ body: Data, token: String?) async throws -> (Data, Int) {
        guard let url = URL(string: "\(Settings.site)/api/fn/\(name)") else { throw ServerError.failed }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = body
        let (data, response) = try await URLSession.shared.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    }

    /// The signed-in person's own row: the database shows nobody else's.
    @MainActor
    static func profile(session: Session) async throws -> Profile? {
        if let stub = Stubs.answer("profile", [:]) { return try JSONDecoder().decode(Profile.self, from: stub) }
        guard let token = await session.accessToken(), let id = userID(in: token),
              let url = URL(string: "\(Settings.authURL)/rest/v1/users?select=email,full_name&auth_user_id=eq.\(id)") else { return nil }
        var request = URLRequest(url: url)
        request.setValue(Settings.authKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, _) = try await URLSession.shared.data(for: request)
        return try JSONDecoder().decode([Profile].self, from: data).first
    }

    /// The account's id, from the middle part of the token.
    static func userID(in token: String) -> String? {
        let parts = token.split(separator: ".")
        guard parts.count == 3 else { return nil }
        var middle = parts[1].replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        middle += String(repeating: "=", count: (4 - middle.count % 4) % 4)
        guard let data = Data(base64Encoded: middle),
              let claims = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let id = claims["sub"] as? String, UUID(uuidString: id) != nil else { return nil }
        return id
    }
}

/// Made-up answers for the screenshots and tests (ShelfUITests), so they never touch a real account.
/// Left out of the app people get.
enum Stubs {
    #if DEBUG
    private static let all: [String: Any] = {
        guard let text = ProcessInfo.processInfo.environment["SHELF_STUBS"],
              let answers = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return [:] }
        return answers
    }()

    static let signedIn = all["profile"] != nil
    static let dark = ProcessInfo.processInfo.environment["SHELF_DARK"] != nil

    static func answer(_ name: String, _ body: [String: Any]) -> Data? {
        let key = (body["action"] as? String).map { "\(name):\($0)" } ?? name
        return all[key].flatMap { try? JSONSerialization.data(withJSONObject: $0) }
    }
    #else
    static let signedIn = false
    static let dark = false
    static func answer(_ name: String, _ body: [String: Any]) -> Data? { nil }
    #endif
}
