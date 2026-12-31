import CoreGraphics

/// Rectangles counted up from the bottom, as windows are.
extension CGRect {
  /// Moved no further than it takes to fit in `bounds`, and smaller only when `bounds` is.
  public func broughtInside(_ bounds: CGRect) -> CGRect {
    let width = min(width, bounds.width)
    let height = min(height, bounds.height)
    return CGRect(
      x: min(max(minX, bounds.minX), bounds.maxX - width),
      y: min(max(minY, bounds.minY), bounds.maxY - height),
      width: width, height: height)
  }

  /// Moved right above `obstacle` when it is in the way. Nil when that would go past `ceiling`.
  public func raised(clearOf obstacle: CGRect, under ceiling: CGFloat) -> CGRect? {
    guard intersects(obstacle) else { return self }
    let raised = offsetBy(dx: 0, dy: obstacle.maxY - minY)
    return raised.maxY <= ceiling ? raised : nil
  }
}
