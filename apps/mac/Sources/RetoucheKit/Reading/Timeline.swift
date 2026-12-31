/// One line of a recording told in the order it happened.
public struct TimelineRow: Equatable, Identifiable, Sendable {
  public enum Content: Equatable, Sendable {
    /// Everything after it happened there, until the next one.
    case place(Place)
    case passage(Passage)
    case selection(Selection)
  }

  public let id: String
  public let content: Content
}

/// A sentence with what it points at, or what was pointed at in a row without a word.
public struct Passage: Equatable, Sendable {
  public let atMs: Int
  public fileprivate(set) var pointed: [SeenMoment]
  public let said: SeenSentence?
}

extension AgentView {
  public var timeline: [TimelineRow] {
    let sentences = answers.flatMap(\.sentences)
    let moments = Dictionary(answers.flatMap(\.moments).map { ($0.pointed.id, $0) }) { first, _ in first }
    let named = Set(sentences.flatMap(\.runs).compactMap(\.momentId))
    let said = sentences.map { Passage($0, pointingAt: moments) }
    let wordless = moments.values.filter { !named.contains($0.pointed.id) }.map(Passage.init)

    let told = (said + wordless).map(Told.init) + answers.flatMap(\.selections).map(Told.init)

    var timeline = Timeline()
    for next in told.sorted(by: { $0.atMs < $1.atMs }) {
      timeline.add(next)
    }
    return timeline.rows
  }
}

extension Passage {
  fileprivate init(_ sentence: SeenSentence, pointingAt moments: [String: SeenMoment]) {
    var seen: Set<String> = []
    let ids = sentence.runs.compactMap(\.momentId).filter { seen.insert($0).inserted }
    self.init(atMs: sentence.atMs, pointed: ids.compactMap { moments[$0] }, said: sentence)
  }

  fileprivate init(_ moment: SeenMoment) {
    self.init(atMs: moment.pointed.atMs, pointed: [moment], said: nil)
  }

  fileprivate var place: Place? {
    pointed.first?.pointed.place ?? said?.place
  }

  fileprivate var id: String {
    said == nil ? pointed.map(\.pointed.id).first ?? "" : "said-\(atMs)"
  }
}

/// Something to tell, before it is known whether its place has to be named.
private struct Told {
  let atMs: Int
  let id: String
  let place: Place?
  let content: TimelineRow.Content

  init(_ passage: Passage) {
    atMs = passage.atMs
    id = passage.id
    place = passage.place
    content = .passage(passage)
  }

  init(_ selection: Selection) {
    atMs = selection.atMs
    id = selection.id
    place = selection.place
    content = .selection(selection)
  }
}

private struct Timeline {
  private(set) var rows: [TimelineRow] = []
  private var place: Place?

  mutating func add(_ told: Told) {
    if let next = told.place, next != place {
      place = next
      rows.append(TimelineRow(id: "place-\(told.id)", content: .place(next)))
    } else if case .passage(let passage) = told.content, passage.said == nil,
      case .passage(var last) = rows.last?.content, last.said == nil
    {
      last.pointed += passage.pointed
      rows[rows.count - 1] = TimelineRow(id: last.id, content: .passage(last))
      return
    }
    rows.append(TimelineRow(id: told.id, content: told.content))
  }
}
