import ApplicationServices

/// What is under the pointer at one instant.
public struct Sighting: Equatable, Sendable {
  /// The same for as long as the pointer stays on one element, even when that one moves.
  let visit: Int
  let pointer: Point
  public let place: Place
  let windowFrame: CGRect
  public let element: PointedElement
  let inside: [SurroundingElement]
  /// Pictures show Retouche only when it is what is pointed at.
  var isOfRetouche = false

  /// Nil on no element in particular: a whole page outlined points at nothing.
  public var outline: Outline? {
    ["web area", "window"].contains(element.role) ? nil : Outline(visit: visit, frame: element.frame.rect)
  }
}

extension Sighting {
  init(of description: ElementDescription, visit: Int, at point: CGPoint, in window: WindowUnderPointer) {
    self.visit = visit
    pointer = Point(point)
    place = Place(app: window.place.app, window: window.place.window, page: description.page)
    windowFrame = window.frame
    element = description.element
    inside = description.inside
    isOfRetouche = window.isOfRetouche
  }
}

/// The app that has the keyboard.
struct InFront: Sendable {
  let place: Place
  let selected: SelectedText
}

/// Where to draw the outline.
public struct Outline: Equatable, Sendable {
  /// Changes with the element, never when that one moves.
  public let visit: Int
  /// Counted down from the top of the main display.
  public let frame: CGRect
}

/// Asks the apps on screen what they show, away from the main thread: an answer can take a while.
actor ElementReader {
  private var asked: Set<pid_t> = []
  private var lastTarget: AccessibilityNode?
  private var visit = 0

  func sighting(at point: CGPoint, in window: WindowUnderPointer) -> Sighting? {
    guard let hit = node(of: window.pid).deepest(at: point) else {
      return nil
    }
    let target = pointedTarget(from: hit)
    if target != lastTarget {
      lastTarget = target
      visit += 1
    }
    return Sighting(of: ElementDescription(of: target), visit: visit, at: point, in: window)
  }

  /// The window that has the keyboard in the app in front, the tab or document it shows, and what is selected there.
  func inFront(_ app: PointedApp, pid: pid_t) -> InFront {
    let front = node(of: pid)
    let window = front.focusedWindow
    let address = window?.document.flatMap(PageAddress.init)?.kept
    return InFront(
      place: Place(
        app: app, window: window?.name, page: address.map { PointedPage(url: $0, title: nil, folder: nil) }),
      selected: front.focusedElement.map { selectedText(around: $0) } ?? .hidden)
  }

  private func node(of pid: pid_t) -> AccessibilityNode {
    let app = AccessibilityNode.app(pid)
    if asked.insert(pid).inserted {
      app.askForPages()
    }
    return app
  }
}
