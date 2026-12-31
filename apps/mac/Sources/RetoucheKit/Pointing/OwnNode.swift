import AppKit

/// An element of Retouche. macOS lets no app read itself as it reads the others, so this one asks its views.
@MainActor
struct OwnNode {
  let element: AnyObject

  /// The deepest element at a point counted down from the top of the main display.
  init?(at point: CGPoint, in window: NSWindow) {
    guard let hit = window.accessibilityHitTest(flipped(CGRect(origin: point, size: .zero)).origin) else { return nil }
    element = hit as AnyObject
  }

  private init(_ element: Any) {
    self.element = element as AnyObject
  }

  /// SwiftUI describes its views only once a screen reader asks, and this is how one asks.
  static func askForViews() {
    // Called by name: AppKit deprecates it, and has nothing else for this.
    NSApplication.shared.perform(
      NSSelectorFromString("accessibilitySetValue:forAttribute:"), with: true, with: "AXEnhancedUserInterface")
  }
}

extension OwnNode: ScreenNode {
  var role: String { (element.accessibilityRole?() ?? nil)?.rawValue ?? "" }
  var name: String? {
    [
      element.accessibilityTitle?() ?? nil, element.accessibilityLabel?() ?? nil,
      element.accessibilityPlaceholderValue?() ?? nil,
    ]
    .compactMap(\.self).first { !$0.isEmpty }
  }
  var value: String? {
    // Called by name: AppKit declares it with three types.
    let value = #selector(NSAccessibilityProtocol.accessibilityValue)
    guard let element = element as? NSObject, element.responds(to: value) else { return nil }
    return element.perform(value)?.takeUnretainedValue() as? String
  }
  /// SwiftUI gives a symbol its name here, which finds the view in the code.
  var domID: String? {
    let id = element.accessibilityIdentifier?() ?? nil
    return id?.isEmpty == false ? id : nil
  }
  var classes: [String] { [] }
  var frame: CGRect { flipped(element.accessibilityFrame?() ?? .zero) }
  var url: URL? { nil }
  var parent: OwnNode? { (element.accessibilityParent?() ?? nil).map(OwnNode.init) }
  var children: [OwnNode] { (element.accessibilityChildren?() ?? nil)?.map { OwnNode($0) } ?? [] }
}

extension OwnNode: Equatable {
  static func == (first: Self, second: Self) -> Bool {
    first.element === second.element
  }
}

/// Between AppKit, which counts up from the bottom of the main display, and the rest of the screen, counted from its top.
@MainActor
private func flipped(_ rect: CGRect) -> CGRect {
  let height = NSScreen.screens.first?.frame.height ?? 0
  return CGRect(x: rect.minX, y: height - rect.maxY, width: rect.width, height: rect.height)
}

/// What the pointer is on in Retouche itself.
@MainActor
final class OwnReader {
  private var lastTarget: OwnNode?
  private var visit = 0

  func sighting(at point: CGPoint, in window: WindowUnderPointer) -> Sighting? {
    OwnNode.askForViews()
    guard let shown = NSApplication.shared.window(withWindowNumber: window.number),
      let hit = OwnNode(at: point, in: shown)
    else { return nil }
    let target = pointedTarget(from: hit)
    if target != lastTarget {
      lastTarget = target
      // Below zero: never the visit of an element of another app.
      visit -= 1
    }
    return Sighting(of: ElementDescription(of: target), visit: visit, at: point, in: window)
  }
}
