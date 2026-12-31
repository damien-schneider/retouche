import RetoucheKit
import SwiftUI

/// What opens under the menu bar icon: the bar again, for the keyboard.
struct MenuContent: View {
  @Bindable var controls: Controls

  var body: some View {
    switch controls.recorder.phase {
    case .idle:
      Button("Record", action: controls.record)
        .disabled(!controls.canRecord)
      Menu("Transcribe With") {
        HearingChoices(controls: controls)
      }
    case .recording:
      Button("Stop", action: controls.recorder.stop)
      Button("Copy Prompt for Your Agent") {
        copyAgentPrompt()
      }
    case .preparing, .stopping:
      EmptyView()
    }
    Button(controls.pane.isOpen ? "Hide Transcript" : "Show Transcript", action: controls.pane.toggle)
    Divider()
    AppChoices(controls: controls)
  }
}

/// What is needed once in a while.
struct AppChoices: View {
  let controls: Controls

  var body: some View {
    if controls.hasMistralKey {
      Button("Forget Mistral Key", action: controls.forgetMistralKey)
    }
    Button("Quit Retouche") {
      NSApplication.shared.terminate(nil)
    }
    .keyboardShortcut("q")
  }
}

/// Apple's languages are in a menu of their own: some fifty lines would push Mistral out of sight.
struct HearingChoices: View {
  let controls: Controls

  var body: some View {
    HearingPicker(title: "Any language", hearings: controls.multilingual, controls: controls)
    Menu("One language, with Apple") {
      HearingPicker(title: "Apple, on this Mac", hearings: controls.languages.map(Hearing.apple), controls: controls)
    }
  }
}

private struct HearingPicker: View {
  let title: String
  let hearings: [Hearing]
  @Bindable var controls: Controls

  var body: some View {
    Picker(title, selection: $controls.hearing) {
      ForEach(hearings) { hearing in
        Text(hearing.name).tag(Optional(hearing))
      }
    }
    .pickerStyle(.inline)
  }
}

extension Hearing {
  /// Outside its menu, where nothing else says who hears.
  var fullName: String {
    if case .apple(let language) = self { "Apple, \(language.shortName)" } else { name }
  }

  var name: String {
    switch self {
    case .apple(let language): language.name
    case .mistral: "Mistral, online"
    case .mistralOnThisMac: "Mistral, on this Mac"
    }
  }
}
