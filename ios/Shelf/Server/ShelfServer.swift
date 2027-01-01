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
    /// What the server said about it. `code` is for the app, like "share_first".
    case refused(String, code: String?, status: Int)
    case said(String) // in the phone's language already

    var errorDescription: String? {
        if case .said(let words) = self { return words }
        if case .refused(let words, _, let status) = self, status < 500, let said = Strings.fromServer(words) { return said }
        return t("Something went wrong. Please try again.")
    }

    var code: String? { if case .refused(_, let code, _) = self { code } else { nil } }
    var status: Int? { if case .refused(_, _, let status) = self { status } else { nil } }
}

/// The website's own functions (functions/*.ts), so the rules about who sees what stay in one place.
enum ShelfServer {
    /// `at` is "fn" for a function, "agent" for what reads photos (api/agent), which can take a minute or two.
    @MainActor
    static func call<T: Decodable>(_ name: String, _ body: [String: Any] = [:], at place: String = "fn", session: Session? = nil, as type: T.Type = T.self) async throws -> T {
        if let stub = Stubs.answer(name, body) { return try JSONDecoder().decode(T.self, from: stub) }
        guard let url = URL(string: "\(Settings.site)/api/\(place)/\(name)") else { throw ServerError.failed }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = place == "agent" ? 300 : 60
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        return try JSONDecoder().decode(T.self, from: await send(request, session: session))
    }

    /// For calls whose answer doesn't matter, only that it worked.
    @MainActor
    static func run(_ name: String, _ body: [String: Any] = [:], session: Session) async throws {
        let _: Anything = try await call(name, body, session: session)
    }

    private struct Anything: Decodable { init(from decoder: Decoder) throws {} }
    private struct Problem: Decodable { var error: String?; var code: String?; var limit: Int? }

    @MainActor
    private static func send(_ request: URLRequest, session: Session?) async throws -> Data {
        var (data, status) = try await fetch(request, token: await session?.accessToken())
        if status == 401, let session, let token = await session.accessToken(renew: true) {
            (data, status) = try await fetch(request, token: token)
        }
        if status == 401 { throw ServerError.signedOut }
        guard (200..<300).contains(status) else {
            let problem = try? JSONDecoder().decode(Problem.self, from: data)
            if status == 429, let limit = problem?.limit { throw ServerError.said(t("That's {limit} photos today, which is Shelf's daily limit. Try again tomorrow.", ["limit": limit.formatted()])) }
            throw ServerError.refused(problem?.error ?? "", code: problem?.code, status: status)
        }
        return data
    }

    private static func fetch(_ request: URLRequest, token: String?) async throws -> (Data, Int) {
        var request = request
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        let (data, response) = try await URLSession.shared.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    }

    // MARK: The database, which shows people only what is theirs

    /// Rows of a table, newest first. Say which columns: on some tables the database refuses others.
    @MainActor
    static func rows<T: Decodable>(_ table: String, _ columns: String, where filters: [String: String], most: Int = 1000, session: Session, as type: T.Type = T.self) async throws -> [T] {
        if let stub = Stubs.answer("rows:\(table)", [:]) { return try JSONDecoder().decode([T].self, from: stub) }
        var found: [T] = []
        while found.count < most {
            let page = min(1000, most - found.count)
            let asked = filters.merging(["select": columns, "order": "created_date.desc,id.desc", "limit": "\(page)", "offset": "\(found.count)"]) { $1 }
            let query = asked.map { "\($0.key)=\(escaped($0.value))" }.joined(separator: "&")
            let rows = try JSONDecoder().decode([T].self, from: await database("\(table)?\(query)", session: session))
            found += rows
            if rows.count < page { break }
        }
        return found
    }

    /// For a filter: any of these.
    static func anyOf(_ values: [String]) -> String {
        "in.(\(values.map { "\"\($0.replacingOccurrences(of: "\"", with: ""))\"" }.joined(separator: ",")))"
    }

    /// The address of whoever shares their shelf (src/lib/sharedShelf.js), if anyone does.
    @MainActor
    static func partner(session: Session) async throws -> String? {
        if Stubs.signedIn { return nil }
        return try JSONDecoder().decode(String?.self, from: await database("rpc/shelf_partner", session: session, post: true))
    }

    @MainActor
    private static func database(_ path: String, session: Session, post: Bool = false) async throws -> Data {
        guard let url = URL(string: "\(Settings.authURL)/rest/v1/\(path)") else { throw ServerError.failed }
        var request = URLRequest(url: url)
        request.setValue(Settings.authKey, forHTTPHeaderField: "apikey")
        if post {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = Data("{}".utf8)
        }
        return try await send(request, session: session)
    }

    /// A + in an address would otherwise arrive as a space.
    static func escaped(_ value: String) -> String {
        value.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "-._~"))) ?? ""
    }

    /// Puts a photo where the server reads it, and then deletes it (api/agent/scan.js) -> its path.
    @MainActor
    static func upload(_ jpeg: Data, session: Session) async throws -> String {
        if Stubs.signedIn { return "stub" }
        guard let token = await session.accessToken(), let id = userID(in: token) else { throw ServerError.signedOut }
        let path = "uploads/\(id)/\(UUID().uuidString.lowercased()).jpg"
        guard let url = URL(string: "\(Settings.authURL)/storage/v1/object/covers/\(path)") else { throw ServerError.failed }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 120
        request.setValue(Settings.authKey, forHTTPHeaderField: "apikey")
        request.setValue("image/jpeg", forHTTPHeaderField: "Content-Type")
        request.httpBody = jpeg
        _ = try await send(request, session: session)
        return path
    }

/// The signed-in person's own row: the database shows nobody else's.
    @MainActor
    static func profile(session: Session) async throws -> Profile? {
        if let stub = Stubs.answer("profile", [:]) { return try JSONDecoder().decode(Profile.self, from: stub) }
        guard let token = await session.accessToken(), let id = userID(in: token) else { return nil }
        let data = try await database("users?select=email,full_name,pickup_place:extra->pickup_place&auth_user_id=eq.\(id)", session: session)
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
    private static var all: [String: Any] = {
        guard let text = ProcessInfo.processInfo.environment["SHELF_STUBS"],
              let answers = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return [:] }
        return answers
    }()

    static let signedIn: Bool = all["profile"] != nil
    static let dark = ProcessInfo.processInfo.environment["SHELF_DARK"] != nil

    static func answer(_ name: String, _ body: [String: Any]) -> Data? {
        let key = (body["action"] as? String).map { "\(name):\($0)" } ?? name
        guard let found = all[key] else { return nil }
        // What's different from now on, like a request that isn't waiting any more.
        if let then = (found as? [String: Any])?["_then"] as? [String: Any] { all.merge(then) { $1 } }
        return try? JSONSerialization.data(withJSONObject: found)
    }
    #else
    static let signedIn = false
    static let dark = false
    static func answer(_ name: String, _ body: [String: Any]) -> Data? { nil }
    #endif
}
