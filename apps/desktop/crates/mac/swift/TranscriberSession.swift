import AVFAudio
import CoreMedia
import Foundation
import Speech

/// Hears one sentence. It ends by itself after `finish`, once every word is told.
private final class TranscriberSession: Sendable {
  /// What Rust sends. Plain PCM, which no Mac refuses.
  private static let format = AVAudioFormat(
    commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true)!

  private let input: AsyncStream<AnalyzerInput>.Continuation
  private let transcription: Task<Void, Never>

  init(hearing locale: Locale, for caller: Caller) {
    let (inputs, input) = AsyncStream<AnalyzerInput>.makeStream()
    self.input = input
    transcription = caller.answer { try await transcribe(inputs, in: locale, tellingTo: caller) }
  }

  func push(_ samples: UnsafeBufferPointer<Int16>) {
    guard let start = samples.baseAddress,
      let buffer = AVAudioPCMBuffer(pcmFormat: Self.format, frameCapacity: AVAudioFrameCount(samples.count)),
      let channel = buffer.int16ChannelData?[0]
    else { return }
    buffer.frameLength = buffer.frameCapacity
    channel.update(from: start, count: samples.count)
    input.yield(AnalyzerInput(buffer: buffer))
  }

  func finish() {
    input.finish()
  }

  func cancel() {
    input.finish()
    transcription.cancel()
  }
}

private struct SpeechUnavailable: LocalizedError {
  var errorDescription: String? { "This Mac can't hear this language" }
}

private func transcribe(
  _ inputs: AsyncStream<AnalyzerInput>, in locale: Locale, tellingTo caller: Caller
) async throws {
  let transcriber = transcriber(hearing: locale)
  let analyzer = SpeechAnalyzer(
    modules: [transcriber], options: .init(priority: .userInitiated, modelRetention: .lingering))
  guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
    throw SpeechUnavailable()
  }
  try await analyzer.prepareToAnalyze(in: format)
  try await analyzer.start(inputSequence: FittedInputs(inputs: inputs, format: format))
  try await withThrowingTaskGroup { group in
    group.addTask {
      for try await result in transcriber.results {
        try caller.tell(Transcript(result))
      }
    }
    try await analyzer.finalizeAndFinishThroughEndOfInput()
    try await group.waitForAll()
  }
}

/// As `Transcript` is in Rust. Times count from the first sample of the session.
private struct Transcript: Encodable {
  struct Word: Encodable {
    let text: String
    let startMs: Int
    let endMs: Int
  }

  let text: String
  let isFinal: Bool
  let words: [Word]

  init(_ result: SpeechTranscriber.Result) {
    text = String(result.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
    isFinal = result.isFinal
    // Only a final result keeps its times: the others are told as text.
    words = result.isFinal ? timedWords(in: result.text) : []
  }
}

private func timedWords(in text: AttributedString) -> [Transcript.Word] {
  text.runs.flatMap { run -> [Transcript.Word] in
    guard let range = run.audioTimeRange else { return [] }
    return text.characters[run.range].split(whereSeparator: \.isWhitespace).map {
      Transcript.Word(text: String($0), startMs: range.start.milliseconds, endMs: range.end.milliseconds)
    }
  }
}

extension CMTime {
  fileprivate var milliseconds: Int { Int((seconds * 1000).rounded()) }
}

@c(retouche_transcriber_open)
public func openTranscriber(
  language: UnsafePointer<UInt8>, languageBytes: Int, context: UnsafeMutableRawPointer,
  tell: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>, Int) -> Void,
  end: @convention(c) (UnsafeMutableRawPointer, UnsafePointer<UInt8>?, Int) -> Void
) -> UnsafeMutableRawPointer {
  let caller = Caller(context: context, tell: tell, end: end)
  let session = TranscriberSession(hearing: Locale(identifier: text(language, languageBytes)), for: caller)
  return Unmanaged.passRetained(session).toOpaque()
}

@c(retouche_transcriber_push)
public func pushToTranscriber(_ session: UnsafeRawPointer, samples: UnsafePointer<Int16>, count: Int) {
  open(session).push(UnsafeBufferPointer(start: samples, count: count))
}

@c(retouche_transcriber_finish)
public func finishTranscriber(_ session: UnsafeRawPointer) {
  open(session).finish()
}

/// Lets go of the session. One that has not ended is cut short, and still ends.
@c(retouche_transcriber_close)
public func closeTranscriber(_ session: UnsafeRawPointer) {
  Unmanaged<TranscriberSession>.fromOpaque(session).takeRetainedValue().cancel()
}

private func open(_ session: UnsafeRawPointer) -> TranscriberSession {
  Unmanaged<TranscriberSession>.fromOpaque(session).takeUnretainedValue()
}
