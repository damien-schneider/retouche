import AppKit

/// Clicks in every app but this one, and what the mouse did each time it let go.
@MainActor
final class Mouse {
  let clicks: AsyncStream<Void>
  let releases: AsyncStream<MouseRelease>
  private let click: AsyncStream<Void>.Continuation
  private let release: AsyncStream<MouseRelease>.Continuation
  private var monitor: Any?
  private var press: Press?

  private struct Press {
    let point: CGPoint
    let window: Int
    let windowFrame: CGRect?
  }

  init() {
    (clicks, click) = AsyncStream<Void>.makeStream()
    (releases, release) = AsyncStream<MouseRelease>.makeStream()
    monitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .leftMouseUp]) { [weak self] event in
      MainActor.assumeIsolated { self?.follow(event) }
    }
  }

  func close() {
    monitor.map(NSEvent.removeMonitor)
    // Removed twice, it crashes the app.
    monitor = nil
    click.finish()
    release.finish()
  }

  private func follow(_ event: NSEvent) {
    if event.type == .leftMouseDown {
      let window = event.windowNumber
      press = Press(point: NSEvent.mouseLocation, window: window, windowFrame: frame(ofWindow: window))
      click.yield()
    } else if let press {
      self.press = nil
      let point = NSEvent.mouseLocation
      release.yield(
        MouseRelease(
          travel: hypot(point.x - press.point.x, point.y - press.point.y), clickCount: event.clickCount,
          isExtending: event.modifierFlags.contains(.shift),
          hasMovedWindow: frame(ofWindow: press.window) != press.windowFrame))
    }
  }

  private func frame(ofWindow number: Int) -> CGRect? {
    number > 0 ? WindowUnderPointer(number: number)?.frame : nil
  }
}

struct MouseRelease: Equatable, Sendable {
  private static let dragsFrom: CGFloat = 4

  let travel: CGFloat
  let clickCount: Int
  /// With Shift held, a click selects up to where it is.
  let isExtending: Bool
  let hasMovedWindow: Bool

  var canHaveSelected: Bool {
    !hasMovedWindow && (travel >= Self.dragsFrom || clickCount >= 2 || isExtending)
  }
}
