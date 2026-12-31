import RetoucheKit
import SwiftUI

/// Text that was selected, quoted where it came in the conversation.
struct SelectionView: View {
  private static let maxLines = 6

  let selection: Selection

  var body: some View {
    VStack(alignment: .trailing, spacing: 6) {
      HStack(spacing: 10) {
        Capsule()
          .fill(Color.outline)
          .frame(width: 3)
        VStack(alignment: .leading, spacing: 4) {
          Text(title)
            .font(.callout)
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .truncationMode(.head)
          Text(selection.text)
            .font(.system(size: 13, design: .monospaced))
            .lineLimit(Self.maxLines)
            .textSelection(.enabled)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(.leading, 68)
      Text(Duration.milliseconds(selection.atMs).formatted(.time(pattern: .minuteSecond)))
        .font(.callout)
        .monospacedDigit()
        .foregroundStyle(.secondary)
        .padding(.trailing, 8)
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
  }

  private var title: String {
    guard let code = selection.code else { return "Selected" }
    let lines = code.firstLine == code.lastLine ? "line \(code.firstLine)" : "lines \(code.firstLine) to \(code.lastLine)"
    return "Selected in \((code.file as NSString).lastPathComponent), \(lines)"
  }
}
