import SwiftUI

extension View {
  /// Blurs what scrolls under the header and the footer, more and more on its way out, so that they float.
  /// The system's own soft edge comes out here as a bar with a line under it.
  func hazyEdges() -> some View {
    overlay { HazyEdges() }
  }
}

private struct HazyEdges: View {
  var body: some View {
    GeometryReader { place in
      VStack(spacing: 0) {
        Haze(from: .top, covered: place.safeAreaInsets.top)
        Spacer(minLength: 0)
        Haze(from: .bottom, covered: place.safeAreaInsets.bottom)
      }
      .ignoresSafeArea()
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private struct Haze: View {
  /// How far it reaches past what it covers.
  private static let ramp: CGFloat = 28

  let from: UnitPoint
  let covered: CGFloat

  var body: some View {
    ZStack {
      Rectangle()
        .fill(.ultraThinMaterial)
        .mask { fade(from: 1, by: 1) }
      // The material alone greys an empty page.
      Rectangle()
        .fill(.background)
        .mask { fade(from: 0.95, by: 0.8) }
    }
    .frame(height: covered + Self.ramp)
  }

  private func fade(from start: Double, by halfway: Double) -> LinearGradient {
    LinearGradient(
      stops: [
        .init(color: .black.opacity(start), location: 0),
        .init(color: .black.opacity(halfway), location: covered * 0.7 / (covered + Self.ramp)),
        .init(color: .clear, location: 1),
      ],
      startPoint: from, endPoint: from == .top ? .bottom : .top)
  }
}
