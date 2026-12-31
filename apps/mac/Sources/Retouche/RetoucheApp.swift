import SwiftUI

@main
struct RetoucheApp: App {
  @NSApplicationDelegateAdaptor private var delegate: AppDelegate

  var body: some Scene {
    MenuBarExtra {
      MenuContent(controls: delegate.controls)
    } label: {
      MenuBarLabel(isRecording: delegate.recorder.recording != nil)
    }
  }
}

private struct MenuBarLabel: View {
  let isRecording: Bool

  var body: some View {
    if isRecording {
      Image(systemName: "record.circle.fill")
        .accessibilityLabel("Retouche is recording")
    } else {
      Image(nsImage: menuIcon)
        .accessibilityLabel("Retouche")
    }
  }
}

private let menuIcon: NSImage = {
  guard let icon = NSImage(named: "MenuIcon") else {
    fatalError("Not a bundle made by scripts/build-app.ts")
  }
  // Drawn in the color of the menu bar.
  icon.isTemplate = true
  return icon
}()
