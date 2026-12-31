import AppKit
import SwiftUI

/// A window without a frame, on top of every app and in every space, that every click goes through.
func clearPanel(showing content: some View) -> NSPanel {
  let panel = overlayPanel(showing: content)
  panel.ignoresMouseEvents = true
  panel.setAccessibilityElement(false)
  return panel
}

/// Clicks go through around the bar, where its window is clear.
func barPanel(controls: Controls) -> BarPanel {
  let panel = overlayPanel(BarPanel.self, showing: RecordBar(controls: controls))
  panel.title = "Retouche"
  panel.controls = controls
  controls.pane.bar = panel
  // White on dark, like the captions, whatever is behind.
  panel.appearance = NSAppearance(named: .darkAqua)
  panel.allowsToolTipsWhenApplicationIsInactive = true
  panel.setFrame(restingPlace(), display: false)
  // Where the person last dragged it, from then on.
  panel.setFrameAutosaveName("bar")
  // The place only: an older version may have saved a smaller window.
  panel.setFrame(CGRect(origin: panel.frame.origin, size: barWindowSize), display: false)
  bringBackInView(panel)
  return panel
}

/// Leaves the keyboard to the app the person works in, except while the bar has something to type in or to browse.
final class BarPanel: NSPanel {
  weak var controls: Controls?

  override var canBecomeKey: Bool { controls?.needsKeyboard ?? false }

  /// macOS would push the bar down when its clear margin goes past the top of the screen.
  override func constrainFrameRect(_ frame: NSRect, to screen: NSScreen?) -> NSRect { frame }

  /// The bottom left of what is drawn, inside the clear margin of the window.
  var corner: CGPoint {
    CGPoint(x: frame.minX + barMargin, y: frame.minY + barMargin)
  }

  /// Grows and shrinks from its bottom left, where the bar is.
  func makeRoom(for content: CGSize) {
    let size = CGSize(
      width: max(barWindowSize.width, content.width + 2 * barMargin),
      height: max(barWindowSize.height, content.height + 2 * barMargin))
    setFrame(CGRect(origin: frame.origin, size: size), display: true)
    // Before the bar opens: left for later, its new place in the window would be animated, and the bar would jump.
    contentView?.layoutSubtreeIfNeeded()
  }

  func slide(to corner: CGPoint) {
    let origin = CGPoint(x: corner.x - barMargin, y: corner.y - barMargin)
    guard origin != frame.origin else { return }
    NSAnimationContext.runAnimationGroup { animation in
      animation.duration = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 0 : TranscriptPane.duration
      animation.timingFunction = CAMediaTimingFunction(name: .easeOut)
      animator().setFrame(CGRect(origin: origin, size: frame.size), display: true)
    }
  }
}

/// A bar left on a screen that was unplugged can't be seen, nor dragged back.
func bringBackInView(_ bar: NSPanel) {
  let record = CGRect(x: bar.frame.minX + barMargin, y: bar.frame.minY + barMargin, width: 80, height: 40)
  let isInView = NSScreen.screens.contains { $0.visibleFrame.intersects(record) }
  if !isInView {
    bar.setFrame(restingPlace(), display: true)
  }
}

/// Clear, around what the bar draws.
let barMargin: CGFloat = 16
private let barWindowSize = CGSize(width: 600, height: 300)

/// The bottom of the display in use, above the Dock.
private func restingPlace() -> CGRect {
  let screen = NSScreen.main?.visibleFrame ?? .zero
  return CGRect(
    origin: CGPoint(x: screen.midX - barWindowSize.width / 2, y: screen.minY), size: barWindowSize)
}

private func overlayPanel<Panel: NSPanel>(_: Panel.Type = NSPanel.self, showing content: some View) -> Panel {
  // Never activating: the keyboard stays in the app the person works in.
  let panel = Panel(
    contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
  panel.backgroundColor = .clear
  panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle, .stationary]
  panel.hasShadow = false
  panel.hidesOnDeactivate = false
  panel.isOpaque = false
  panel.level = .statusBar
  let view = FirstClickView(rootView: content)
  // The window keeps the size it is given.
  view.sizingOptions = []
  panel.contentView = view
  return panel
}

/// A window that never gets the keyboard would spend the first click on nothing.
private final class FirstClickView<Content: View>: NSHostingView<Content> {
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}
