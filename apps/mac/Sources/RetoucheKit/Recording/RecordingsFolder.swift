import Foundation

/// Where recordings are kept, one folder each, readable by the person only.
public struct RecordingsFolder: Sendable {
  private static let keptFor: TimeInterval = 7 * 24 * 60 * 60

  public let url: URL

  public init(url: URL = .applicationSupportDirectory.appending(path: "retouche/screen")) {
    self.url = url
  }

  /// Names sort by date: `retouche look` takes the last one.
  private static let nameFormat: Date.FormatString =
    "\(year: .extended(minimumLength: 4))\(month: .twoDigits)\(day: .twoDigits)-\(hour: .twoDigits(clock: .twentyFourHour, hourCycle: .zeroBased))\(minute: .twoDigits)\(second: .twoDigits)\(secondFraction: .fractional(3))"
  private static let nameLocale = Locale(identifier: "en_US_POSIX")

  func makeRecording(startedAt: Date) throws -> RecordingFile {
    let name = startedAt.formatted(
      .verbatim(
        Self.nameFormat, locale: Self.nameLocale, timeZone: .gmt, calendar: Calendar(identifier: .gregorian)))
    return try RecordingFile(folder: url.appending(path: name))
  }

  /// When the recording of this name started. Nil for a name no recording has.
  static func startDate(of recording: String) -> Date? {
    try? Date(
      recording, strategy: Date.ParseStrategy(format: nameFormat, locale: nameLocale, timeZone: .gmt, isLenient: false))
  }

  /// The names of the recordings, the last one first.
  public func recordings() throws -> [String] {
    guard FileManager.default.fileExists(atPath: url.path) else { return [] }
    return try FileManager.default.contentsOfDirectory(atPath: url.path)
      .filter { Self.startDate(of: $0) != nil }
      .sorted(by: >)
  }

  public func moveToTrash(_ recording: String) throws {
    try FileManager.default.trashItem(at: url.appending(path: recording), resultingItemURL: nil)
  }

  /// Deletes the recordings nothing has written to for a week.
  public func deleteOldRecordings(now: Date = .now) throws {
    guard FileManager.default.fileExists(atPath: url.path) else { return }
    let recordings = try FileManager.default.contentsOfDirectory(
      at: url, includingPropertiesForKeys: [.contentModificationDateKey], options: .skipsHiddenFiles)
    for recording in recordings where try lastWrite(in: recording) < now - Self.keptFor {
      try FileManager.default.removeItem(at: recording)
    }
  }

  private func lastWrite(in recording: URL) throws -> Date {
    try recording.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate ?? .now
  }
}
