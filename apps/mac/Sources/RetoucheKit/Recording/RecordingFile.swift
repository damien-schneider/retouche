import Foundation

/// A recording being written. Lines are only ever added, so a reader never finds one half changed.
actor RecordingFile {
  private let events: FileHandle
  nonisolated let folder: URL
  private let encoder: JSONEncoder

  init(folder: URL) throws {
    self.folder = folder
    let file = folder.appending(path: "events.jsonl")
    try FileManager.default.createDirectory(
      at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    try Self.write(Data(), to: file)
    events = try FileHandle(forWritingTo: file)
    encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
  }

  func add(_ event: RecordingEvent) throws {
    // One write for the line and its end: a reader takes a line without an end as not there yet.
    try events.write(contentsOf: encoder.encode(event) + Data("\n".utf8))
  }

  func add(_ pictures: ScreenPictures, of moment: String) throws {
    let window = try write(pictures.window, named: "\(moment)-window.jpg")
    let screen = try pictures.screen.map { try write($0, named: "\(moment)-screen.jpg") }
    try add(
      .pictured(moment: moment, window: window, windowFrame: Frame(pictures.windowFrame), screen: screen))
  }

  private func write(_ picture: Data, named name: String) throws -> String {
    try Self.write(picture, to: folder.appending(path: name))
    return name
  }

  private static func write(_ data: Data, to file: URL) throws {
    guard
      FileManager.default.createFile(
        atPath: file.path, contents: data, attributes: [.posixPermissions: 0o600])
    else {
      throw CocoaError(.fileWriteUnknown, userInfo: [NSFilePathErrorKey: file.path])
    }
  }
}
