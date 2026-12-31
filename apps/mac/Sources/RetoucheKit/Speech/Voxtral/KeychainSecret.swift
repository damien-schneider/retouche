import Foundation
import Security

struct KeychainRefused: Error {
  let status: OSStatus
}

/// A secret in the login keychain. macOS encrypts it, and asks the person before another app reads it.
struct KeychainSecret: Sendable {
  let service: String
  let account: String
  /// As Keychain Access names it.
  let label: String

  /// Never makes macOS ask: the secret itself is not read.
  var isSaved: Bool {
    SecItemCopyMatching(item as CFDictionary, nil) == errSecSuccess
  }

  func read() throws -> String {
    var found: CFTypeRef?
    try check(SecItemCopyMatching(item.merging([kSecReturnData: true]) { $1 } as CFDictionary, &found))
    guard let data = found as? Data else { throw KeychainRefused(status: errSecDecode) }
    return String(decoding: data, as: UTF8.self)
  }

  func save(_ secret: String) throws {
    let value: [CFString: Any] = [kSecValueData: Data(secret.utf8), kSecAttrLabel: label]
    let status = SecItemUpdate(item as CFDictionary, value as CFDictionary)
    if status == errSecItemNotFound {
      try check(SecItemAdd(item.merging(value) { $1 } as CFDictionary, nil))
    } else {
      try check(status)
    }
  }

  func delete() throws {
    try check(SecItemDelete(item as CFDictionary))
  }

  private var item: [CFString: Any] {
    [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account]
  }
}

private func check(_ status: OSStatus) throws {
  guard status == errSecSuccess else { throw KeychainRefused(status: status) }
}
