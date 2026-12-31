import AVFAudio
import Speech

/// The transcriber built into macOS. It hears one language, and drops what is said in another.
struct AppleListener: Listener {
  let format: AVAudioFormat
  private let language: SpeechLanguage

  init(language: SpeechLanguage) async throws {
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [language.transcriber()]) else {
      throw SpeechUnavailable()
    }
    self.format = format
    self.language = language
  }

  func listen(to audio: AudioPieces, tell: @escaping @Sendable (Heard) async throws -> Void) async throws {
    var pieces = audio.makeAsyncIterator()
    while try await hearSentence(in: &pieces, tell: tell) == .sentence {}
  }

  /// Told where a sentence ends, a transcriber settles it at once, but often hears "...." in the next one.
  /// So each sentence gets its own. The audio waits in its stream between two, some 50 ms.
  private func hearSentence(
    in pieces: inout AudioPieces.Iterator, tell: @escaping @Sendable (Heard) async throws -> Void
  ) async throws -> Ending {
    let transcriber = language.transcriber()
    let analyzer = SpeechAnalyzer(
      modules: [transcriber], options: .init(priority: .userInitiated, modelRetention: .lingering))
    let (inputs, input) = AsyncStream<AnalyzerInput>.makeStream()
    try await analyzer.prepareToAnalyze(in: format)
    try await analyzer.start(inputSequence: inputs)
    return try await withThrowingTaskGroup { group in
      group.addTask { try await tellResults(of: transcriber, to: tell) }
      let ending = await passSentence(from: &pieces, to: input)
      input.finish()
      // Also after a microphone that failed: what was said before that is kept.
      try await analyzer.finalizeAndFinishThroughEndOfInput()
      try await group.waitForAll()
      return try ending.get()
    }
  }
}

struct SpeechUnavailable: Error {}

private enum Ending {
  case audio
  case sentence
}

private func passSentence(
  from pieces: inout AudioPieces.Iterator, to input: AsyncStream<AnalyzerInput>.Continuation
) async -> Result<Ending, any Error> {
  var bounds = SentenceBounds()
  do {
    while let piece = try await pieces.next(isolation: #isolation) {
      input.yield(piece.input)
      if bounds.hasEnded(after: piece) {
        return .success(.sentence)
      }
    }
    return .success(.audio)
  } catch {
    return .failure(error)
  }
}

private func tellResults(of transcriber: SpeechTranscriber, to tell: (Heard) async throws -> Void) async throws {
  var isSpeaking = false
  for try await result in transcriber.results {
    let text = String(result.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
    if !result.isFinal {
      guard !text.isEmpty else { continue }
      isSpeaking = true
      try await tell(.speaking(text))
    } else if let utterance = Utterance(result.text) {
      isSpeaking = false
      try await tell(.said(utterance))
    } else if isSpeaking {
      isSpeaking = false
      try await tell(.quiet)
    }
  }
}
