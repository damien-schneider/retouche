import CoreGraphics
import Testing

@testable import RetoucheKit

private let screen = CGRect(x: 0, y: 70, width: 1500, height: 880)

@Suite struct OpeningTheBar {
  @Test func `leaves it where it is when there is room`() {
    let place = CGRect(x: 450, y: 86, width: 900, height: 600)
    #expect(place.broughtInside(screen) == place)
  }

  @Test func `moves it from the top right corner only as far as needed`() {
    let place = CGRect(x: 1400, y: 900, width: 900, height: 600)
    #expect(place.broughtInside(screen) == CGRect(x: 600, y: 350, width: 900, height: 600))
  }

  @Test func `shrinks it to a screen smaller than it`() {
    let place = CGRect(x: 100, y: 86, width: 2000, height: 1200)
    #expect(place.broughtInside(screen) == screen)
  }
}

@Suite struct CaptionsOverTheOpenBar {
  private let captions = CGRect(x: 370, y: 154, width: 760, height: 100)

  @Test func `stay where they rest beside it`() {
    let bar = CGRect(x: 0, y: 500, width: 900, height: 400)
    #expect(captions.raised(clearOf: bar, under: 950) == captions)
  }

  @Test func `go right above it when it covers them`() {
    let bar = CGRect(x: 450, y: 86, width: 900, height: 600)
    #expect(captions.raised(clearOf: bar, under: 950)?.minY == 686)
  }

  @Test func `go away when it leaves no room above`() {
    let bar = CGRect(x: 450, y: 86, width: 900, height: 800)
    #expect(captions.raised(clearOf: bar, under: 950) == nil)
  }
}
