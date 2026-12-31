import CoreMedia
import Foundation
import Speech

extension Utterance {
  /// Nil when `text` holds no word.
  init?(_ text: AttributedString) {
    var words: [Word] = []
    var endMs = 0
    for run in text.runs {
      guard let range = run.audioTimeRange else { continue }
      let pieces = text.characters[run.range].split(whereSeparator: \.isWhitespace).map { String($0) }
      for piece in pieces {
        words.append(Word(text: piece, atMs: range.start.milliseconds))
      }
      endMs = max(endMs, range.end.milliseconds)
    }
    self.init(words, endMs: endMs)
  }

  /// Nil when `pieces` hold no word. A comma or a period on its own joins the word before it.
  init?(_ pieces: [Word], endMs: Int) {
    var words: [Word] = []
    for piece in pieces {
      if !isPunctuation(piece.text) {
        words.append(piece)
      } else if let last = words.popLast() {
        words.append(Word(text: last.text + piece.text, atMs: last.atMs))
      }
    }
    guard let first = words.first else { return nil }
    self.init(startMs: first.atMs, endMs: endMs, words: words)
  }
}

private func isPunctuation(_ piece: String) -> Bool {
  piece.allSatisfy { $0.isPunctuation || $0.isSymbol }
}

extension CMTime {
  var milliseconds: Int { Int((seconds * 1000).rounded()) }
}
