import QuickLook
import RetoucheKit
import SwiftUI

/// The elements pointed at, stacked like attachments, the last one flat on top. It fans out under the pointer.
struct ElementStack: View {
  let moments: [SeenMoment]
  let picture: (String) -> URL
  /// The one under the pointer, or reached with the keyboard.
  @Binding var lit: SeenMoment.ID?

  @State private var isFanned = false
  @FocusState private var focused: SeenMoment.ID?

  var body: some View {
    VStack(alignment: .trailing, spacing: -2) {
      ForEach(Array(moments.enumerated()), id: \.element.id) { index, moment in
        let above = moments.count - 1 - index
        let isFlat = isFanned || focused != nil || above == 0
        ElementChip(moment: moment, pictures: moment.pictures.map(picture))
          .focused($focused, equals: moment.id)
          .rotationEffect(.degrees(isFlat ? 0 : index.isMultiple(of: 2) ? 1 : -1))
          .offset(y: isFlat ? -4 * CGFloat(min(above, 3)) : 0)
          .onHover { lit = $0 ? moment.id : nil }
      }
    }
    .onHover { isFanned = $0 }
    .onChange(of: focused) { lit = focused }
    .animation(.smooth(duration: 0.2), value: isFanned)
    .animation(.smooth(duration: 0.2), value: focused)
  }
}

private struct ElementChip: View {
  let moment: SeenMoment
  /// The window first.
  let pictures: [URL]

  @State private var opened: URL?

  var body: some View {
    if let window = pictures.first {
      Button {
        opened = window
      } label: {
        ChipFace(moment: moment, picture: window)
      }
      .buttonStyle(ChipStyle())
      .quickLookPreview($opened, in: pictures)
    } else {
      ChipFace(moment: moment, picture: nil)
        .modifier(ChipSurface(tint: 0.025))
    }
  }
}

private struct ChipFace: View {
  let moment: SeenMoment
  let picture: URL?

  var body: some View {
    let element = moment.pointed.element
    let names = selector(id: element.id, classes: element.classes)
    HStack(spacing: 10) {
      ElementThumbnail(picture: picture, crop: moment.crop)
      VStack(alignment: .leading, spacing: 1) {
        Text(element.label.isEmpty ? element.role : element.label)
          .fontWeight(.medium)
        HStack(spacing: 5) {
          if moment.kind == .click {
            Image(systemName: "cursorarrow.click")
              .accessibilityLabel("Clicked")
              .help("Clicked")
          }
          Text(element.label.isEmpty ? names : "\(element.role) \(names)")
        }
        .font(.callout)
        .foregroundStyle(.secondary)
      }
      .lineLimit(1)
    }
    .help(moment.pointed.inside.map { "In \(name(of: $0))" }.joined(separator: "\n"))
  }
}

private func selector(id: String?, classes: [String]) -> String {
  let names = (id.map { ["#\($0)"] } ?? []) + classes.map { ".\($0)" }
  return names.joined(separator: " ")
}

private func name(of outer: SurroundingElement) -> String {
  let label = outer.label.map { "“\($0)”" } ?? ""
  return [outer.role, label, selector(id: outer.id, classes: outer.classes)]
    .filter { !$0.isEmpty }
    .joined(separator: " ")
}

private struct ChipStyle: ButtonStyle {
  @State private var isUnderPointer = false

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed ? 0.96 : 1)
      .modifier(ChipSurface(tint: isUnderPointer ? 0.06 : 0.025))
      .onHover { isUnderPointer = $0 }
      .animation(.smooth(duration: 0.12), value: configuration.isPressed)
      .animation(.smooth(duration: 0.12), value: isUnderPointer)
  }
}

/// Opaque: a chip hides the one it lies on.
private struct ChipSurface: ViewModifier {
  private static let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)

  let tint: Double

  func body(content: Content) -> some View {
    content
      .padding(.init(top: 6, leading: 6, bottom: 6, trailing: 16))
      .frame(minWidth: 180, alignment: .leading)
      .background {
        Self.shape.fill(.background)
        Self.shape.fill(.primary.opacity(tint))
      }
      .overlay { Self.shape.strokeBorder(.primary.opacity(0.07)) }
      .contentShape([.interaction, .focusEffect], Self.shape)
  }
}
