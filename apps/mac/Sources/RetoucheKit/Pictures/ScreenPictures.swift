import CoreGraphics
import Foundation
import ImageIO
import ScreenCaptureKit
import UniformTypeIdentifiers
import os

private let log = Logger(subsystem: "dev.retouche.mac", category: "pictures")

/// What the screen showed at one moment, outline of the pointed element included.
struct ScreenPictures: Sendable {
  let window: Data
  /// What `window` shows of the screen, in points.
  let windowFrame: CGRect
  /// The whole display. Nil when the window fills it: it would be the same picture twice.
  let screen: Data?
}

/// The title of the one window of Retouche that pictures of another app show. The captions and the bar would hide it.
public let outlineWindowTitle = "Retouche outline"

/// Nil when macOS refuses, or when the window is off every display.
func screenPictures(ofWindow window: CGRect, showingRetouche: Bool) async -> ScreenPictures? {
  do {
    let shown = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
    guard let display = shown.display(showingMostOf: window) else { return nil }
    let image = try await picture(of: display, in: shown, showingRetouche: showingRetouche)
    return await pictures(in: image, of: display.frame, window: window.intersection(display.frame))
  } catch {
    log.error("No picture of the screen: \(error)")
    return nil
  }
}

private func picture(
  of display: SCDisplay, in shown: SCShareableContent, showingRetouche: Bool
) async throws -> CGImage {
  let retouche = showingRetouche ? [] : shown.applications.filter { $0.processID == getpid() }
  let outline = shown.windows.filter {
    $0.owningApplication?.processID == getpid() && $0.title == outlineWindowTitle
  }
  let filter = SCContentFilter(display: display, excludingApplications: retouche, exceptingWindows: showingRetouche ? [] : outline)
  let configuration = SCStreamConfiguration()
  configuration.width = Int(filter.contentRect.width * CGFloat(filter.pointPixelScale))
  configuration.height = Int(filter.contentRect.height * CGFloat(filter.pointPixelScale))
  return try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: configuration)
}

extension SCShareableContent {
  fileprivate func display(showingMostOf window: CGRect) -> SCDisplay? {
    displays.filter { $0.frame.intersects(window) }
      .max { area($0.frame.intersection(window)) < area($1.frame.intersection(window)) }
  }
}

private func area(_ rect: CGRect) -> CGFloat {
  rect.width * rect.height
}

private let fillsDisplayFrom = 0.9

@concurrent
private func pictures(in image: CGImage, of display: CGRect, window: CGRect) async -> ScreenPictures? {
  let fillsDisplay = area(window) >= area(display) * fillsDisplayFrom
  let cropped = image.cropping(to: pixels(of: window, on: display, pixelsWide: image.width))
  guard let picture = cropped.flatMap(jpeg) else { return nil }
  return ScreenPictures(window: picture, windowFrame: window, screen: fillsDisplay ? nil : jpeg(of: image))
}

private func pixels(of window: CGRect, on display: CGRect, pixelsWide: Int) -> CGRect {
  let scale = CGFloat(pixelsWide) / display.width
  return window.offsetBy(dx: -display.minX, dy: -display.minY)
    .applying(CGAffineTransform(scaleX: scale, y: scale))
}

/// Wide enough to read a page, and what an agent's model scales a picture down to anyway.
private let maxPixels = 1600
private let quality = 0.75

private func jpeg(of image: CGImage) -> Data? {
  let data = NSMutableData()
  guard let file = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else {
    return nil
  }
  let options: [CFString: Any] = [
    kCGImageDestinationImageMaxPixelSize: maxPixels, kCGImageDestinationLossyCompressionQuality: quality,
  ]
  CGImageDestinationAddImage(file, image, options as CFDictionary)
  return CGImageDestinationFinalize(file) ? data as Data : nil
}
