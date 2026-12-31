import AppKit
import Observation
import RetoucheKit

/// What the bar and the menu both act on.
@Observable
final class Controls {
  private static let hearingKey = "hearing"

  let recorder: Recorder
  let pane = TranscriptPane()
  /// What macOS still has to allow before anything can be recorded.
  private(set) var missing: [Permission] = Permission.missing
  private(set) var multilingual: [Hearing] = []
  private(set) var languages: [SpeechLanguage] = []
  var hearing: Hearing? {
    didSet { UserDefaults.standard.set(hearing?.id, forKey: Self.hearingKey) }
  }
  private(set) var hasMistralKey: Bool

  private let mistral = Mistral()

  init(recorder: Recorder) {
    self.recorder = recorder
    hasMistralKey = mistral.hasKey
  }

  var isMistralKeyRefused: Bool { recorder.phase == .idle(.mistralKeyRefused) }

  var needsMistralKey: Bool { hearing == .mistral && (!hasMistralKey || isMistralKeyRefused) }

  var needsKeyboard: Bool { needsMistralKey || pane.isOpen }

  var canRecord: Bool { missing.isEmpty && hearing != nil && !needsMistralKey }

  func loadHearings() async {
    multilingual = Hearing.multilingual()
    languages = await SpeechLanguage.all()
    hearing = await Hearing.preferred(id: UserDefaults.standard.string(forKey: Self.hearingKey))
  }

  func saveMistralKey(_ key: String) async throws(MistralKeyProblem) {
    try await mistral.save(key: key)
    hasMistralKey = true
    recorder.forgetProblem()
  }

  func forgetMistralKey() {
    do {
      try mistral.forgetKey()
      hasMistralKey = false
    } catch {
      let alert = NSAlert()
      alert.messageText = "The Mistral key can't be deleted"
      alert.informativeText = "Delete “Retouche Mistral key” in Keychain Access."
      alert.runModal()
    }
  }

  func record() {
    // One can be taken back in System Settings at any time.
    missing = Permission.missing
    guard canRecord, let hearing else { return }
    recorder.start(hearingWith: hearing)
  }

  /// macOS tells nobody when a permission changes, so this looks again until none is missing.
  func waitForPermissions() async {
    while !missing.isEmpty, !Task.isCancelled {
      try? await Task.sleep(for: .seconds(1))
      missing = Permission.missing
    }
  }
}
