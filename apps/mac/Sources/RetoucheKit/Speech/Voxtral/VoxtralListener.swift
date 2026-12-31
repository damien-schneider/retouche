import AVFAudio
import Synchronization

/// Hears any language with a Voxtral model.
///
/// Each sentence gets its own session: given two languages in one, the model can skip the second.
/// Nothing is sent while nobody talks.
struct VoxtralListener: Listener {
  /// Kept from before the voice, so its first sound is whole.
  private static let leadMs = 300
  private static let longestMs = 60_000
  private static let lastWordsLimit: Duration = .seconds(10)

  let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)!
  let server: VoxtralServer

  func listen(to audio: AudioPieces, tell: @escaping @Sendable (Heard) async throws -> Void) async throws {
    var pieces = audio.makeAsyncIterator()
    while let start = try await waitForVoice(in: &pieces) {
      try await hearSentence(from: start, in: &pieces, tell: tell)
    }
  }

  private struct Start {
    var bounds: SentenceBounds
    let pieces: [AudioPiece]
    let voiceAtMs: Int
  }

  /// Nil when the audio ends first.
  private func waitForVoice(in pieces: inout AudioPieces.Iterator) async throws -> Start? {
    var bounds = SentenceBounds()
    var held: [AudioPiece] = []
    while let piece = try await pieces.next(isolation: #isolation) {
      held.append(piece)
      held.removeAll { $0.end.milliseconds <= piece.end.milliseconds - SentenceBounds.windowMs }
      _ = bounds.hasEnded(after: piece)
      if let voiceMs = bounds.voiceMs {
        let voiceAtMs = piece.end.milliseconds - voiceMs
        return Start(
          bounds: bounds, pieces: held.filter { $0.end.milliseconds > voiceAtMs - Self.leadMs }, voiceAtMs: voiceAtMs)
      }
    }
    return nil
  }

  private func hearSentence(
    from start: Start, in pieces: inout AudioPieces.Iterator, tell: @escaping @Sendable (Heard) async throws -> Void
  ) async throws {
    let session = try await VoxtralSession.open(on: server)
    defer { session.close() }
    let progress = SentProgress()
    try await withThrowingTaskGroup { group in
      group.addTask { try await tellWords(of: session, saidFrom: start.voiceAtMs, progress: progress, to: tell) }
      let sent = await send(start, then: &pieces, to: session, progress: progress)
      // Also after a microphone that failed: what was said before that is kept.
      group.addTask {
        try await Task.sleep(for: Self.lastWordsLimit)
        session.close()
        throw VoxtralFailure.unreachable
      }
      try await group.next()
      group.cancelAll()
      try sent.get()
    }
  }

  private func send(
    _ start: Start, then pieces: inout AudioPieces.Iterator, to session: VoxtralSession, progress: SentProgress
  ) async -> Result<Void, any Error> {
    var bounds = start.bounds
    var sentMs = 0
    do {
      for piece in start.pieces {
        try await session.send(piece.samples)
        progress.advance(to: piece.end.milliseconds)
      }
      while sentMs < Self.longestMs, let piece = try await pieces.next(isolation: #isolation) {
        try await session.send(piece.samples)
        progress.advance(to: piece.end.milliseconds)
        sentMs += piece.ms
        if bounds.hasEnded(after: piece) { break }
      }
      try await session.end()
      return .success(())
    } catch {
      try? await session.end()
      return .failure(error)
    }
  }
}

/// How far into the recording the model has been given the audio.
private final class SentProgress: Sendable {
  private let ms = Mutex(0)

  var atMs: Int { ms.withLock(\.self) }

  func advance(to atMs: Int) {
    ms.withLock { $0 = atMs }
  }
}

/// The model gives no times, but each word comes about as long after it was said as the first one did.
private func tellWords(
  of session: VoxtralSession, saidFrom voiceAtMs: Int, progress: SentProgress,
  to tell: (Heard) async throws -> Void
) async throws {
  var spoken = SpokenText()
  var delayMs: Int?
  while let text = try await session.nextWords() {
    let delay = delayMs ?? progress.atMs - voiceAtMs
    delayMs = delay
    spoken.add(text, atMs: max(voiceAtMs, progress.atMs - delay))
    if !spoken.words.isEmpty {
      try await tell(.speaking(spoken.words.map(\.text).joined(separator: " ")))
    }
  }
  if let utterance = Utterance(spoken.words, endMs: spoken.endMs) {
    try await tell(.said(utterance))
  } else if !spoken.words.isEmpty {
    try await tell(.quiet)
  }
}

/// Words put together from pieces of text that bring their own spaces, and can stop in the middle of one.
private struct SpokenText {
  private(set) var words: [Utterance.Word] = []
  private(set) var endMs = 0
  private var isBetweenWords = true

  mutating func add(_ text: String, atMs: Int) {
    endMs = max(endMs, atMs)
    for character in text {
      if character.isWhitespace {
        isBetweenWords = true
      } else if !isBetweenWords, let last = words.popLast() {
        words.append(Utterance.Word(text: last.text + String(character), atMs: last.atMs))
      } else {
        words.append(Utterance.Word(text: String(character), atMs: atMs))
        isBetweenWords = false
      }
    }
  }
}

extension AudioPiece {
  /// Its 16-bit samples.
  fileprivate var samples: Data {
    let buffer = input.buffer
    guard let samples = buffer.int16ChannelData?[0] else { return Data() }
    return withExtendedLifetime(buffer) {
      Data(bytes: samples, count: Int(buffer.frameLength) * MemoryLayout<Int16>.size)
    }
  }
}
