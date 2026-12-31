import Foundation
import Speech

/// As `SpeechLanguage` is in Rust.
private struct Language: Encodable {
  let id: String
  let name: String
  let shortName: String

  init(_ locale: Locale) {
    let id = locale.identifier(.bcp47)
    let name = Locale.current.localizedString(forIdentifier: locale.identifier) ?? id
    self.id = id
    self.name = name
    shortName =
      locale.language.languageCode.flatMap { Locale.current.localizedString(forLanguageCode: $0.identifier) } ?? name
  }
}

/// Tells one array of languages, by name.
@c(retouche_speech_languages)
public func tellLanguages(
  onlyInstalled: Bool, context: UnsafeMutableRawPointer,
  tell: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>, Int) -> Void,
  end: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>?, Int) -> Void
) {
  let caller = Caller(context: context, tell: tell, end: end)
  caller.answer {
    let locales = await onlyInstalled ? SpeechTranscriber.installedLocales : SpeechTranscriber.supportedLocales
    try caller.tell(
      locales.map(Language.init).sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending })
  }
}

/// Tells one language, or null: the one last picked, or the first of the Mac's own languages that can be heard.
@c(retouche_speech_preferred)
public func tellPreferredLanguage(
  lastPicked: UnsafePointer<UInt8>?, lastPickedBytes: Int, context: UnsafeMutableRawPointer,
  tell: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>, Int) -> Void,
  end: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>?, Int) -> Void
) {
  let caller = Caller(context: context, tell: tell, end: end)
  let picked = lastPicked.map { text($0, lastPickedBytes) }
  caller.answer { try caller.tell(await preferredLanguage(lastPicked: picked)) }
}

private func preferredLanguage(lastPicked: String?) async -> Language? {
  for wanted in [lastPicked].compactMap(\.self) + Locale.preferredLanguages {
    if let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: wanted)) {
      return Language(locale)
    }
  }
  return nil
}

/// Downloads what macOS needs to hear the language, the first time only. Tells how far it is, from 0 to 1.
@c(retouche_speech_install)
public func installLanguage(
  id: UnsafePointer<UInt8>, idBytes: Int, context: UnsafeMutableRawPointer,
  tell: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>, Int) -> Void,
  end: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>?, Int) -> Void
) {
  let caller = Caller(context: context, tell: tell, end: end)
  let locale = Locale(identifier: text(id, idBytes))
  caller.answer { try await install(locale, tellingProgressTo: caller) }
}

private func install(_ locale: Locale, tellingProgressTo caller: Caller) async throws {
  let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber(hearing: locale)])
  guard let request else { return }
  // The observer runs on a thread of its own, at times after it was removed. The stream keeps it off the caller.
  let (fractions, fraction) = AsyncStream<Double>.makeStream(bufferingPolicy: .bufferingNewest(1))
  let observer = request.progress.observe(\.fractionCompleted, options: .initial) { progress, _ in
    fraction.yield(progress.fractionCompleted)
  }
  try await withThrowingTaskGroup { group in
    group.addTask {
      for await fraction in fractions {
        try caller.tell(fraction)
      }
    }
    defer {
      observer.invalidate()
      fraction.finish()
    }
    try await request.downloadAndInstall()
  }
}

func transcriber(hearing locale: Locale) -> SpeechTranscriber {
  SpeechTranscriber(
    locale: locale, transcriptionOptions: [], reportingOptions: [.volatileResults, .fastResults],
    attributeOptions: [.audioTimeRange])
}
