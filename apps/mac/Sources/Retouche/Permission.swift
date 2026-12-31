import AVFoundation
import AppKit
import ApplicationServices

/// What macOS asks the person about before an app can hear and see.
enum Permission: CaseIterable, Identifiable {
  case accessibility
  case screen
  case microphone

  var id: Self { self }

  static var missing: [Permission] { allCases.filter { !$0.isGranted } }

  /// As System Settings names it.
  var name: String {
    switch self {
    case .accessibility: "Accessibility"
    case .screen: "Screen Recording"
    case .microphone: "Microphone"
    }
  }

  var use: String {
    switch self {
    case .accessibility: "Names the element under the pointer"
    case .screen: "Takes a picture of what you talk about"
    case .microphone: "Times your words. The audio is never saved"
    }
  }

  var isGranted: Bool {
    switch self {
    case .accessibility: AXIsProcessTrusted()
    case .screen: CGPreflightScreenCaptureAccess()
    case .microphone: AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
    }
  }

  /// macOS asks once. After that, only System Settings can change the answer.
  func ask() async {
    switch self {
    case .accessibility:
      // Puts Retouche in the list of System Settings.
      AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
      openSettings("Privacy_Accessibility")
    case .screen:
      if !CGRequestScreenCaptureAccess() {
        openSettings("Privacy_ScreenCapture")
      }
    case .microphone:
      if await !AVCaptureDevice.requestAccess(for: .audio) {
        openSettings("Privacy_Microphone")
      }
    }
  }

  private func openSettings(_ list: String) {
    if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?\(list)") {
      NSWorkspace.shared.open(url)
    }
  }
}
