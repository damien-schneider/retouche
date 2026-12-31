/// Tells when someone starts and stops talking, from how loud each piece of audio is.
///
/// Left alone, a transcriber holds a sentence until a long pause, several of them in a row at times.
/// Cut where one ends, it takes 0.1 s, and an agent asked about "this button" finds the words already there.
struct SentenceBounds {
  private static let silenceMs = 700
  static let windowMs = 4000
  /// How much louder than the room a voice is, at least. Closer than that, nobody can tell them apart.
  private static let voiceAboveRoom: Float = 4
  /// Below it, every silence is as good as another.
  private static let quietest: Float = 0.003

  private struct Piece {
    let level: Float
    let ms: Int
  }

  /// Since the last sentence ended, and no longer than the window.
  private var recent: [Piece] = []

  /// True once per sentence, when the silence after it has lasted.
  mutating func hasEnded(after piece: AudioPiece) -> Bool {
    hasEnded(afterLevel: piece.level, lastingMs: piece.ms)
  }

  mutating func hasEnded(afterLevel level: Float, lastingMs ms: Int) -> Bool {
    recent.append(Piece(level: max(level, Self.quietest), ms: ms))
    dropBeforeWindow()
    guard let limit = levelBetweenRoomAndVoice else { return false }
    let silence = recent.reversed().prefix { $0.level < limit }
    guard silence.reduce(0, { $0 + $1.ms }) >= Self.silenceMs else { return false }
    recent = []
    return true
  }

  /// How long ago the voice started, within the window. Nil before anyone talks.
  var voiceMs: Int? {
    guard let limit = levelBetweenRoomAndVoice else { return nil }
    return recent.drop { $0.level < limit }.reduce(0) { $0 + $1.ms }
  }

  /// Nil while only one of the two was heard.
  private var levelBetweenRoomAndVoice: Float? {
    let levels = recent.map(\.level)
    guard let room = levels.min(), let voice = levels.max(), voice >= room * Self.voiceAboveRoom else { return nil }
    return (room * voice).squareRoot()
  }

  private mutating func dropBeforeWindow() {
    var heldMs = recent.reduce(0) { $0 + $1.ms }
    while heldMs > Self.windowMs {
      heldMs -= recent.removeFirst().ms
    }
  }
}
