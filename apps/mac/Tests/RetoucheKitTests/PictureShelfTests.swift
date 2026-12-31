import Foundation
import Testing

@testable import RetoucheKit

@Suite struct PicturesKept {
  private var shelf = PictureShelf()

  private mutating func hold(_ moment: String, leftMs: Int? = nil) {
    shelf.hold(Task { nil }, of: moment)
    if let leftMs {
      shelf.left(moment, atMs: leftMs)
    }
  }

  @Test mutating func `those of what was pointed at around the words, and only once`() {
    hold("long before", leftMs: 1000)
    hold("just before", leftMs: 3500)
    hold("now")

    #expect(shelf.take(saidFrom: 5000).map(\.moment) == ["just before", "now"])
    #expect(shelf.take(saidFrom: 5000).isEmpty)
  }

  @Test mutating func `none of what nobody said a word about`() {
    hold("old", leftMs: 1000)
    hold("recent", leftMs: 9000)
    shelf.dropOld(atMs: 12_000)

    #expect(shelf.take(saidFrom: 0).map(\.moment) == ["recent"])
  }
}
