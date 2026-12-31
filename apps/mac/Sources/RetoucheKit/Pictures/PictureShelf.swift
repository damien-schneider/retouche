/// Holds the pictures of each moment until something is said about it. The others never reach the disk.
struct PictureShelf {
  struct Held {
    let moment: String
    let pictures: Task<ScreenPictures?, Never>
    var leftMs: Int?
  }

  /// People point just before they say it.
  private static let pointedBeforeMs = 2000
  /// Words show up a while after they are said.
  private static let heardWithinMs = 10_000

  private var held: [Held] = []

  mutating func hold(_ pictures: Task<ScreenPictures?, Never>, of moment: String) {
    held.append(Held(moment: moment, pictures: pictures))
  }

  mutating func left(_ moment: String, atMs: Int) {
    for index in held.indices where held[index].moment == moment {
      held[index].leftMs = atMs
    }
  }

  /// Takes the pictures of what was pointed at around an utterance that starts at `startMs`.
  mutating func take(saidFrom startMs: Int) -> [Held] {
    let taken = held.filter { $0.wasPointed(after: startMs - Self.pointedBeforeMs) }
    held = []
    return taken
  }

  /// Call it while nobody talks: a sentence under way can still be about an old one.
  mutating func dropOld(atMs: Int) {
    held.removeAll { !$0.wasPointed(after: atMs - Self.heardWithinMs) }
  }
}

extension PictureShelf.Held {
  fileprivate func wasPointed(after ms: Int) -> Bool {
    leftMs.map { $0 >= ms } ?? true
  }
}
