import SwiftUI

/// Rises into its place while it comes into focus. With Reduce Motion, macOS fades it instead.
struct ArrivalTransition: Transition {
  func body(content: Content, phase: TransitionPhase) -> some View {
    content
      .blur(radius: phase.isIdentity ? 0 : 6)
      .opacity(phase.isIdentity ? 1 : 0)
      .offset(y: phase == .willAppear ? 10 : 0)
  }
}

extension Transition where Self == ArrivalTransition {
  static var arrival: ArrivalTransition { ArrivalTransition() }
}

extension Animation {
  static let arrival = Animation.smooth(duration: 0.4)
}
