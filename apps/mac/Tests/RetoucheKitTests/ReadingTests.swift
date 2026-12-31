import Foundation
import Testing

@testable import RetoucheKit

/// Made by `scripts/build-look.ts`, which `bun run test:mac` runs first.
private let look = URL(filePath: #filePath).appending(path: "../../../dist/look.js").standardizedFileURL

private let now = Date.now.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true))

/// Recordings on a disk of their own.
private struct Recordings {
  let folder = URL.temporaryDirectory.appending(path: "retouche-tests-\(UUID())")
  let reader = AgentReader(code: look, agentScript: "/Applications/Retouche.app/Contents/Resources/retouche")

  func write(_ lines: String..., id: String = "20261227-140000000") throws {
    try write(text: lines.map { $0 + "\n" }.joined(), id: id)
  }

  func write(text: String, id: String) throws {
    let recording = folder.appending(path: id)
    try FileManager.default.createDirectory(at: recording, withIntermediateDirectories: true)
    try text.write(to: recording.appending(path: "events.jsonl"), atomically: true, encoding: .utf8)
  }

  func view(of id: String = "20261227-140000000") async throws -> AgentView? {
    try await reader.view(of: folder.appending(path: id))
  }
}

private func started(pid: pid_t = getpid()) -> String {
  #"{"at":"\#(now)","pid":\#(pid),"type":"started","version":1}"#
}

