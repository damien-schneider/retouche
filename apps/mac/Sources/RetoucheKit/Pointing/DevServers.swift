import Foundation

/// Finds which project a page on this Mac comes from: the folder its development server runs in.
actor DevServers {
  private static let knownFor: Duration = .seconds(10)

  private struct Known {
    let folder: String?
    let since: ContinuousClock.Instant
  }

  private var known: [Int: Known] = [:]

  /// Nil for a page this Mac does not serve.
  func folder(serving page: PointedPage) async -> String? {
    guard let port = URL(string: page.url).flatMap(PageAddress.init)?.localPort else { return nil }
    if let known = known[port], known.since.duration(to: .now) < Self.knownFor {
      return known.folder
    }
    let folder = await folderListening(on: port)
    known[port] = Known(folder: folder, since: .now)
    return folder
  }
}

private func folderListening(on port: Int) async -> String? {
  let listeners = await lsof("-nP", "-iTCP:\(port)", "-sTCP:LISTEN", "-Fp")
  guard let process = listeners.first(where: { $0.hasPrefix("p") })?.dropFirst() else { return nil }
  let folder = await lsof("-a", "-p", String(process), "-d", "cwd", "-Fn")
    .first { $0.hasPrefix("n") }
    .map { String($0.dropFirst()) }
  return folder.flatMap { isProjectFolder($0) ? $0 : nil }
}

/// A server started by the system, or in a container, runs in `/` or in the library.
private func isProjectFolder(_ path: String) -> Bool {
  let home = URL.homeDirectory.path + "/"
  return path.hasPrefix(home) && !path.hasPrefix(home + "Library/")
}

@concurrent
private func lsof(_ arguments: String...) async -> [Substring] {
  let process = Process()
  let output = Pipe()
  process.executableURL = URL(filePath: "/usr/sbin/lsof")
  process.arguments = arguments
  process.standardOutput = output
  process.standardError = FileHandle.nullDevice
  guard (try? process.run()) != nil, let read = try? output.fileHandleForReading.readToEnd() else {
    return []
  }
  return String(decoding: read, as: UTF8.self).split(separator: "\n")
}
