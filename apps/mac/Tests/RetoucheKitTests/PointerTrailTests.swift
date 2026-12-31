import CoreGraphics
import Testing

@testable import RetoucheKit

private func sighting(_ visit: Int, y: Double = 0) -> Sighting {
  Sighting(
    visit: visit, pointer: Point(.zero), place: Place(app: PointedApp(name: "Dia", path: nil), window: nil, page: nil),
    windowFrame: .zero,
    element: PointedElement(
      role: "button", label: "Button \(visit)", id: nil, classes: [],
      frame: Frame(CGRect(x: 0, y: y, width: 10, height: 10))),
    inside: [])
}

/// What an event is, without the element it is about.
private func outline(_ events: [RecordingEvent]) -> [String] {
  events.map { event in
    switch event {
    case .pointed(let moment): "\(moment.id) \(moment.element.label) from \(moment.atMs)"
    case .clicked(let moment, let atMs): "\(moment) clicked at \(atMs)"
    case .left(let moment, let atMs): "\(moment) left at \(atMs)"
    default: "\(event)"
    }
  }
}

@Suite struct PointerMoments {
  private var trail = PointerTrail()

  @Test mutating func `starts one when the pointer rests, counted from when it came`() {
    #expect(trail.saw(sighting(1), atMs: 100).isEmpty)
    #expect(trail.saw(sighting(1), atMs: 300).isEmpty)
    #expect(outline(trail.saw(sighting(1), atMs: 500)) == ["m1 Button 1 from 100"])
    #expect(trail.saw(sighting(1), atMs: 600).isEmpty)
    #expect(outline(trail.saw(nil, atMs: 900)) == ["m1 left at 900"])
  }

  @Test mutating func `starts none for what the pointer only crosses`() {
    #expect(trail.saw(sighting(1), atMs: 100).isEmpty)
    #expect(trail.saw(sighting(2), atMs: 300).isEmpty)
    #expect(trail.saw(sighting(3), atMs: 600).isEmpty)
  }

  @Test mutating func `goes on when the page scrolls under the pointer with its element`() {
    _ = trail.saw(sighting(1), atMs: 0)
    _ = trail.saw(sighting(1), atMs: 400)
    #expect(trail.saw(sighting(1, y: 80), atMs: 500).isEmpty)
  }

  @Test mutating func `starts one on a click, however short the visit`() {
    _ = trail.saw(sighting(1), atMs: 100)
    #expect(outline(trail.clicked(atMs: 150)) == ["m1 Button 1 from 100", "m1 clicked at 150"])
    #expect(outline(trail.saw(sighting(2), atMs: 200)) == ["m1 left at 200"])
  }

  @Test mutating func `starts none for a click on nothing`() {
    #expect(trail.clicked(atMs: 100).isEmpty)
  }
}
