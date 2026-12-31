import Testing

@testable import RetoucheKit

struct ReadingTheCaptions {
  private func said(_ text: String) -> Heard {
    let words = text.split(separator: " ").map { Utterance.Word(text: String($0), atMs: 0) }
    return .said(Utterance(startMs: 0, endMs: 0, words: words))
  }

  private func shown(_ captions: Captions) -> [String] {
    captions.lines.map { $0.words.map(\.text).joined(separator: " ") }
  }

  @Test func `the sentence under way sits below the one before it`() {
    var captions = Captions()
    captions.hear(said("Make this button bigger."))
    captions.hear(said("Remove that picture."))
    captions.hear(.speaking("And this price"))

    #expect(shown(captions) == ["Remove that picture.", "And this price"])
  }

  @Test func `a long sentence goes on below, and its end stays in view`() {
    var captions = Captions()
    captions.hear(
      .speaking("I would like this button to be bigger than the other one and to sit on the left of the menu"))

    #expect(shown(captions) == ["the other one and to sit on the left of", "the menu"])
  }

  @Test func `a word heard better later is corrected where it stands`() throws {
    var captions = Captions()
    captions.hear(.speaking("Make this read"))
    let before = try #require(captions.lines.first)
    captions.hear(said("Make this red."))
    let after = try #require(captions.lines.first)

    #expect(shown(captions) == ["Make this red."])
    #expect(after.id == before.id)
    #expect(after.words.map(\.id) == before.words.map(\.id))
  }

  @Test func `words that come together appear one after the other`() {
    var captions = Captions()
    captions.hear(.speaking("Make this"))
    captions.hear(.speaking("Make this button much bigger"))

    #expect(captions.lines.first?.words.suffix(3).map(\.arrival) == [0, 1, 2])
  }

  @Test func `a noise that came to no words goes away`() {
    var captions = Captions()
    captions.hear(said("Remove that picture."))
    captions.hear(.speaking("Hum"))
    captions.hear(.quiet)

    #expect(shown(captions) == ["Remove that picture."])
  }
}
