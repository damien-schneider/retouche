import RetoucheKit
import SwiftUI

/// What was said in a bubble, under the elements it points at.
struct PassageView: View {
  private static let corners = RectangleCornerRadii(
    topLeading: 18, bottomLeading: 18, bottomTrailing: 6, topTrailing: 18)

  let passage: Passage
  let picture: (String) -> URL

  @State private var lit: SeenMoment.ID?

  var body: some View {
    VStack(alignment: .trailing, spacing: 6) {
      if !passage.pointed.isEmpty {
        ElementStack(moments: passage.pointed, picture: picture, lit: $lit)
          .padding(.leading, 200)
      }
      if let said = passage.said {
        Text(words(of: said, lit: lit))
          .font(.system(size: 14))
          .lineSpacing(4)
          .textSelection(.enabled)
          .padding(.horizontal, 14)
          .padding(.vertical, 10)
          .background(.quinary, in: .rect(cornerRadii: Self.corners))
          .padding(.leading, 68)
      }
      Text(Duration.milliseconds(passage.atMs).formatted(.time(pattern: .minuteSecond)))
        .font(.callout)
        .monospacedDigit()
        .foregroundStyle(.secondary)
        .padding(.trailing, 8)
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
  }
}

/// Tints the words said while pointing at one element rather than another, more so while its element is lit.
private func words(of said: SeenSentence, lit: SeenMoment.ID?) -> AttributedString {
  let pointsAtOne = said.runs.count == 1
  var text = AttributedString()
  for run in said.runs {
    if !text.characters.isEmpty {
      text += AttributedString(" ")
    }
    var words = AttributedString(run.text)
    if let moment = run.momentId, !pointsAtOne {
      words.backgroundColor = .outline.opacity(moment == lit ? 0.4 : 0.14)
    }
    text += words
  }
  return text
}
