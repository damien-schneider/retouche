import Foundation

/// One line of a recording's `events.jsonl`.
///
/// `retouche look` reads them with the schema in
/// `packages/retouche/src/server/screen/recording/recording-events.ts`. The two are held together by
/// `__tests__/recording.jsonl` beside it, which the tests of both sides check.
/// Raise `version` when a reader of the old lines would get the new ones wrong.
public enum RecordingEvent: Equatable, Sendable {
  /// `language` is nil when it is found while listening.
  case started(at: Date, language: String?, pid: Int32)
  /// The app in front, and the tab or document it shows, each time that changes.
  case focused(Place, atMs: Int)
  case pointed(Moment)
  case clicked(moment: String, atMs: Int)
  case left(moment: String, atMs: Int)
  case selected(Selection)
  /// The last selection is gone, and none took its place.
  case deselected(atMs: Int)
  /// Words are being heard. `said` or `quiet` closes it.
  case speaking(atMs: Int)
  /// What was being heard came to no words.
  case quiet(atMs: Int)
  case said(Utterance)
  case pictured(moment: String, window: String, windowFrame: Frame, screen: String?)
  case ended(atMs: Int)

  static let version = 1
}

extension RecordingEvent: Encodable {
  private enum Key: String, CodingKey {
    case at, atMs, language, moment, pid, screen, type, version, window, windowFrame
  }

  public func encode(to encoder: any Encoder) throws {
    var line = encoder.container(keyedBy: Key.self)
    switch self {
    case .started(let at, let language, let pid):
      try line.encode("started", forKey: .type)
      try line.encode(Self.version, forKey: .version)
      try line.encode(Date.ISO8601FormatStyle(includingFractionalSeconds: true).format(at), forKey: .at)
      try line.encodeIfPresent(language, forKey: .language)
      try line.encode(pid, forKey: .pid)
    case .focused(let place, let atMs):
      try line.encode("focused", forKey: .type)
      try line.encode(atMs, forKey: .atMs)
      try place.encode(to: encoder)
    case .pointed(let moment):
      try line.encode("pointed", forKey: .type)
      try moment.encode(to: encoder)
    case .clicked(let moment, let atMs):
      try line.encode("clicked", forKey: .type)
      try line.encode(moment, forKey: .moment)
      try line.encode(atMs, forKey: .atMs)
    case .left(let moment, let atMs):
      try line.encode("left", forKey: .type)
      try line.encode(moment, forKey: .moment)
      try line.encode(atMs, forKey: .atMs)
    case .selected(let selection):
      try line.encode("selected", forKey: .type)
      try selection.encode(to: encoder)
    case .deselected(let atMs):
      try line.encode("deselected", forKey: .type)
      try line.encode(atMs, forKey: .atMs)
    case .speaking(let atMs):
      try line.encode("speaking", forKey: .type)
      try line.encode(atMs, forKey: .atMs)
    case .quiet(let atMs):
      try line.encode("quiet", forKey: .type)
      try line.encode(atMs, forKey: .atMs)
    case .said(let utterance):
      try line.encode("said", forKey: .type)
      try utterance.encode(to: encoder)
    case .pictured(let moment, let window, let windowFrame, let screen):
      try line.encode("pictured", forKey: .type)
      try line.encode(moment, forKey: .moment)
      try line.encode(window, forKey: .window)
      try line.encode(windowFrame, forKey: .windowFrame)
      try line.encodeIfPresent(screen, forKey: .screen)
    case .ended(let atMs):
      try line.encode("ended", forKey: .type)
      try line.encode(atMs, forKey: .atMs)
    }
  }
}
