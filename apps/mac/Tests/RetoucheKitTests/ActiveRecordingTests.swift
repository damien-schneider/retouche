import AppKit
import Foundation
import Testing

@testable import RetoucheKit

/// The events a recording wrote, as whoever reads the file finds them.
private struct WrittenEvent: Decodable {
  struct Word: Decodable {
    let atMs: Int
    let text: String
  }

  let atMs: Int?
  let id: String?
  let moment: String?
  let text: String?
  let type: String
  let words: [Word]?
}

private func sighting(of label: String, visit: Int) -> Sighting {
  let place = Place(
    app: PointedApp(name: "Dia", path: nil), window: nil,
    page: PointedPage(url: "https://shop.test/", title: nil, folder: nil))
  return Sighting(
    visit: visit, pointer: Point(.zero), place: place, windowFrame: .zero,
    element: PointedElement(role: "button", label: label, id: nil, classes: [], frame: Frame(.zero)), inside: [])
}

@MainActor
@Suite(.enabled("French speech is not installed on this Mac") { await Voice.french.isHeard() }, .timeLimit(.minutes(1)))
struct AWholeRecording {
  @Test func `keeps what was pointed at, said and pictured, in the order an agent reads it`() async throws {
    let folder = URL.temporaryDirectory.appending(path: "retouche-tests-\(UUID())")
    let voice = try Voice.french.file(saying: "Ce bouton est trop petit. [[slnc 1500]] Et ce titre aussi.")
    defer { try? FileManager.default.removeItem(at: voice) }
    let clipboard = NSPasteboard(name: .init("retouche.tests.\(UUID())"))
    defer { clipboard.releaseGlobally() }

    let recording = try ActiveRecording(
      listener: await AppleListener(language: Voice.french.language), language: "fr-FR", folder: RecordingsFolder(url: folder)) {
      format, clock in
      let (audio, microphone) = AsyncThrowingStream<AudioPiece, any Error>.makeStream()
      let (clicks, click) = AsyncStream<Void>.makeStream()
      let (releases, release) = AsyncStream<MouseRelease>.makeStream()
      let pieces = try Voice.pieces(of: voice, as: format)
      Task {
        // As fast as a person talks: the words are matched with the pointer by their time.
        for piece in pieces {
          microphone.yield(piece)
          try? await Task.sleep(for: .milliseconds(piece.ms))
        }
        click.yield()
        release.yield(MouseRelease(travel: 80, clickCount: 1, isExtending: false, hasMovedWindow: false))
        try? await Task.sleep(for: .milliseconds(200))
        microphone.finish()
      }
      return Senses(
        audio: audio, clicks: clicks, releases: releases,
        inFront: {
          InFront(place: Place(app: PointedApp(name: "Zed", path: nil), window: nil, page: nil), selected: .hidden)
        },
        clipboard: Clipboard(clipboard) {
          clipboard.clearContents()
          clipboard.setString("const total = 0;", forType: .string)
        },
        underPointer: { clock.nowMs < 2000 ? sighting(of: "Save", visit: 1) : sighting(of: "Title", visit: 2) },
        pictures: { _, _ in ScreenPictures(window: Data([1]), windowFrame: .zero, screen: Data([2])) },
        close: {
          microphone.finish()
          click.finish()
          release.finish()
        })
    }
    try await recording.run()

    let written = try events(in: folder)
    let types = written.map(\.type)
    #expect(types.first == "started")
    #expect(types.last == "ended")
    #expect(types.contains("focused"))
    #expect(written.filter { $0.type == "pointed" }.map(\.id) == ["m1", "m2"])
    #expect(written.first { $0.type == "clicked" }?.moment == "m2")
    #expect(written.filter { $0.type == "selected" }.map(\.text) == ["const total = 0;"])
    #expect(types.filter { $0 == "said" }.count == 2)

    let pictured = try #require(written.firstIndex { $0.type == "pictured" && $0.moment == "m1" })
    let said = try #require(written.firstIndex { $0.type == "said" })
    #expect(pictured < said)

    let left = try #require(written.first { $0.type == "left" && $0.moment == "m1" }?.atMs)
    let words = written.compactMap(\.words).flatMap(\.self)
    let button = try #require(words.first { $0.text == "bouton" })
    let title = try #require(words.first { $0.text.hasPrefix("titre") })
    #expect(button.atMs < left)
    #expect(title.atMs > left)
  }

  private func events(in folder: URL) throws -> [WrittenEvent] {
    let name = try #require(FileManager.default.contentsOfDirectory(atPath: folder.path).first)
    let text = try String(contentsOf: folder.appending(path: name).appending(path: "events.jsonl"), encoding: .utf8)
    return try text.split(separator: "\n").map { line in
      try JSONDecoder().decode(WrittenEvent.self, from: Data(line.utf8))
    }
  }
}
