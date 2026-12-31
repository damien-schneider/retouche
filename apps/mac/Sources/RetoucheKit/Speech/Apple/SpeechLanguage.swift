import Foundation
import Speech

/// A language this Mac can turn into text without sending the audio anywhere.
public struct SpeechLanguage: Hashable, Identifiable, Sendable {
  let locale: Locale

  public var id: String { locale.identifier(.bcp47) }

  public var name: String {
    Locale.current.localizedString(forIdentifier: locale.identifier) ?? id
  }

  /// Without the country.
  public var shortName: String {
    locale.language.languageCode.flatMap { Locale.current.localizedString(forLanguageCode: $0.identifier) } ?? name
  }

  public static func all() async -> [SpeechLanguage] {
    await SpeechTranscriber.supportedLocales
      .map(SpeechLanguage.init)
      .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
  }

  /// The one last picked, or the first of the Mac's own languages that can be heard.
  public static func preferred(id: String?) async -> SpeechLanguage? {
    for wanted in [id].compactMap(\.self) + Locale.preferredLanguages {
      if let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: wanted)) {
        return SpeechLanguage(locale: locale)
      }
    }
    return nil
  }

  func transcriber() -> SpeechTranscriber {
    SpeechTranscriber(
      locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults],
      attributeOptions: [.audioTimeRange])
  }

  /// Downloads what macOS needs to hear it, the first time only.
  func install(onProgress: @escaping @Sendable (Double) -> Void) async throws {
    guard let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber()]) else {
      return
    }
    let progress = request.progress.observe(\.fractionCompleted, options: .initial) { progress, _ in
      onProgress(progress.fractionCompleted)
    }
    defer { progress.invalidate() }
    try await request.downloadAndInstall()
  }
}
