import AppKit
import Observation
import QuickLookUI
import RetoucheKit

/// What an agent sees, which the bar opens into. The bar stays where it is, at its bottom left.
@Observable
final class TranscriptPane {
  /// The time the bar takes to open into it and to close.
  static let duration = 0.35
  private static let smallest = CGSize(width: 720, height: 400)
  private static let usual = CGSize(width: 880, height: 600)
  private static let sizeKey = "transcriptSize"
  private static let screenMargin: CGFloat = 8

  /// Nil while it is closed: nothing is read then.
  private(set) var transcripts: Transcripts?
  private(set) var size = usual
  /// Its bottom left on the screens, counted up from the bottom of the main one.
  private var corner = CGPoint.zero

  @ObservationIgnored weak var bar: BarPanel?
  /// Where closing takes the bar back to. Nil once the person drags it.
  @ObservationIgnored private var cornerBeforeOpening: CGPoint?
  @ObservationIgnored private var shrinking: Task<Void, Never>?
  @ObservationIgnored private let reader: AgentReader

  init() {
    guard let code = Bundle.main.url(forResource: "look", withExtension: "js") else {
      fatalError("Not a bundle made by scripts/build-app.ts")
    }
    reader = AgentReader(code: code, agentScript: agentScript)
  }

  var isOpen: Bool { transcripts != nil }

  /// Nil while it is closed.
  var frame: CGRect? { isOpen ? CGRect(origin: corner, size: size) : nil }

  func toggle() {
    if isOpen {
      close()
    } else {
      open()
    }
  }

  func close() {
    guard let bar, isOpen else { return }
    transcripts = nil
    // The picture it opened would stay, and keep the keyboard.
    if QLPreviewPanel.sharedPreviewPanelExists() {
      QLPreviewPanel.shared().close()
    }
    bar.level = .statusBar
    if let cornerBeforeOpening {
      bar.slide(to: cornerBeforeOpening)
    }
    shrinking = Task {
      try? await Task.sleep(for: .seconds(Self.duration))
      guard !Task.isCancelled else { return }
      cornerBeforeOpening = nil
      bar.makeRoom(for: .zero)
    }
  }

  /// Keeps it whole on its screen, wherever the bar is.
  func fitOnScreen() {
    guard let bar, isOpen else { return }
    place(from: bar.corner, of: bar)
  }

  func barMoved() {
    guard let bar else { return }
    corner = bar.corner
    if isDragged(bar) {
      cornerBeforeOpening = nil
    }
  }

  /// It also moves on its own, when it slides.
  private func isDragged(_ bar: BarPanel) -> Bool {
    NSEvent.pressedMouseButtons != 0 && bar.frame.contains(NSEvent.mouseLocation)
  }

  func resize(toTopRight topRight: CGPoint) {
    guard let bar else { return }
    size = CGSize(
      width: max(Self.smallest.width, topRight.x - corner.x),
      height: max(Self.smallest.height, topRight.y - corner.y))
    bar.makeRoom(for: size)
    UserDefaults.standard.set(NSStringFromSize(size), forKey: Self.sizeKey)
  }

  private func open() {
    guard let bar else { return }
    shrinking?.cancel()
    let start = cornerBeforeOpening ?? bar.corner
    cornerBeforeOpening = start
    place(from: start, of: bar)
    transcripts = Transcripts(reader: reader)
    // Under the picture an element opens, which a bar above everything would hide.
    bar.level = .floating
    bar.makeKeyAndOrderFront(nil)
  }

  private func place(from start: CGPoint, of bar: BarPanel) {
    let screen = NSScreen.screens.first { $0.frame.contains(start) } ?? bar.screen
    let room = screen?.visibleFrame.insetBy(dx: Self.screenMargin, dy: Self.screenMargin)
    let wanted = CGRect(origin: start, size: savedSize)
    let place = room.map(wanted.broughtInside) ?? wanted
    size = place.size
    corner = bar.corner
    bar.makeRoom(for: size)
    bar.slide(to: place.origin)
  }

  private var savedSize: CGSize {
    UserDefaults.standard.string(forKey: Self.sizeKey).map(NSSizeFromString) ?? Self.usual
  }
}
