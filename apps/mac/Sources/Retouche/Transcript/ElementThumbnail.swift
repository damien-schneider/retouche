import ImageIO
import RetoucheKit
import SwiftUI

/// An element cut out of the picture of its window, with its outline.
struct ElementThumbnail: View {
  private static let side: CGFloat = 48
  private static let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)

  /// Nil when none was taken.
  let picture: URL?
  /// Nil shows the whole picture.
  let crop: ElementCrop?

  @State private var image: CGImage?
  @State private var isMissing = false
  @Environment(\.displayScale) private var scale

  var body: some View {
    ZStack {
      Self.shape.fill(.quinary)
      if let image {
        Group {
          if let crop {
            CroppedPicture(image: image, crop: crop, zoom: Self.side / crop.square.width)
          } else {
            Image(decorative: image, scale: scale)
              .resizable()
              .scaledToFill()
          }
        }
        .transition(.focus)
      } else if picture == nil {
        Image(systemName: "rectangle.dashed")
          .foregroundStyle(.secondary)
          .help("Your agent has no picture of it")
          .accessibilityLabel("No picture")
      } else if isMissing {
        Image(systemName: "photo.badge.exclamationmark")
          .foregroundStyle(.secondary)
          .help("The picture is missing")
          .accessibilityLabel("The picture is missing")
      }
    }
    .frame(width: Self.side, height: Self.side)
    .clipShape(Self.shape)
    .overlay { Self.shape.strokeBorder(.primary.opacity(0.07)) }
    .animation(.smooth(duration: 0.3), value: image)
    .task(id: picture) {
      guard let picture else { return }
      image = await scaledDown(picture, toPixels: pixelsNeeded)
      isMissing = image == nil
    }
  }

  private var pixelsNeeded: CGFloat {
    let shown = crop.map { max($0.window.width, $0.window.height) / $0.square.width } ?? 2
    return Self.side * scale * shown
  }
}

private struct CroppedPicture: View {
  let image: CGImage
  let crop: ElementCrop
  let zoom: CGFloat

  var body: some View {
    let outline = crop.element.insetBy(dx: -3, dy: -3)
    ZStack(alignment: .topLeading) {
      Image(decorative: image, scale: 1)
        .resizable()
        .frame(width: crop.window.width * zoom, height: crop.window.height * zoom)
      RoundedRectangle(cornerRadius: 2.5, style: .continuous)
        .strokeBorder(Color.outline, lineWidth: 1.5)
        .frame(width: outline.width * zoom, height: outline.height * zoom)
        .offset(x: outline.minX * zoom, y: outline.minY * zoom)
    }
    .offset(x: -crop.square.minX * zoom, y: -crop.square.minY * zoom)
    .frame(width: crop.square.width * zoom, height: crop.square.height * zoom, alignment: .topLeading)
  }
}

/// Scaled down as it is read: whole, a long recording's pictures would take gigabytes.
@concurrent
private func scaledDown(_ picture: URL, toPixels pixels: CGFloat) async -> CGImage? {
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: pixels,
  ]
  return CGImageSourceCreateWithURL(picture as CFURL, nil)
    .flatMap { CGImageSourceCreateThumbnailAtIndex($0, 0, options as CFDictionary) }
}
