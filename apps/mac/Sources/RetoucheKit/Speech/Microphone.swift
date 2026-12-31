import AVFAudio
import CoreMedia
import os

private let log = Logger(subsystem: "dev.retouche.mac", category: "microphone")

/// The Mac's microphone, without what its own speakers play: an agent talking back in a call is not the person.
@MainActor
final class Microphone {
  private static let pieceSeconds = 0.1

  private let clock: RecordingClock
  private let format: AVAudioFormat
  private let pieces: AsyncThrowingStream<AudioPiece, any Error>.Continuation
  private var engine = AVAudioEngine()
  private var deviceChanges: Task<Void, Never>?

  let audio: AsyncThrowingStream<AudioPiece, any Error>

  /// `format` is the one the transcriber takes.
  init(format: AVAudioFormat, clock: RecordingClock) {
    self.clock = clock
    self.format = format
    (audio, pieces) = AsyncThrowingStream.makeStream()
  }

  func open() throws {
    try listen()
    deviceChanges = Task { [weak self] in
      // Headphones put on, or a call that starts: the engine stops, and its input can have another format.
      for await _ in NotificationCenter.default.notifications(named: .AVAudioEngineConfigurationChange)
        .map({ _ in () })
      {
        self?.listenAgain()
      }
    }
  }

  func close() {
    deviceChanges?.cancel()
    stopEngine()
    pieces.finish()
  }

  private func listenAgain() {
    guard !engine.isRunning else { return }
    stopEngine()
    engine = AVAudioEngine()
    do {
      try listen()
    } catch {
      pieces.finish(throwing: error)
    }
  }

  private func stopEngine() {
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
  }

  private func listen() throws {
    let input = engine.inputNode
    cancelEcho(on: input)
    let source = input.outputFormat(forBus: 0)
    guard source.sampleRate > 0, source.channelCount > 0 else { throw MicrophoneMissing() }
    input.installTap(
      onBus: 0, bufferSize: AVAudioFrameCount(source.sampleRate * Self.pieceSeconds), format: source,
      block: cutting(source, into: format, at: clock, for: pieces))
    engine.prepare()
    try engine.start()
  }
}

struct MicrophoneMissing: Error {}

/// Some devices can't. The words are still heard then, with those of the speakers.
@MainActor
private func cancelEcho(on input: AVAudioInputNode) {
  do {
    try input.setVoiceProcessingEnabled(true)
    // It turns other sound down. As little as it can: that sound is the call.
    input.voiceProcessingOtherAudioDuckingConfiguration = .init(enableAdvancedDucking: false, duckingLevel: .min)
  } catch {
    log.error("No echo cancellation on this microphone: \(error)")
  }
}

/// Made outside the main actor: the engine calls it on its own thread.
private nonisolated func cutting(
  _ source: AVAudioFormat, into format: AVAudioFormat, at clock: RecordingClock,
  for pieces: AsyncThrowingStream<AudioPiece, any Error>.Continuation
) -> AVAudioNodeTapBlock {
  var cutter: AudioCutter?
  return { buffer, time in
    if cutter == nil {
      let start = CMTime(seconds: clock.seconds(atHostTime: time.hostTime), preferredTimescale: 48_000)
      cutter = AudioCutter(from: source, to: format, startingAt: start)
    }
    if let piece = cutter?.piece(of: buffer) {
      pieces.yield(piece)
    }
  }
}
