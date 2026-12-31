import Foundation

/// What an app answers when asked for the text selected in it.
enum SelectedText: Equatable, Sendable {
  case text(String)
  case nothing
  /// It can't tell, as Zed. Only a copy finds out.
  case hidden

  /// Enough for a long error or a whole function. An agent reads the rest in its file.
  static let maxCharacters = 4000

  init(_ text: String?) {
    guard let text, text.contains(where: { !$0.isWhitespace }) else {
      self = .nothing
      return
    }
    self = .text(text.count > Self.maxCharacters ? text.prefix(Self.maxCharacters) + "…" : text)
  }
}

/// An element that can hold selected text.
protocol SelectableNode: ScreenNode {
  var selectedText: SelectedText { get }
  /// For the root of a web page: what is selected anywhere in it.
  var selectedTextInPage: SelectedText { get }
}

/// What is selected around the element that has the keyboard.
func selectedText(around focused: some SelectableNode) -> SelectedText {
  // It holds passwords, searches and addresses, and selects them by itself when it gets the keyboard.
  if focused.isOneLineField {
    return .nothing
  }
  if focused.isWebTerminal {
    return .hidden
  }
  if case .text(let text) = focused.selectedText {
    return .text(text)
  }
  // The keyboard can be in the composer of a chat while an answer is selected above it.
  return focused.ancestry.first(where: \.isPage)?.selectedTextInPage ?? focused.selectedText
}

extension ScreenNode {
  fileprivate var isOneLineField: Bool { isField && role != "AXTextArea" }
  /// xterm.js, in VS Code and most web terminals, draws its text and says nothing of what is selected in it.
  fileprivate var isWebTerminal: Bool { classes.contains("xterm-helper-textarea") }
}
