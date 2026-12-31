import Foundation

/// The key was there when the recording started, and macOS or the person kept it from Retouche.
struct MistralKeyUnreadable: Error {}

public enum MistralKeyProblem: Error {
  case notSaved
  case refused
  case unreachable
}

/// The person's account at Mistral.
public struct Mistral: Sendable {
  private let api: URL
  private let key: KeychainSecret

  public init() {
    self.init(api: URL(string: "https://api.mistral.ai/v1")!, service: "dev.retouche.mac")
  }

  init(api: URL, service: String) {
    self.api = api
    key = KeychainSecret(service: service, account: "mistral", label: "Retouche Mistral key")
  }

  public var hasKey: Bool { key.isSaved }

  /// Keeps `entered` once Mistral has accepted it.
  public func save(key entered: String) async throws(MistralKeyProblem) {
    let trimmed = entered.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty, trimmed.allSatisfy({ $0.isASCII && !$0.isWhitespace }) else { throw .refused }
    try await check(trimmed)
    do {
      try key.save(trimmed)
    } catch {
      throw .notSaved
    }
  }

  public func forgetKey() throws {
    try key.delete()
  }

  func server() throws -> VoxtralServer {
    guard let key = try? key.read() else { throw MistralKeyUnreadable() }
    return .mistral(api: api, key: key)
  }

  private func check(_ key: String) async throws(MistralKeyProblem) {
    var request = URLRequest(url: api.appending(path: "models"), timeoutInterval: 10)
    request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    let status = try? await (URLSession.shared.data(for: request).1 as? HTTPURLResponse)?.statusCode
    switch status {
    case 200: return
    case 401, 403: throw .refused
    default: throw .unreachable
    }
  }
}
