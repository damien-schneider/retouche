import CoreGraphics
import Foundation
import Testing

@testable import RetoucheKit

private let settings = Place(
  app: PointedApp(name: "Dia", path: "/Applications/Dia.app"), window: "Settings - Dia",
  page: PointedPage(
    url: "http://localhost:3000/settings?tab=team", title: "Settings", folder: "/Users/sam/code/shop/apps/web"))

private let button = Moment(
  id: "m1", atMs: 1000, pointer: Point(CGPoint(x: 60, y: 140)), place: settings,
  element: PointedElement(
    role: "button", label: "Save changes", id: "save", classes: ["btn", "btn-primary"],
    frame: Frame(CGRect(x: 40, y: 120, width: 260, height: 50))),
  inside: [SurroundingElement(role: "form", label: "Settings", id: nil, classes: ["settings-form"])])

private let nativeText = Moment(
  id: "m2", atMs: 3000, pointer: Point(CGPoint(x: 12, y: 14)),
  place: Place(app: PointedApp(name: "Notes", path: nil), window: nil, page: nil),
  element: PointedElement(
    role: "static text", label: "Groceries", id: nil, classes: [],
    frame: Frame(CGRect(x: 10, y: 10, width: 100, height: 20))),
  inside: [])

private let sentence = Utterance(
  startMs: 1200, endMs: 3900,
  words: [
    .init(text: "Ce", atMs: 1200), .init(text: "bouton", atMs: 1500), .init(text: "et", atMs: 3300),
    .init(text: "ça.", atMs: 3500),
  ])

private let events: [RecordingEvent] = [
  .started(at: Date(timeIntervalSince1970: 1_798_380_000), language: "fr-FR", pid: 4242),
  .focused(settings, atMs: 100),
  .pointed(button),
  .speaking(atMs: 1200),
  .clicked(moment: "m1", atMs: 1900),
  .left(moment: "m1", atMs: 2600),
  .selected(
    Selection(
      id: "s1", atMs: 2700, text: "const total = 0;\nreturn total;",
      place: Place(app: PointedApp(name: "Zed", path: "/Applications/Zed.app"), window: "shop", page: nil),
      code: CodeLines(file: "/Users/sam/code/shop/src/cart.ts", firstLine: 12, lastLine: 13))),
  .pointed(nativeText),
  .pictured(
    moment: "m1", window: "m1-window.jpg", windowFrame: Frame(CGRect(x: 0, y: 38, width: 1440, height: 900)),
    screen: "m1-screen.jpg"),
  .said(sentence),
  .speaking(atMs: 5000),
  .quiet(atMs: 5600),
  .deselected(atMs: 5800),
  .ended(atMs: 6000),
]

/// The recording the tests of `retouche look` read.
let sharedRecording = URL(filePath: #filePath)
  .appending(path: "../../../../../packages/retouche/src/server/screen/__tests__/recording.jsonl")
  .standardizedFileURL

@Suite struct RecordingFiles {
  private let folder = URL.temporaryDirectory.appending(path: "retouche-tests-\(UUID())")

  @Test func `writes the lines retouche look reads`() async throws {
    let recording = folder.appending(path: "one")
    let file = try RecordingFile(folder: recording)
    for event in events {
      try await file.add(event)
    }

    let written = try String(contentsOf: recording.appending(path: "events.jsonl"), encoding: .utf8)
    #expect(try written == String(contentsOf: sharedRecording, encoding: .utf8))
  }

  @Test func `keeps recordings from the other accounts of the Mac`() async throws {
    let recording = folder.appending(path: "one")
    let file = try RecordingFile(folder: recording)
    try await file.add(ScreenPictures(window: Data([1]), windowFrame: .zero, screen: nil), of: "m1")

    #expect(try permissions(of: recording) == 0o700)
    #expect(try permissions(of: recording.appending(path: "events.jsonl")) == 0o600)
    #expect(try permissions(of: recording.appending(path: "m1-window.jpg")) == 0o600)
  }

  @Test func `deletes a recording a week after its last line, and no other`() throws {
    let recordings = RecordingsFolder(url: folder)
    let day: TimeInterval = 24 * 60 * 60
    for (name, age) in [("old", 8 * day), ("recent", 6 * day)] {
      let recording = folder.appending(path: name)
      try FileManager.default.createDirectory(at: recording, withIntermediateDirectories: true)
      try FileManager.default.setAttributes(
        [.modificationDate: Date.now - age], ofItemAtPath: recording.path)
    }

    try recordings.deleteOldRecordings()

    #expect(try FileManager.default.contentsOfDirectory(atPath: folder.path) == ["recent"])
  }

  @Test func `names recordings so that the last one sorts last`() throws {
    let recordings = RecordingsFolder(url: folder)
    let start = Date(timeIntervalSince1970: 1_798_380_000)
    for offset in [90_000.0, 0, 0.004, 3600] {
      _ = try recordings.makeRecording(startedAt: start + offset)
    }
    try Data().write(to: folder.appending(path: ".DS_Store"))

    let names = try recordings.recordings()
    #expect(names == ["20261228-150000000", "20261227-150000000", "20261227-140000004", "20261227-140000000"])
    #expect(names.map(RecordingsFolder.startDate).last == start)
  }

  private func permissions(of file: URL) throws -> Int? {
    try FileManager.default.attributesOfItem(atPath: file.path)[.posixPermissions] as? Int
  }
}
