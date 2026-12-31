/// What was said in one breath, each word with the time it started.
public struct Utterance: Encodable, Equatable, Sendable {
  public struct Word: Encodable, Equatable, Sendable {
    public let text: String
    public let atMs: Int
  }

  public let startMs: Int
  public let endMs: Int
  public let words: [Word]
}
