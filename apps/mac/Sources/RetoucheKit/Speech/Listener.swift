import AVFAudio

typealias AudioPieces = AsyncThrowingStream<AudioPiece, any Error>

enum Heard: Equatable, Sendable {
  /// The words so far. Later ones can correct them.
  case speaking(String)
  case said(Utterance)
  /// What was being heard came to no words.
  case quiet
}

/// Turns audio into timed words.
protocol Listener: Sendable {
  /// What it takes.
  var format: AVAudioFormat { get }

  /// Ends once `audio` has, with every word of it told.
  func listen(to audio: AudioPieces, tell: @escaping @Sendable (Heard) async throws -> Void) async throws
}
