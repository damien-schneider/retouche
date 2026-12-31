/// Turns what is selected at each look into the selections worth keeping.
struct SelectionTrail {
  private struct Candidate: Equatable {
    let text: String
    let app: PointedApp
    let code: CodeLines?
  }

  private var current: Candidate?
  private var growing: (selected: Candidate, sinceMs: Int)?
  private var lastApp: PointedApp?
  private var selections = 0

  /// Call it on every look: a selection counts once two in a row find it the same. Until then it may be growing.
  ///
  /// `newCopy` is read only in an app that hides its selection. The others told it already, and what they copy
  /// besides, as a password from the button beside it, was never selected.
  mutating func saw(
    _ selected: SelectedText, in place: Place, atMs: Int, newCopy: () -> CopiedText? = { nil }
  ) -> [RecordingEvent] {
    // Copied before a switch, it comes from the app before.
    let hasStayed = lastApp == place.app
    lastApp = place.app
    switch selected {
    case .hidden:
      return hasStayed ? newCopy().map { keep($0, in: place, atMs: atMs) } ?? [] : []
    case .nothing:
      return clear(in: place.app, atMs: atMs)
    case .text(let text):
      let candidate = Candidate(text: text, app: place.app, code: nil)
      guard candidate != current else {
        growing = nil
        return []
      }
      guard let growing, growing.selected == candidate else {
        growing = (candidate, atMs)
        return []
      }
      return keep(CopiedText(text: text, code: nil), in: place, atMs: growing.sinceMs)
    }
  }

  /// A copy is only made once the mouse has let go: what it finds is whole.
  mutating func copied(_ copy: CopiedText?, in place: Place, atMs: Int) -> [RecordingEvent] {
    guard let copy else { return clear(in: place.app, atMs: atMs) }
    return keep(copy, in: place, atMs: atMs)
  }

  private mutating func keep(_ copy: CopiedText, in place: Place, atMs: Int) -> [RecordingEvent] {
    growing = nil
    let candidate = Candidate(text: copy.text, app: place.app, code: copy.code)
    guard candidate != current else { return [] }
    current = candidate
    selections += 1
    return [.selected(Selection(id: "s\(selections)", atMs: atMs, text: copy.text, place: place, code: copy.code))]
  }

  /// Another app says nothing about this one: its selection is still on screen.
  private mutating func clear(in app: PointedApp, atMs: Int) -> [RecordingEvent] {
    growing = nil
    guard current?.app == app else { return [] }
    current = nil
    return [.deselected(atMs: atMs)]
  }
}
