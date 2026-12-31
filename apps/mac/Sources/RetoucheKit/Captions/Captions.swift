/// The last words said, in the two lines a person reads at a glance: the one under way, and the one before it.
///
/// A line is cut by its length and never reflows, so a word stays where it was first read.
public struct Captions: Equatable, Sendable {
  public struct Word: Equatable, Identifiable, Sendable {
    /// Its place in the sentence: a word corrected later keeps it.
    public let id: Int
    public let text: String
    /// Its place among the words heard at the same instant. The transcriber gives several at once.
    public let arrival: Int
  }

  public struct Line: Equatable, Identifiable, Sendable {
    public struct ID: Hashable, Sendable {
      let sentence: Int
      let row: Int
    }

    public let id: ID
    public let words: [Word]
  }

  private static let maxLines = 2

  public private(set) var lines: [Line] = []
  private var sentence = 0
  private var wordsShown = 0

  mutating func hear(_ heard: Heard) {
    switch heard {
    case .speaking(let text):
      show(text.split(whereSeparator: \.isWhitespace).map { String($0) })
    case .said(let utterance):
      show(utterance.words.map(\.text))
      sentence += 1
      wordsShown = 0
    case .quiet:
      show([])
    }
  }

  private mutating func show(_ texts: [String]) {
    let words = texts.enumerated().map { place, text in
      Word(id: place, text: text, arrival: max(0, place - wordsShown))
    }
    let before = lines.filter { $0.id.sentence != sentence }
    let current = rows(of: words).enumerated().map { row, words in
      Line(id: Line.ID(sentence: sentence, row: row), words: words)
    }
    lines = (before + current).suffix(Self.maxLines)
    wordsShown = texts.count
  }
}

/// What subtitles keep to, for a line to be read without moving the head.
private let maxLineCharacters = 42

private func rows(of words: [Captions.Word]) -> [[Captions.Word]] {
  var rows: [[Captions.Word]] = []
  var length = 0
  for word in words {
    let lengthened = length + 1 + word.text.count
    if let last = rows.indices.last, lengthened <= maxLineCharacters {
      rows[last].append(word)
      length = lengthened
    } else {
      rows.append([word])
      length = word.text.count
    }
  }
  return rows
}
