import Testing

@testable import RetoucheKit

@MainActor
@Suite struct WatchingClicks {
  @Test func `ends when a recording is stopped, and again when it is over`() async {
    let mouse = watchedThenClosedTwice()
    for await _ in mouse.clicks {}
    for await _ in mouse.releases {}
  }

  /// The mouse is gone when this returns, with what it held.
  private func watchedThenClosedTwice() -> (clicks: AsyncStream<Void>, releases: AsyncStream<MouseRelease>) {
    let mouse = Mouse()
    mouse.close()
    mouse.close()
    return (mouse.clicks, mouse.releases)
  }
}

@Suite struct WhatCanSelect {
  private func release(
    travel: Double = 0, clicks: Int = 1, isExtending: Bool = false, hasMovedWindow: Bool = false
  ) -> MouseRelease {
    MouseRelease(travel: travel, clickCount: clicks, isExtending: isExtending, hasMovedWindow: hasMovedWindow)
  }

  @Test func `is a drag, a double click, or a click with Shift`() {
    #expect(release(travel: 40).canHaveSelected)
    #expect(release(clicks: 2).canHaveSelected)
    #expect(release(isExtending: true).canHaveSelected)
  }

  @Test func `is neither a plain click nor a window being moved`() {
    #expect(!release(travel: 2).canHaveSelected)
    #expect(!release(travel: 300, hasMovedWindow: true).canHaveSelected)
  }
}
