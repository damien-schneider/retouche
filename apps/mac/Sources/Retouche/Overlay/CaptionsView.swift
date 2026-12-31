import RetoucheKit
import SwiftUI

/// The words as they are heard, over whatever is on screen: the sentence under way in full, the one before it dimmed.
struct CaptionsView: View {
  /// Two lines.
  private static let size = CGSize(width: 760, height: 90)
  /// Clear of the bar, where it rests.
  private static let bottomMargin: CGFloat = 84

  let recorder: Recorder
  let display: PointedDisplay
  let pane: TranscriptPane

  @Environment(\.accessibilityReduceMotion) private var reducesMotion

  var body: some View {
    let place = place
    let lines = place == nil ? [] : recorder.recording?.captions.lines ?? []
    VStack(alignment: .leading, spacing: 4) {
      ForEach(lines) { line in
        CaptionLine(line: line, isLast: line.id == lines.last?.id)
          // Its words come in one by one, on their own.
          .transition(AsymmetricTransition(insertion: .identity, removal: .focus))
      }
    }
    .animation(reducesMotion ? nil : .smooth(duration: 0.45), value: lines)
    // From the left, so that a word stays where it was first read when others follow.
    .frame(maxWidth: Self.size.width, alignment: .leading)
    .padding(.bottom, place?.minY ?? 0)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
    .ignoresSafeArea()
  }

  /// Above the transcript when it is in the way. Nil when it leaves no room.
  private var place: CGRect? {
    let resting = CGRect(
      origin: CGPoint(x: (display.frame.width - Self.size.width) / 2, y: display.dockHeight + Self.bottomMargin),
      size: Self.size)
    guard let open = pane.frame.map(display.aboveBottom) else { return resting }
    return resting.raised(clearOf: open.insetBy(dx: 0, dy: -barMargin), under: display.frame.height)
  }
}

private struct CaptionLine: View {
  let line: Captions.Line
  let isLast: Bool

  var body: some View {
    HStack(spacing: 8) {
      ForEach(line.words) { word in
        CaptionWord(word: word)
          .foregroundStyle(Color(white: isLast ? 1 : 0.88))
      }
    }
    .scaleEffect(isLast ? 1 : 0.8, anchor: .bottomLeading)
  }
}

private struct CaptionWord: View {
  private static let betweenWords = 0.06

  let word: Captions.Word

  @Environment(\.accessibilityReduceMotion) private var reducesMotion
  @State private var isIn = false

  var body: some View {
    Text(word.text)
      .font(.system(size: 32, weight: .bold))
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      // On a white page, a tight shadow draws the letters and a wide one darkens what is behind them.
      .shadow(color: .black.opacity(0.8), radius: 1.5)
      .shadow(color: .black.opacity(0.6), radius: 5)
      .shadow(color: .black.opacity(0.5), radius: 16)
      .contentTransition(.opacity)
      .blur(radius: isIn ? 0 : 10)
      .opacity(isIn ? 1 : 0)
      .offset(y: isIn || reducesMotion ? 0 : 8)
      .onAppear {
        withAnimation(.smooth(duration: 0.45).delay(Double(word.arrival) * Self.betweenWords)) {
          isIn = true
        }
      }
  }
}
