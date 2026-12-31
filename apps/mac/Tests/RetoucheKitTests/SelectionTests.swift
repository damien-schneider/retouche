import AppKit
import Testing

@testable import RetoucheKit

private final class FakeNode: SelectableNode {
  let role: String
  let name: String? = nil
  let value: String? = nil
  let domID: String? = nil
  let classes: [String]
  let frame = CGRect.zero
  let url: URL? = nil
  let children: [FakeNode] = []
  let parent: FakeNode?
  let selectedText: SelectedText
  let selectedTextInPage: SelectedText

  init(
    _ role: String, classes: [String] = [], selected: SelectedText = .nothing, inPage: SelectedText = .nothing,
    parent: FakeNode? = nil
  ) {
    self.role = role
    self.classes = classes
    self.parent = parent
    selectedText = selected
    selectedTextInPage = inPage
  }
}

@Suite struct WhatIsSelected {
  @Test func `is what the element with the keyboard says, in a terminal or an editor`() {
    #expect(selectedText(around: FakeNode("AXTextArea", selected: .text("error"))) == .text("error"))
  }

  @Test func `is found in the page while the keyboard is in an empty composer`() {
    let page = FakeNode("AXWebArea", inPage: .text("an answer"))
    #expect(selectedText(around: FakeNode("AXTextArea", parent: page)) == .text("an answer"))
  }

  @Test(arguments: ["AXTextField", "AXSecureTextField", "AXSearchField", "AXComboBox"])
  func `is never what a field of one line holds, even in a page`(role: String) {
    let page = FakeNode("AXWebArea", inPage: .text("hunter2"))
    #expect(selectedText(around: FakeNode(role, selected: .text("hunter2"), parent: page)) == .nothing)
  }

  @Test func `is hidden in an app that can't tell, and in a terminal drawn in a page`() {
    let page = FakeNode("AXWebArea")
    #expect(selectedText(around: FakeNode("AXWindow", selected: .hidden)) == .hidden)
    #expect(
      selectedText(around: FakeNode("AXTextArea", classes: ["xterm-helper-textarea"], parent: page)) == .hidden)
  }

  @Test func `is nothing when blank, and cut when endless`() {
    #expect(SelectedText(" \n") == .nothing)
    #expect(SelectedText(nil) == .nothing)
    #expect(SelectedText(String(repeating: "a", count: 5000)) == .text(String(repeating: "a", count: 4000) + "…"))
  }
}

private func place(_ app: String, window: String? = nil) -> Place {
  Place(app: PointedApp(name: app, path: nil), window: window, page: nil)
}

private func outline(_ events: [RecordingEvent]) -> [String] {
  events.map { event in
    switch event {
    case .selected(let selection): "\(selection.id) \(selection.text) at \(selection.atMs)"
    case .deselected(let atMs): "gone at \(atMs)"
    default: "\(event)"
    }
  }
}

@Suite struct SelectionsKept {
  private var trail = SelectionTrail()

  @Test mutating func `start once they stop growing, from when they were first whole`() {
    #expect(trail.saw(.text("err"), in: place("Terminal"), atMs: 0).isEmpty)
    #expect(trail.saw(.text("error"), in: place("Terminal"), atMs: 500).isEmpty)
    #expect(outline(trail.saw(.text("error"), in: place("Terminal"), atMs: 1000)) == ["s1 error at 500"])
  }

  @Test mutating func `are told once, even when the title of their window changes`() {
    keep("error", in: "Terminal")
    #expect(trail.saw(.text("error"), in: place("Terminal", window: "bun test"), atMs: 2000).isEmpty)
    #expect(trail.saw(.text("error"), in: place("Terminal", window: "zsh"), atMs: 2500).isEmpty)
  }

  @Test mutating func `outlast a switch to another app, and end when cleared in their own`() {
    keep("error", in: "Terminal")
    #expect(trail.saw(.nothing, in: place("Dia"), atMs: 2000).isEmpty)
    #expect(trail.saw(.hidden, in: place("Zed"), atMs: 2500).isEmpty)
    #expect(outline(trail.saw(.nothing, in: place("Terminal"), atMs: 3000)) == ["gone at 3000"])
    #expect(trail.saw(.nothing, in: place("Terminal"), atMs: 3500).isEmpty)
  }

  @Test mutating func `start at once from a copy, and end with a click that selects nothing`() {
    let copy = CopiedText(text: "let a", code: nil)
    #expect(outline(trail.copied(copy, in: place("Zed"), atMs: 100)) == ["s1 let a at 100"])
    #expect(trail.saw(.hidden, in: place("Zed"), atMs: 500).isEmpty)
    #expect(outline(trail.copied(nil, in: place("Zed"), atMs: 900)) == ["gone at 900"])
  }