private func pointed(_ id: String, at ms: Int, on app: String = "Dia") -> String {
  #"""
  {"app":{"name":"\#(app)"},"atMs":\#(ms),"element":{"classes":[],"frame":{"height":1,"width":1,"x":0,"y":0},\#
  "label":"\#(id)","role":"button"},"id":"\#(id)","inside":[],"pointer":{"x":0,"y":0},"type":"pointed"}
  """#
}

private func left(_ id: String, at ms: Int) -> String {
  #"{"atMs":\#(ms),"moment":"\#(id)","type":"left"}"#
}

private func said(_ word: String, at ms: Int) -> String {
  #"{"endMs":\#(ms + 200),"startMs":\#(ms),"type":"said","words":[{"atMs":\#(ms),"text":"\#(word)"}]}"#
}

private func selected(_ id: String, at ms: Int, on app: String = "Dia") -> String {
  #"{"app":{"name":"\#(app)"},"atMs":\#(ms),"id":"\#(id)","text":"error","type":"selected"}"#
}

private let ended = #"{"atMs":60000,"type":"ended"}"#

@Suite struct WhatTheAgentSees {
  private let recordings = Recordings()

  @Test func `is shown from the lines the app writes, with the text the agent reads`() async throws {
    try recordings.write(text: String(contentsOf: sharedRecording, encoding: .utf8), id: "one")

    let view = try #require(await recordings.view(of: "one"))
    let answer = try #require(view.answers.first)
    #expect(!view.isLive)
    #expect(view.lengthMs == 6000)
    #expect(answer.sentences.map(\.runs) == [
      [.init(text: "Ce bouton", momentId: "m1"), .init(text: "et ça.", momentId: "m2")]
    ])
    #expect(answer.moments.map(\.kind) == [.click, .point])
    #expect(answer.moments.first?.pictures == ["m1-window.jpg", "m1-screen.jpg"])
    #expect(answer.moments.map { $0.crop != nil } == [true, false])
    #expect(answer.selections.map(\.code?.firstLine) == [12])
    #expect(answer.moments.first?.pointed.place.page?.folder == "/Users/sam/code/shop/apps/web")
    #expect(answer.text.contains("“Ce bouton [m1] et ça. [m2]”"))
    #expect(answer.text.contains("`/Applications/Retouche.app/Contents/Resources/retouche look --after one.14"))
  }

  @Test func `is what is on screen now while the recording goes on`() async throws {
    try recordings.write(
      started(), #"{"app":{"name":"Dia"},"atMs":0,"type":"focused"}"#, pointed("m1", at: 100))

    let view = try #require(await recordings.view())
    #expect(view.isLive)
    #expect(view.answers.last?.now?.place.app.name == "Dia")
    #expect(view.answers.last?.now?.pointed?.pointed.id == "m1")
  }

  @Test func `takes several answers when the recording is long`() async throws {
    let sentences = (0..<45).map { said("s\($0)", at: $0 * 1000) }
    try recordings.write(text: ([started()] + sentences + [ended]).map { $0 + "\n" }.joined(), id: "long")

    let view = try #require(await recordings.view(of: "long"))
    #expect(view.answers.map(\.sentences.count) == [40, 5])
  }

  @Test func `is nothing before the first line, and a reason when it can't be read`() async throws {
    try recordings.write(text: "", id: "empty")
    try recordings.write(#"{"type":"started","version":2}"#, id: "newer")
    try recordings.write("not a line", id: "broken")

    #expect(try await recordings.view(of: "empty") == nil)
    await #expect { try await recordings.view(of: "newer") } throws: {
      ($0 as? AgentReader.Unreadable)?.reason.contains("newer Retouche app") == true
    }
    await #expect(throws: AgentReader.Unreadable.self) { try await recordings.view(of: "broken") }
    // One it can't read never keeps it from reading the next.
    #expect(try await recordings.view(of: "empty") == nil)
  }
}

@Suite struct TheConversation {
  private let recordings = Recordings()

  @Test func `puts each sentence under what it points at, and names a place when it changes`() async throws {
    try recordings.write(
      started(),
      pointed("m1", at: 0), left("m1", at: 3000), said("this", at: 1000), said("again", at: 2000),
      pointed("m2", at: 5000, on: "Notes"), left("m2", at: 6500),
      pointed("m3", at: 7000, on: "Notes"), left("m3", at: 8500),
      said("hm", at: 12000),
      pointed("m4", at: 15000), left("m4", at: 18000), said("that", at: 16000),
      ended)

    let told = try await rows()
    #expect(told == [
      "Dia", "m1: this", "m1: again",
      // Pointed at without a word: together, until something is said.
      "Notes", "m2 m3:", "hm",
      "Dia", "m4: that",
    ])
  }

  @Test func `quotes what was selected where it came, under the app it is in`() async throws {
    try recordings.write(
      started(), pointed("m1", at: 0), left("m1", at: 3000), said("this", at: 1000),
      selected("s1", at: 4000, on: "Terminal"), said("fix", at: 5000), ended)

    #expect(try await rows() == ["Dia", "m1: this", "Terminal", "s1 “error”", "fix"])
  }

  private func rows() async throws -> [String] {
    try #require(await recordings.view()).timeline.map { row in
      switch row.content {
      case .place(let place): place.app.name
      case .selection(let selection): "\(selection.id) “\(selection.text)”"
      case .passage(let passage):
        [passage.pointed.map(\.pointed.id).joined(separator: " "), passage.said?.text ?? ""]
          .filter { !$0.isEmpty }
          .joined(separator: passage.pointed.isEmpty ? "" : ": ") + (passage.said == nil ? ":" : "")
      }
    }
  }
}

@Suite struct ThumbnailOfAnElement {
  private let window = CGRect(x: 100, y: 50, width: 1200, height: 800)

  @Test func `shows it in the middle, with room around it`() throws {
    let crop = try #require(ElementCrop(around: CGRect(x: 300, y: 250, width: 200, height: 40), in: window))
    #expect(crop.element == CGRect(x: 200, y: 200, width: 200, height: 40))
    #expect(crop.square == CGRect(x: 170, y: 90, width: 260, height: 260))
  }

  @Test func `never zooms on a tiny one until it is all blur`() throws {
    let crop = try #require(ElementCrop(around: CGRect(x: 700, y: 450, width: 10, height: 10), in: window))
    #expect(crop.square.width == 130)
  }

  @Test func `shows the part of a long one that was on screen`() throws {
    let crop = try #require(ElementCrop(around: CGRect(x: 100, y: -2000, width: 1200, height: 2850), in: window))
    #expect(crop.element == CGRect(x: 0, y: 0, width: 1200, height: 800))
  }

  @Test func `is not there for one that scrolled away`() {
    #expect(ElementCrop(around: CGRect(x: 300, y: 2000, width: 200, height: 40), in: window) == nil)
  }
}

@MainActor
@Suite struct TheHistory {
  private let recordings = Recordings()

  @Test func `opens on the last recording, with the older ones under it`() async throws {
    try recordings.write(started(), said("old", at: 0), ended, id: "20261226-100000000")
    try recordings.write(started(), said("new", at: 0), ended, id: "20261227-100000000")
    try recordings.write("not a line", id: "20261225-100000000")

    let transcripts = Transcripts(folder: RecordingsFolder(url: recordings.folder), reader: recordings.reader)
    let following = Task { try await transcripts.follow(Recorder()) }
    defer { following.cancel() }
    while !transcripts.isLoaded {
      try await Task.sleep(for: .milliseconds(10))
    }

    #expect(transcripts.all.map(\.id) == ["20261227-100000000", "20261226-100000000", "20261225-100000000"])
    #expect(transcripts.selection == "20261227-100000000")
    #expect(transcripts.all.last?.content == .unreadable("SyntaxError: JSON Parse error: Unexpected identifier \"not\""))
  }
}
