import Foundation
import Security

/// Keeps the sign-in on this phone only: it isn't in backups and doesn't go to iCloud.
enum Keychain {
    private static func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "is.shelf.app", kSecAttrAccount as String: key]
    }

    static func read(_ key: String) -> Data? {
        var found: AnyObject?
        let ask = query(key).merging([kSecReturnData as String: true]) { $1 }
        return SecItemCopyMatching(ask as CFDictionary, &found) == errSecSuccess ? found as? Data : nil
    }

    static func save(_ data: Data?, as key: String) {
        SecItemDelete(query(key) as CFDictionary)
        guard let data else { return }
        let row = query(key).merging([
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]) { $1 }
        SecItemAdd(row as CFDictionary, nil)
    }
}