  @Test mutating func `come from what is copied by hand, only in an app that hides them`() {
    let copy = { CopiedText(text: "let a", code: nil) as CopiedText? }
    _ = trail.saw(.nothing, in: place("Dia"), atMs: 0)
    #expect(trail.saw(.nothing, in: place("Dia"), atMs: 500, newCopy: copy).isEmpty)
    // Copied in Dia, just before the switch.
    #expect(trail.saw(.hidden, in: place("Zed"), atMs: 1000, newCopy: copy).isEmpty)
    #expect(outline(trail.saw(.hidden, in: place("Zed"), atMs: 1500, newCopy: copy)) == ["s1 let a at 1500"])
    #expect(trail.saw(.hidden, in: place("Zed"), atMs: 2000, newCopy: copy).isEmpty)
  }

  private mutating func keep(_ text: String, in app: String) {
    _ = trail.saw(.text(text), in: place(app), atMs: 0)
    _ = trail.saw(.text(text), in: place(app), atMs: 500)
  }
}

/// A clipboard of its own: a test never touches what the developer copied.
@MainActor
@Suite struct ACopyOfTheSelection {
  private let clipboard = NSPasteboard(name: .init("retouche.tests.\(UUID())"))
  private let png = NSPasteboard.PasteboardType("public.png")
  private let zed = NSPasteboard.PasteboardType("zed-metadata")

  private func fill(_ items: [NSPasteboard.PasteboardType: Data]...) {
    clipboard.clearContents()
    clipboard.writeObjects(
      items.map { formats in
        let item = NSPasteboardItem()
        formats.forEach { item.setData($1, forType: $0) }
        return item
      })
  }

  private func copyInZed(_ text: String, _ metadata: String) {
    clipboard.clearContents()
    clipboard.setString(text, forType: .string)
    clipboard.setData(Data(metadata.utf8), forType: zed)
  }

  @Test func `gives the text, and leaves the clipboard as it was, images and several items included`() async {
    defer { clipboard.releaseGlobally() }
    fill([png: Data([1, 2]), .string: Data("one".utf8)], [.string: Data("two".utf8)])

    let copied = await Clipboard(clipboard) { fill([.string: Data("error".utf8)]) }.copySelection()

    #expect(copied == CopiedText(text: "error", code: nil))
    #expect(clipboard.pasteboardItems?.map { $0.string(forType: .string) } == ["one", "two"])
    #expect(clipboard.pasteboardItems?.first?.data(forType: png) == Data([1, 2]))
  }

  @Test func `waits for an app that answers late`() async {
    defer { clipboard.releaseGlobally() }
    let copied = await Clipboard(clipboard) {
      Task {
        try? await Task.sleep(for: .milliseconds(200))
        fill([.string: Data("late".utf8)])
      }
    }.copySelection()
    #expect(copied?.text == "late")
    #expect(clipboard.pasteboardItems?.isEmpty == true)
  }

  @Test func `never writes to the clipboard when nothing was selected`() async {
    defer { clipboard.releaseGlobally() }
    fill([.string: Data("one".utf8)])
    let before = clipboard.changeCount

    #expect(await Clipboard(clipboard) {}.copySelection() == nil)
    #expect(clipboard.changeCount == before)
  }

  @Test func `knows the file and the lines in Zed, counted from 1`() async {
    defer { clipboard.releaseGlobally() }
    let copied = await Clipboard(clipboard) {
      copyInZed(
        "return total;",
        #"[{"len":13,"is_entire_line":false,"first_line_indent":2,"file_path":"/code/cart.ts","line_range":{"start":11,"end":12}}]"#)
    }.copySelection()
    #expect(copied == CopiedText(text: "return total;", code: CodeLines(file: "/code/cart.ts", firstLine: 12, lastLine: 13)))
  }

  @Test func `is nothing when Zed copies the line of the cursor for want of a selection`() async {
    defer { clipboard.releaseGlobally() }
    let copied = await Clipboard(clipboard) {
      copyInZed("return total;\n", #"[{"len":14,"is_entire_line":true,"first_line_indent":2}]"#)
    }.copySelection()
    #expect(copied == nil)
  }

  @Test(arguments: ["ConcealedType", "TransientType", "AutoGeneratedType"])
  func `is never what a password manager copied`(mark: String) {
    defer { clipboard.releaseGlobally() }
    fill([.string: Data("hunter2".utf8), .init("org.nspasteboard.\(mark)"): Data()])
    #expect(Clipboard(clipboard) {}.text == nil)
  }

  @Test func `tells a copy made by hand, once, and never its own`() async {
    defer { clipboard.releaseGlobally() }
    fill([.string: Data("before the recording".utf8)])
    let watched = Clipboard(clipboard) { fill([.string: Data("error".utf8)]) }
    #expect(!watched.hasNewCopy())
    _ = await watched.copySelection()
    #expect(!watched.hasNewCopy())
    fill([.string: Data("by hand".utf8)])
    #expect(watched.hasNewCopy())
    #expect(!watched.hasNewCopy())
  }
}
