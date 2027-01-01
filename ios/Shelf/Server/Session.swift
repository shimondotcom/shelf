import Foundation
import Observation

struct Tokens: Codable {
    var access: String
    var refresh: String
    var expires: Date
}

struct Profile: Decodable {
    var email: String?
    var full_name: String?
    var pickup_place: Place? // where they last left a book, for the next one

    struct Place: Decodable { var text: String? }
}

enum SignInError: LocalizedError {
    case badCode, tooMany, other

    var errorDescription: String? {
        switch self {
        case .badCode: t("Token has expired or is invalid")
        case .tooMany: t("Too many tries. Wait a minute and try again.")
        case .other: t("Something went wrong. Please try again.")
        }
    }
}

/// Who is signed in on this phone. It talks to Supabase Auth directly, like the website does
/// (src/api/client.js), so both use the same accounts.
@MainActor @Observable
final class Session {
    private(set) var isSignedIn = false
    private(set) var profile: Profile?
    private(set) var ready = false

    @ObservationIgnored private var tokens: Tokens?
    @ObservationIgnored private var refreshing: Task<Tokens?, Never>?
    private static let saved = "session"

    func restore() async {
        defer { ready = true }
        if Stubs.signedIn { isSignedIn = true; await loadProfile(); return }
        guard let data = Keychain.read(Self.saved), let found = try? JSONDecoder().decode(Tokens.self, from: data) else { return }
        tokens = found
        isSignedIn = true
        await loadProfile()
    }

    // MARK: Signing in

    func sendCode(to email: String) async throws {
        _ = try await auth("otp", ["email": email, "create_user": true, "data": ["language": Strings.language]])
    }

    func signIn(email: String, code: String) async throws {
        try await start(auth("verify", ["type": "email", "email": email, "token": code]))
    }

    /// `token` comes from the server once Dewey's digits were right (server/signIn.js).
    func signIn(token: String) async throws {
        try await start(auth("verify", ["type": "magiclink", "token_hash": token]))
    }

    /// Only this phone. Other devices stay signed in.
    func signOut() async {
        if let tokens { _ = try? await auth("logout?scope=local", [:], token: tokens.access) }
        forget()
    }

    private func start(_ data: Data) async throws {
        keep(try Self.read(data))
        isSignedIn = true
        await loadProfile()
    }

    private func forget() {
        tokens = nil
        profile = nil
        isSignedIn = false
        Keychain.save(nil, as: Self.saved)
    }

    private func keep(_ new: Tokens) {
        tokens = new
        Keychain.save(try? JSONEncoder().encode(new), as: Self.saved)
    }

    private struct Answer: Decodable {
        var access_token: String
        var refresh_token: String
        var expires_in: Double
    }

    nonisolated static func read(_ data: Data, now: Date = .now) throws -> Tokens {
        let answer = try JSONDecoder().decode(Answer.self, from: data)
        return Tokens(access: answer.access_token, refresh: answer.refresh_token, expires: now.addingTimeInterval(answer.expires_in))
    }

    // MARK: Staying signed in

    /// A token that still works, or nil when nobody is signed in. Each refresh token works once, so
    /// requests made at the same moment wait for the same refresh.
    func accessToken(renew: Bool = false) async -> String? {
        guard let tokens else { return nil }
        if !renew, tokens.expires.timeIntervalSinceNow > 60 { return tokens.access }
        if let refreshing { return await refreshing.value?.access }
        let task = Task { await refresh(tokens) }
        refreshing = task
        let new = await task.value
        refreshing = nil
        return new?.access
    }

    private func refresh(_ old: Tokens) async -> Tokens? {
        do {
            let new = try Self.read(await auth("token?grant_type=refresh_token", ["refresh_token": old.refresh]))
            // They may have signed out meanwhile.
            guard tokens?.refresh == old.refresh else { return nil }
            keep(new)
            return new
        } catch is SignInError {
            return nil // busy: try again later
        } catch let error as Refused {
            // The session was ended somewhere else. Anything temporary shouldn't sign them out.
            if [400, 401, 403].contains(error.status), tokens?.refresh == old.refresh { forget() }
            return nil
        } catch {
            return nil // offline
        }
    }

    func loadProfile() async {
        if let found = try? await ShelfServer.profile(session: self) { profile = found }
    }

    private struct Refused: Error { var status: Int }

    private func auth(_ path: String, _ body: [String: Any], token: String? = nil) async throws -> Data {
        guard let url = URL(string: "\(Settings.authURL)/auth/v1/\(path)") else { throw SignInError.other }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue(Settings.authKey, forHTTPHeaderField: "apikey")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if (200..<300).contains(status) { return data }
        if status == 429 { throw SignInError.tooMany }
        if path == "verify", status < 500 { throw SignInError.badCode }
        if path == "otp" { throw SignInError.other }
        throw Refused(status: status)
    }
}
