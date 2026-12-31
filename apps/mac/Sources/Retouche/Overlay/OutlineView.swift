import RetoucheKit
import SwiftUI

/// The outline that glides from one pointed element to the next, blurred on its way and sharp once there.
/// The pictures the agent gets show it, so it settles before one is taken.
struct OutlineView: View {
  /// Some browsers answer with the whole page for an instant between two elements.
  private static let grace: Duration = .milliseconds(150)
  private static let margin: CGFloat = 3

  let recorder: Recorder
  let display: PointedDisplay

  @Environment(\.accessibilityReduceMotion) private var reducesMotion
  @State private var shown: Outline?

  var body: some View {
    let pointed = recorder.recording?.pointed?.outline
    ZStack(alignment: .topLeading) {
      Color.clear
      if let shown {
        let frame = display.inView(shown.frame).insetBy(dx: -Self.margin, dy: -Self.margin)
        ZStack {
          Border()
            .modifier(BlurOnTheWay(visit: shown.visit, isOn: !reducesMotion))
        }
        .frame(width: frame.width, height: frame.height)
        .offset(x: frame.minX, y: frame.minY)
        .transition(.focus)
        // Another display starts afresh: nothing glides across the gap.
        .id(display.frame)
      }
    }
    .animation(reducesMotion ? nil : .spring(duration: 0.25, bounce: 0), value: shown)
    .ignoresSafeArea()
    .task(id: pointed) {
      if pointed == nil {
        try? await Task.sleep(for: Self.grace)
      }
      if !Task.isCancelled {
        shown = pointed
      }
    }
  }
}

private struct Border: View {
  var body: some View {
    RoundedRectangle(cornerRadius: 6, style: .continuous)
      .strokeBorder(Color.outline, lineWidth: 2)
  }
}

extension Color {
  /// What marks a pointed element, on screen and in its pictures.
  static let outline = Color(.sRGB, red: 1, green: 105 / 255, blue: 0)
}

private struct BlurOnTheWay: ViewModifier {
  let visit: Int
  let isOn: Bool

  func body(content: Content) -> some View {
    content.keyframeAnimator(initialValue: 0.0, trigger: visit) { border, blur in
      border.blur(radius: isOn ? blur : 0)
    } keyframes: { _ in
      CubicKeyframe(5, duration: 0.08)
      CubicKeyframe(0, duration: 0.2)
    }
  }
}
