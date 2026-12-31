import AppKit

/// The window that would take a click where the pointer is.
struct WindowUnderPointer: Sendable {
  let place: Place
  let frame: CGRect
  let pid: pid_t
  let number: Int

  var isOfRetouche: Bool { pid == getpid() }

  /// Nil over the desktop, and over Retouche's own windows unless it was built from source.
  @MainActor
  static func current() -> WindowUnderPointer? {
    // Skips windows that let clicks through, which overlays of any app are.
    let number = NSWindow.windowNumber(at: NSEvent.mouseLocation, belowWindowWithWindowNumber: 0)
    guard number > 0, let window = WindowUnderPointer(number: number) else { return nil }
    return window.isOfRetouche && ownSourceFolder == nil ? nil : window
  }

  init?(number: Int) {
    let listed = CGWindowListCopyWindowInfo(.optionIncludingWindow, CGWindowID(number)) as? [[CFString: Any]]
    guard let window = listed?.first,
      let pid = window[kCGWindowOwnerPID] as? pid_t,
      let bounds = window[kCGWindowBounds] as? NSDictionary,
      let frame = CGRect(dictionaryRepresentation: bounds)
    else { return nil }
    let owner = window[kCGWindowOwnerName] as? String ?? "Unknown app"
    let app = NSRunningApplication(processIdentifier: pid).map(PointedApp.init)
    let title = window[kCGWindowName] as? String
    place = Place(app: app ?? PointedApp(name: owner, path: nil), window: title?.isEmpty == true ? nil : title)
    self.frame = frame
    self.pid = pid
    self.number = number
  }
}

extension PointedApp {
  init(_ app: NSRunningApplication) {
    self.init(
      name: app.localizedName ?? app.bundleIdentifier ?? "Unknown app",
      path: (app.bundleURL ?? app.executableURL)?.path,
      folder: app.processIdentifier == getpid() ? ownSourceFolder : nil)
  }
}
