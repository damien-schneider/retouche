import AVFAudio
import CoreMedia
import Foundation
import Speech
import Testing

@testable import RetoucheKit

/// A synthetic voice in place of the microphone.
struct Voice {
  static let french = Voice(speaker: "Thomas", language: "fr-FR")
  static let english = Voice(speaker: "Samantha", language: "en-US")

  let language: SpeechLanguage
  private let speaker: String

  private init(speaker: String, language: String) {
    self.speaker = speaker
    self.language = SpeechLanguage(locale: Locale(identifier: language))
  }

  /// Whether macOS downloaded what it needs to hear it.
  func isHeard() async -> Bool {
    await SpeechTranscriber.installedLocales.contains { $0.identifier(.bcp47) == language.id }
  }

  func file(saying text: String) throws -> URL {
    let file = URL.temporaryDirectory.appending(path: "retouche-voice-\(UUID()).aiff")
    let say = Process()
    say.executableURL = URL(filePath: "/usr/bin/say")
    say.arguments = ["-v", speaker, "-o", file.path, text]
    try say.run()
    say.waitUntilExit()
    try #require(say.terminationStatus == 0)
    return file
  }

  /// What the microphone would hand out, 100 ms at a time.
  static func pieces(of recording: URL, as format: AVAudioFormat, startingAt seconds: Double = 0) throws -> [AudioPiece] {
    let file = try AVAudioFile(forReading: recording)
    let start = CMTime(seconds: seconds, preferredTimescale: 48_000)
    let cutter = try #require(AudioCutter(from: file.processingFormat, to: format, startingAt: start))
    let frames = AVAudioFrameCount(file.processingFormat.sampleRate / 10)
    var pieces: [AudioPiece] = []
    while file.framePosition < file.length {
      let buffer = try #require(AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: frames))
      try file.read(into: buffer, frameCount: frames)
      if let piece = cutter.piece(of: buffer) {
        pieces.append(piece)
      }
    }
    return pieces
  }

  static func stream(
    _ pieces: [AudioPiece], thenFailing failure: (any Error)? = nil
  ) -> AsyncThrowingStream<AudioPiece, any Error> {
    let (audio, continuation) = AsyncThrowingStream<AudioPiece, any Error>.makeStream()
    for piece in pieces {
      continuation.yield(piece)
    }
    continuation.finish(throwing: failure)
    return audio
  }
}

/// What a listener told.
actor Heardings {
  private(set) var said: [Utterance] = []

  func add(_ heard: Heard) {
    if case .said(let utterance) = heard {
      said.append(utterance)
    }
  }
}
