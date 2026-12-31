import Foundation

/// What turns the voice into words. Mistral finds the language by itself, sentence after sentence.
public enum Hearing: Hashable, Identifiable, Sendable {
  case apple(SpeechLanguage)
  /// Online, with the person's own key.
  case mistral
  case mistralOnThisMac

  public var id: String {
    switch self {
    case .apple(let language): language.id
    case .mistral: "mistral"
    case .mistralOnThisMac: "mistral-on-this-mac"
    }
  }

  /// The ones that hear any language.
  public static func multilingual() -> [Hearing] {
    LocalVoxtral.downloaded() == nil ? [.mistral] : [.mistral, .mistralOnThisMac]
  }

  /// The one last picked, or Apple's in the Mac's own language.
  public static func preferred(id: String?) async -> Hearing? {
    if let picked = multilingual().first(where: { $0.id == id }) {
      return picked
    }
    return await SpeechLanguage.preferred(id: id).map(Hearing.apple)
  }

  var language: String? {
    if case .apple(let language) = self { language.id } else { nil }
  }

  /// Gets a listener ready, and lets go of it after `use`.
  @MainActor
  func withListener(
    onDownload: @escaping @Sendable (Double) -> Void, use: (any Listener) async throws -> Void
  ) async throws {
    switch self {
    case .apple(let language):
      do {
        try await language.install(onProgress: onDownload)
      } catch {
        throw LanguageNotInstalled(cause: error)
      }
      try await use(AppleListener(language: language))
    case .mistral:
      try await use(VoxtralListener(server: Mistral().server()))
    case .mistralOnThisMac:
      guard let model = LocalVoxtral.downloaded() else { throw LocalVoxtralStopped() }
      let running = try await model.start()
      defer { running.stop() }
      do {
        try await use(VoxtralListener(server: running.server))
      } catch is VoxtralFailure {
        throw LocalVoxtralStopped()
      }
    }
  }
}

struct LanguageNotInstalled: Error {
  let cause: any Error
}
