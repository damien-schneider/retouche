/// Turns what is seen under the pointer into the moments worth keeping.
struct PointerTrail {
  /// How long the pointer rests on an element before it counts as pointing at it.
  static let dwellMs = 350

  private struct Visit {
    let sighting: Sighting
    let sinceMs: Int
    var moment: String?
  }

  private var visit: Visit?
  private var moments = 0

  /// Call it on every look at the screen: a rest is told from the time between two of them.
  mutating func saw(_ sighting: Sighting?, atMs: Int) -> [RecordingEvent] {
    guard let visit, visit.sighting.visit == sighting?.visit else {
      let left = leave(atMs: atMs)
      visit = sighting.map { Visit(sighting: $0, sinceMs: atMs) }
      return left
    }
    let isResting = atMs - visit.sinceMs >= Self.dwellMs
    return isResting ? open() : []
  }

  /// A click is meant, however short the visit.
  mutating func clicked(atMs: Int) -> [RecordingEvent] {
    let opened = open()
    guard let moment = visit?.moment else { return [] }
    return opened + [.clicked(moment: moment, atMs: atMs)]
  }

  mutating func leave(atMs: Int) -> [RecordingEvent] {
    defer { visit = nil }
    guard let moment = visit?.moment else { return [] }
    return [.left(moment: moment, atMs: atMs)]
  }

  /// Starts the moment of this visit, unless it has.
  private mutating func open() -> [RecordingEvent] {
    guard let visit, visit.moment == nil else { return [] }
    moments += 1
    let id = "m\(moments)"
    self.visit?.moment = id
    let seen = visit.sighting
    return [
      .pointed(
        Moment(
          id: id, atMs: visit.sinceMs, pointer: seen.pointer, place: seen.place, element: seen.element,
          inside: seen.inside))
    ]
  }
}
