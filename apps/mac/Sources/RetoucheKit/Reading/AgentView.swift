import Foundation

/// What an agent sees of a recording, as `packages/retouche/src/server/screen/seen/agent-view.ts` tells it.
public struct AgentView: Decodable, Equatable, Sendable {
  /// What it gets each time it asks, until it has read everything.
  public let answers: [AgentAnswer]
  public let isLive: Bool
  public let lengthMs: Int
}

public struct AgentAnswer: Decodable, Equatable, Sendable {
  /// Word for word what the agent reads.
  public let text: String
  public let sentences: [SeenSentence]
  public let moments: [SeenMoment]
  public let selections: [Selection]
  public let now: OnScreenNow?
}

public struct SeenSentence: Decodable, Equatable, Sendable {
  /// Words in a row that point at the same element, or at none.
  public struct Run: Decodable, Equatable, Sendable {
    public let text: String
    public let momentId: String?
  }

  public let atMs: Int
  public let runs: [Run]
  /// What was in front, when no word points at anything.
  public let place: Place?

  public var text: String {
    runs.map(\.text).joined(separator: " ")
  }
}

public struct SeenMoment: Decodable, Equatable, Identifiable, Sendable {
  public enum Kind: String, Decodable, Sendable {
    case click, point
  }

  public let kind: Kind
  public let pointed: Moment
  /// File names, the window first.
  public let pictures: [String]
  /// What the first picture shows of the screen. Nil for a recording that doesn't tell.
  public let windowFrame: Frame?

  public var id: String { pointed.id }

  /// Where to find the element in the first picture. Nil when it can't be told, or when it isn't there.
  public var crop: ElementCrop? {
    windowFrame.flatMap { ElementCrop(around: pointed.element.frame.rect, in: $0.rect) }
  }
}

public struct OnScreenNow: Decodable, Equatable, Sendable {
  public let place: Place
  public let pointed: SeenMoment?
}
