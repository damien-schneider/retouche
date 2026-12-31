import AppKit
import SwiftUI
import Testing

@testable import RetoucheKit

/// Its label changes as the time of a recording does.
@Observable
@MainActor
private final class Clock {
  var seconds = 0
}

private struct Bar: View {
  let clock: Clock

  var body: some View {
    HStack(spacing: 0) {
      Button {} label: { Image(systemName: "xmark").frame(width: 100, height: 60) }
        .accessibilityLabel("Close")
        .buttonStyle(.plain)
      Text("\(clock.seconds)").frame(width: 100, height: 60)
    }
  }
}

@MainActor
@Suite struct PointingAtRetoucheItself {
  @Test func `names its buttons and where they are, and stays on one while the bar redraws`() async throws {
    let clock = Clock()
    let panel = NSPanel(
      contentRect: CGRect(x: 40, y: 40, width: 200, height: 60), styleMask: [.borderless, .nonactivatingPanel],
      backing: .buffered, defer: false)
    panel.contentView = NSHostingView(rootView: Bar(clock: clock))
    panel.title = "Retouche"
    panel.alphaValue = 0.01
    panel.orderFrontRegardless()
    defer { panel.close() }
    try await Task.sleep(for: .milliseconds(100))

    let window = try #require(WindowUnderPointer(number: panel.windowNumber))
    let reader = OwnReader()
    let button = CGPoint(x: window.frame.minX + 50, y: window.frame.midY)
    let first = try #require(reader.sighting(at: button, in: window))
    clock.seconds = 1
    try await Task.sleep(for: .milliseconds(100))
    let second = try #require(reader.sighting(at: button, in: window))

    #expect(window.isOfRetouche)
    #expect(first.element.role == "button")
    #expect(first.element.label == "Close")
    #expect(first.element.frame.rect.contains(button))
    #expect(first.isOfRetouche)
    #expect(second.visit == first.visit)
  }
}
