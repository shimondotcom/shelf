import CryptoKit
import Foundation

/// The code in the "Sign in to Shelf" message: a hash of a secret that stays on this phone, so the message
/// alone signs nobody in (server/signIn.js, src/lib/signInRequest.js).
struct WhatsAppRequest {
    static let dewey = "12165009420" // src/lib/dewey.js
    private static let alphabet = Array("ABCDEFGHJKMNPQRSTUVWXYZ23456789") // no 0/O, 1/I/L

    let secret: String

    init(secret: String = (0..<32).map { _ in String(format: "%02x", UInt8.random(in: .min ... .max)) }.joined()) {
        self.secret = secret
    }

    var code: String {
        "LOGIN-" + String(SHA256.hash(data: Data(secret.utf8)).prefix(10).map { Self.alphabet[Int($0) % Self.alphabet.count] })
    }

    /// Opens the chat with Dewey with the message typed in.
    var url: URL {
        var link = URLComponents(string: "https://wa.me/\(Self.dewey)")!
        link.queryItems = [URLQueryItem(name: "text", value: "\(t("Sign in to Shelf")): \(code)")]
        return link.url!
    }
}
