import CoreGraphics

/// The square of a window's picture that shows an element with room around it, in points of that window.
/// Cut as `thumbCrop` in `packages/retouche/src/client/voice/feedback/figure/figure-geometry.ts` does.
public struct ElementCrop: Equatable, Sendable {
  private static let room = 1.3
  /// A twelfth of the window is as close as a picture stays sharp.
  private static let leastShare = 1.0 / 12

  public let square: CGRect
  public let element: CGRect
  public let window: CGSize

  /// Nil when the window doesn't show the element.
  init?(around element: CGRect, in window: CGRect) {
    let shown = element.intersection(window)
    guard !shown.isEmpty else { return nil }
    self.element = shown.offsetBy(dx: -window.minX, dy: -window.minY)
    self.window = window.size
    let side = max(shown.width, shown.height, window.width * Self.leastShare) * Self.room
    square = CGRect(x: self.element.midX - side / 2, y: self.element.midY - side / 2, width: side, height: side)
  }
}
