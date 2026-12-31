import AppKit
import RetoucheKit
import SwiftUI

/// What Retouche draws on top of every app. The outline and the captions let each click through, the bar takes its own.
final class Overlay {
  /// The time the outline and the captions take to blur out.
  private static let leaving: Duration = .milliseconds(500)

  private let recorder: Recorder
  private let display = PointedDisplay()
  private let outline: NSPanel
  private let captions: NSPanel
  private let bar: BarPanel
  private var following: [Task<Void, Never>] = []

  init(controls: Controls) {
    recorder = controls.recorder
    outline = clearPanel(showing: OutlineView(recorder: recorder, display: display))
    // Above menus, which can be pointed at too.
    outline.level = .screenSaver
    outline.title = outlineWindowTitle
    captions = clearPanel(showing: CaptionsView(recorder: recorder, display: display, pane: controls.pane))
    captions.title = "Retouche captions"
    bar = barPanel(controls: controls)
    bar.orderFrontRegardless()
    following = [
      Task { [bar] in
        for await needsKeyboard in Observations({ controls.needsKeyboard }) where !needsKeyboard && bar.isKeyWindow {
          // Hands the keyboard back to the app below.
          NSApp.deactivate()
        }
      },
      Task { [bar] in
        let moves = NotificationCenter.default.notifications(named: NSWindow.didMoveNotification, object: bar)
        for await _ in moves.map({ _ in () }) {
          controls.pane.barMoved()
        }
      },
      Task { [bar] in
        let changes = NotificationCenter.default.notifications(named: NSApplication.didChangeScreenParametersNotification)
        for await _ in changes.map({ _ in () }) {
          bringBackInView(bar)
          controls.pane.fitOnScreen()
        }
      },
      Task { [weak self, recorder] in
        for await isRecording in Observations({ recorder.recording != nil }) {
          await self?.show(isRecording)
        }
      },
      Task { [display, recorder] in
        for await _ in Observations({ recorder.recording?.pointed }) {
          display.followPointer()
        }
      },
      Task { [weak self, display] in
        for await frame in Observations({ display.frame }) {
          self?.cover(frame)
        }
      },
    ]
  }

  /// Off the screen the rest of the time: a clear window as big as a display costs battery.
  private func show(_ isRecording: Bool) async {
    if isRecording {
      display.followPointer()
      outline.orderFrontRegardless()
      captions.orderFrontRegardless()
    } else {
      try? await Task.sleep(for: Self.leaving)
      guard recorder.recording == nil else { return }
      outline.orderOut(nil)
      captions.orderOut(nil)
    }
  }

  private func cover(_ frame: CGRect) {
    outline.setFrame(frame, display: true)
    captions.setFrame(frame, display: true)
  }
}

/// The display the pointer is on, where the outline and the captions go.
@Observable
final class PointedDisplay {
  /// Counted up from the bottom of the main display, as windows are.
  private(set) var frame = CGRect.zero
  /// What the Dock takes at the bottom.
  private(set) var dockHeight: CGFloat = 0

  func followPointer() {
    guard let screen = NSScreen.screens.first(where: { $0.frame.contains(NSEvent.mouseLocation) }) else { return }
    if frame != screen.frame {
      frame = screen.frame
    }
    let dock = screen.visibleFrame.minY - screen.frame.minY
    if dockHeight != dock {
      dockHeight = dock
    }
  }

  /// What windows count from the bottom of the main display, a view from the bottom of its own.
  func aboveBottom(_ window: CGRect) -> CGRect {
    window.offsetBy(dx: -frame.minX, dy: -frame.minY)
  }

  /// Elements count down from the top of the main display, a view from the top of its own.
  func inView(_ element: CGRect) -> CGRect {
    let mainHeight = NSScreen.screens.first?.frame.height ?? 0
    return element.offsetBy(dx: -frame.minX, dy: frame.maxY - mainHeight)
  }
}
