import AVFAudio
import CoreMedia
import Foundation
import Testing

@testable import RetoucheKit

@Suite struct SentenceBoundaries {
  private var bounds = SentenceBounds()

  /// When a sentence ended, in ms, for levels that last 100 ms each.
  private mutating func ends(_ levels: [Float]) -> [Int] {
    levels.indices.filter { bounds.hasEnded(afterLevel: levels[$0], lastingMs: 100) }.map { ($0 + 1) * 100 }
  }

  @Test(arguments: [Float(0), 0.002, 0.02])
  mutating func `ends once, 700 ms into the silence, whatever the noise of the room`(noise: Float) {
    let room = [Float](repeating: noise, count: 10)
    let voice = [Float](repeating: 0.2, count: 10)
    #expect(ends(room + voice + room + room) == [2700])
  }

  @Test mutating func `ends when the talking started with the recording, before the room was heard`() {
    let voice: [Float] = [0.09, 0.19, 0.12, 0.16, 0.16, 0.24, 0.12, 0.11, 0.16, 0.18, 0.05, 0.14, 0.09]
    #expect(ends(voice + [Float](repeating: 0, count: 12)) == [2000])
  }

  @Test mutating func `goes on through the short gaps between words`() {
    let word: [Float] = [0.2, 0.2, 0, 0, 0, 0]
    #expect(ends(word + word + word).isEmpty)
  }

  @Test mutating func `has none before anyone talks`() {
    #expect(ends([Float](repeating: 0.001, count: 50)).isEmpty)
  }
}

@Suite struct EchoCancelledAudio {
  @Test func `only the voice is heard, never the channels that carry the speakers`() throws {
    let layout = try #require(AVAudioChannelLayout(layoutTag: kAudioChannelLayoutTag_DiscreteInOrder | 3))
    let source = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24_000, interleaved: false, channelLayout: layout)
    let format = try #require(AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16_000, channels: 1, interleaved: true))
    let buffer = try #require(AVAudioPCMBuffer(pcmFormat: source, frameCapacity: 2400))
    buffer.frameLength = 2400
    let channels = try #require(buffer.floatChannelData)
    for frame in 0..<2400 {
      channels[0][frame] = 0
      channels[1][frame] = 0.9
      channels[2][frame] = 0.9
    }
    let cutter = try #require(AudioCutter(from: source, to: format, startingAt: CMTime(value: 1, timescale: 2)))

    let first = try #require(cutter.piece(of: buffer))
    let second = try #require(cutter.piece(of: buffer))

    let heard = second.input.buffer
    let samples = try #require(heard.int16ChannelData)
    #expect(heard.frameLength > 0)
    #expect(withExtendedLifetime(heard) { (0..<Int(heard.frameLength)).allSatisfy { samples[0][$0] == 0 } })
    #expect(second.level == 0)
    #expect(first.input.bufferStartTime?.seconds == 0.5)
    #expect(second.input.bufferStartTime == first.end)
    #expect(abs(second.end.seconds - 0.7) < 0.01)
  }
}

/// Reads a synthetic voice from a file, so no microphone opens. Needs the languages macOS downloads.
@Suite(
  .enabled("French and English speech are not both installed on this Mac") {
    let french = await Voice.french.isHeard()
    let english = await Voice.english.isHeard()
    return french && english
  }, .timeLimit(.minutes(1)))
struct HearingAPerson {
  /// A transcriber told where a sentence ends often hears the next one as "....", or gives all of its words one time.
  @Test func `no sentence is lost, and each of its words keeps its own time`() async throws {
    let recording = try Voice.english.file(
      saying: """
        Make this button bigger. [[slnc 1200]] And this price should be green. [[slnc 1200]] \
        Remove that picture. [[slnc 1200]]
        """)
    defer { try? FileManager.default.removeItem(at: recording) }

    let said = try await utterances(of: .english, in: recording)

    #expect(said.count == 3)
    for sentence in said {
      let times = sentence.words.map(\.atMs)
      #expect(Set(times).count == times.count)
    }
    let words = said.flatMap(\.words)
    #expect(words.map(\.atMs) == words.map(\.atMs).sorted())
    let heard = ["button", "price", "picture"].compactMap { wanted in words.first { $0.text.hasPrefix(wanted) }?.atMs }
    try #require(heard.count == 3)
    #expect(heard[1] - heard[0] > 1500)
    #expect(heard[2] - heard[1] > 1500)
  }

  @Test func `each word comes with the time it was said, one sentence per pause`() async throws {
    let recording = try Voice.french.file(saying: "Ce bouton est trop petit. [[slnc 1500]] Et ce titre aussi.")
    defer { try? FileManager.default.removeItem(at: recording) }

    let said = try await utterances(of: .french, in: recording, startingAt: 10)

    #expect(said.count == 2)
    let first = try #require(said.first)
    let second = try #require(said.last)
    #expect(first.words.map(\.text).contains("bouton"))
    #expect(second.words.map(\.text).contains { $0.hasPrefix("titre") })
    #expect(first.startMs >= 10_000)
    #expect(second.startMs - first.endMs > 700)
    #expect(first.words.map(\.atMs) == first.words.map(\.atMs).sorted())
  }

  @Test func `a recording stopped before anyone talks ends with no words`() async throws {
    let listener = try await AppleListener(language: Voice.french.language)
    let (audio, pieces) = AsyncThrowingStream<AudioPiece, any Error>.makeStream()
    pieces.finish()

    try await listener.listen(to: audio) { heard in Issue.record("Heard \(heard)") }
  }

  @Test func `what was said before the microphone went is kept, and the loss is told`() async throws {
    let recording = try Voice.french.file(saying: "Ce bouton est trop petit.")
    defer { try? FileManager.default.removeItem(at: recording) }

    let heard = Heardings()
    let listener = try await AppleListener(language: Voice.french.language)
    let audio = try Voice.stream(Voice.pieces(of: recording, as: listener.format), thenFailing: MicrophoneMissing())
    await #expect(throws: MicrophoneMissing.self) {
      try await listener.listen(to: audio) { await heard.add($0) }
    }
    #expect(await heard.said.count == 1)
  }
}

private func utterances(of voice: Voice, in recording: URL, startingAt seconds: Double = 0) async throws -> [Utterance] {
  let heard = Heardings()
  let listener = try await AppleListener(language: voice.language)
  let audio = try Voice.stream(Voice.pieces(of: recording, as: listener.format, startingAt: seconds))
  try await listener.listen(to: audio) { await heard.add($0) }
  return await heard.said
}
