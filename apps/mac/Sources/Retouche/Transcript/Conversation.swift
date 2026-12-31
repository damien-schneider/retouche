import AppKit
import RetoucheKit
import SwiftUI

/// What was said and pointed at, in the order it happened. Drawn as the voice session of the web version.
struct Conversation: View {
  static let width: CGFloat = 560
  /// More rows than a tall window shows at once.
  private static let cascaded = 12

  let view: AgentView
  let picture: (String) -> URL

  /// The rows that come in one after the other as it opens. Empty until it has.
  @State private var opening: [TimelineRow.ID] = []

  var body: some View {
    let rows = view.timeline
    ScrollView {
      LazyVStack(spacing: 14) {
        ForEach(opening.isEmpty ? [] : rows) { row in
          Group {
            switch row.content {
            case .place(let place):
              PlaceLine(place: place)
                .padding(.top, row == rows.first ? 0 : 14)
            case .passage(let passage):
              PassageView(passage: passage, picture: picture)
            case .selection(let selection):
              SelectionView(selection: selection)
            }
          }
          .transition(.arrival.animation(.arrival.delay(delay(of: row))))
        }
      }
      .frame(maxWidth: Self.width)
      .frame(maxWidth: .infinity)
      .padding(.horizontal, 20)
      .padding(.vertical, 28)
    }
    .hazyEdges()
    .defaultScrollAnchor(view.isLive ? .bottom : .top)
    .defaultScrollAnchor(.top, for: .alignment)
    .onChange(of: rows.isEmpty, initial: true) {
      if opening.isEmpty {
        opening = Array((view.isLive ? rows.reversed() : rows).prefix(Self.cascaded).map(\.id))
      }
    }
    .overlay {
      if rows.isEmpty {
        ContentUnavailableView(
          view.isLive ? "Nothing yet" : "Nothing said or pointed at", systemImage: "waveform",
          description: view.isLive ? Text("Point at something and talk.") : nil)
      }
    }
    .safeAreaInset(edge: .bottom) {
      if let now = view.answers.last?.now {
        NowPill(now: now)
          .padding(.bottom, 16)
          .transition(.focus)
      }
    }
    .animation(.arrival, value: rows)
    .animation(.arrival, value: view.isLive)
  }

  /// A row that comes later does not wait.
  private func delay(of row: TimelineRow) -> TimeInterval {
    0.05 * Double(opening.firstIndex(of: row.id) ?? 0)
  }
}

/// The app, and the page or the document it shows.
private struct PlaceLine: View {
  let place: Place

  var body: some View {
    HStack(spacing: 6) {
      if let path = place.app.path {
        Image(nsImage: NSWorkspace.shared.icon(forFile: path))
          .resizable()
          .frame(width: 16, height: 16)
          .accessibilityHidden(true)
      }
      Text(place.app.name)
        .fontWeight(.medium)
        .layoutPriority(1)
      Text(place.page?.url ?? place.window ?? "")
        .truncationMode(.middle)
      if let folder = place.page?.folder {
        Label((folder as NSString).abbreviatingWithTildeInPath, systemImage: "folder")
          .truncationMode(.head)
          .help("The project this page comes from")
      }
    }
    .font(.callout)
    .foregroundStyle(.secondary)
    .lineLimit(1)
  }
}

/// Where the pointer is while the recording goes on. Floats over the conversation.
private struct NowPill: View {
  let now: OnScreenNow

  var body: some View {
    HStack(spacing: 8) {
      Text("On screen now")
        .fontWeight(.medium)
      if let pointed = now.pointed?.pointed {
        Text("\(pointed.element.role) “\(pointed.element.label)”")
          .foregroundStyle(.secondary)
          .truncationMode(.tail)
      } else {
        PlaceLine(place: now.place)
      }
    }
    .font(.callout)
    .lineLimit(1)
    .padding(.horizontal, 16)
    .frame(height: 36)
    .glassEffect(.regular, in: .capsule)
    .frame(maxWidth: Conversation.width)
    .padding(.horizontal, 20)
  }
}
