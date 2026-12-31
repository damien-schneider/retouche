import AVFAudio
import CoreMedia
import Foundation
import Speech
import Testing

@testable import RetoucheKit

/// 100 ms pieces of a voice that is there or not.
private func pieces(_ stretches: [(isVoice: Bool, ms: Int)]) throws -> [AudioPiece] {
  let format = VoxtralListener(server: .mistral(api: URL(filePath: "/"), key: "")).format
  var pieces: [AudioPiece] = []
  for stretch in stretches {
    for _ in 0..<(stretch.ms / 100) {
      let buffer = try #require(AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 1600))
      buffer.frameLength = 1600
      let end = CMTime(value: CMTimeValue(pieces.count + 1), timescale: 10)
      pieces.append(AudioPiece(input: AnalyzerInput(buffer: buffer), end: end, level: stretch.isVoice ? 0.2 : 0, ms: 100))
    }
  }
  return pieces
}

/// Ten times as fast as a person: the words are timed by how much audio was sent when they came.
private func said(_ stretches: [(isVoice: Bool, ms: Int)], to server: VoxtralServer, heard: Heardings) async throws {
  let (audio, microphone) = AudioPieces.makeStream()
  let all = try pieces(stretches)
  let talking = Task {
    for piece in all {
      microphone.yield(piece)
      try await Task.sleep(for: .milliseconds(10))
    }
    microphone.finish()
  }
  defer { talking.cancel() }
  try await VoxtralListener(server: server).listen(to: audio) { await heard.add($0) }
}

private let oneSentence = [(isVoice: false, ms: 1000), (isVoice: true, ms: 2000), (isVoice: false, ms: 1500)]

@Suite(.timeLimit(.minutes(1))) struct HearingWithMistral {
  private let heard = Heardings()

  /// The session starts 300 ms before the voice, and each word comes 900 ms after it was said.
  private let button: [FakeMistral.Reply] = [
    .init(afterMs: 1200, text: " Make"), .init(afterMs: 1700, text: " this"), .init(afterMs: 2200, text: " but"),
    .init(afterMs: 2300, text: "ton"), .init(afterMs: 2300, text: "."),
  ]

  @Test func `each word gets the time it was said, not the time it came`() async throws {
    let mistral = try await FakeMistral(replies: [button])
    defer { mistral.stop() }

    try await said(oneSentence, to: .mistral(api: mistral.api, key: "key"), heard: heard)

    let words = try #require(await heard.said.first).words
    #expect(words.map(\.text) == ["Make", "this", "button."])
    for (word, saidAtMs) in zip(words, [1000, 1500, 2000]) {
      #expect(abs(word.atMs - saidAtMs) <= 300, "\(word)")
    }
  }

  @Test func `each sentence gets a session of its own, and silence is not sent`() async throws {
    let mistral = try await FakeMistral(replies: [button, [.init(afterMs: 1200, text: " Et ce titre aussi.")]])
    defer { mistral.stop() }

    let long = [(isVoice: false, ms: 5000)]
    try await said(oneSentence + long + oneSentence + long, to: .mistral(api: mistral.api, key: "key"), heard: heard)

    #expect(await heard.said.map { $0.words.map(\.text).joined(separator: " ") } == ["Make this button.", "Et ce titre aussi."])
    #expect(mistral.sessions.count == 2)
    #expect(mistral.sessions.allSatisfy { $0.heardMs <= 3200 })
    #expect(mistral.sessions.allSatisfy { $0.messages.first == "session.update" })
  }

  @Test func `a network that comes back loses no word`() async throws {
    let mistral = try await FakeMistral(replies: [button], droppedConnections: 1)
    defer { mistral.stop() }

    try await said(oneSentence, to: .mistral(api: mistral.api, key: "key"), heard: heard)

    #expect(await heard.said.first?.words.map(\.text) == ["Make", "this", "button."])
  }

  @Test func `a key Mistral refuses is told as such`() async throws {
    let mistral = try await FakeStatus(401)
    defer { mistral.stop() }

    await #expect(throws: VoxtralFailure.keyRefused) {
      try await said(oneSentence, to: .mistral(api: mistral.api, key: "old"), heard: heard)
    }
  }

  @Test func `the reason Mistral gives for stopping is told`() async throws {
    let mistral = try await FakeMistral(replies: [button], failingWith: "Too many requests")
    defer { mistral.stop() }

    await #expect(throws: VoxtralFailure.stopped("Too many requests")) {
      try await said(oneSentence, to: .mistral(api: mistral.api, key: "key"), heard: heard)
    }
  }
}

/// In the login keychain, under a name of its own.
@Suite struct TheMistralKey {
  private let service = "dev.retouche.tests.\(UUID())"

  @Test func `is kept once Mistral accepts it, replaced by a new one, and forgotten`() async throws {
    let api = try await FakeStatus(200)
    defer { api.stop() }
    let mistral = Mistral(api: api.api, service: service)
    defer { try? mistral.forgetKey() }
    #expect(!mistral.hasKey)

    try await mistral.save(key: " first\n")
    #expect(mistral.hasKey)
    #expect(try mistral.server().request.value(forHTTPHeaderField: "Authorization") == "Bearer first")

    try await mistral.save(key: "second")
    #expect(try mistral.server().request.value(forHTTPHeaderField: "Authorization") == "Bearer second")

    try mistral.forgetKey()
    #expect(!mistral.hasKey)
    #expect(throws: MistralKeyUnreadable.self) { try mistral.server() }
  }

  @Test func `is not kept when Mistral refuses it`() async throws {
    let api = try await FakeStatus(401)
    defer { api.stop() }

    let mistral = Mistral(api: api.api, service: service)
    await #expect(throws: MistralKeyProblem.refused) { try await mistral.save(key: "wrong") }
    #expect(!mistral.hasKey)
  }
}

/// The real model, with a synthetic voice at the pace of a person.
@Suite(.enabled("Voxtral is not downloaded on this Mac") { LocalVoxtral.downloaded() != nil }, .timeLimit(.minutes(1)))
struct HearingWithVoxtralOnThisMac {
  @Test func `two languages in one recording are both written, each word near the time it was said`() async throws {
    let model = try #require(LocalVoxtral.downloaded())
    let running = try await model.start()
    defer { running.stop() }
    let listener = VoxtralListener(server: running.server)
    let heard = Heardings()
    let french = try Voice.french.file(saying: "Ce bouton est trop petit. [[slnc 1200]]")
    let english = try Voice.english.file(saying: "And this price should be green. [[slnc 1200]]")
    defer { for file in [french, english] { try? FileManager.default.removeItem(at: file) } }
    let first = try Voice.pieces(of: french, as: listener.format)
    let secondFrom = try #require(first.last).end.seconds
    let second = try Voice.pieces(of: english, as: listener.format, startingAt: secondFrom)
    let (audio, microphone) = AudioPieces.makeStream()
    let talking = Task {
      for piece in first + second {
        microphone.yield(piece)
        try await Task.sleep(for: .milliseconds(piece.ms))
      }
      microphone.finish()
    }
    defer { talking.cancel() }

    try await listener.listen(to: audio) { await heard.add($0) }

    let said = await heard.said
    try #require(said.count == 2)
    #expect(said[0].words.map(\.text).contains("bouton"))
    let price = try #require(said[1].words.first { $0.text == "price" }).atMs
    #expect(abs(price - Int(secondFrom * 1000) - 400) < 500, "\(price)")
  }
}
