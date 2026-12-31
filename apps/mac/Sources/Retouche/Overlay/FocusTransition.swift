import SwiftUI

/// Comes into focus and goes out of it, as through a lens.
struct FocusTransition: Transition {
  func body(content: Content, phase: TransitionPhase) -> some View {
    content
      .blur(radius: phase.isIdentity ? 0 : 10)
      .opacity(phase.isIdentity ? 1 : 0)
  }
}

extension Transition where Self == FocusTransition {
  static var focus: FocusTransition { FocusTransition() }
}
