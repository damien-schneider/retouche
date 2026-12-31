import AVFAudio
import Observation

/// One recording, from its first event to its last: what is pointed at, clicked and said, written as it comes.
@MainActor
@Observable
public final class ActiveRecording {
  private static let lookEvery: Duration = .milliseconds(50)
  private static let lookAtFocusEvery: Duration = .milliseconds(500)
  /// Forgotten, it would go on hearing the room.
  private static let stopsAfterSilenceMs = 30 * 60 * 1000
  /// Long enough to read them, short enough to give the screen back.
  private static let captionsStayMs = 4000

  private enum Note: Sendable {
    case event(RecordingEvent)
    case picture(PictureShelf.Held)
  }

  public private(set) var pointed: Sighting?
  public private(set) var captions = Captions()
  public private(set) var seconds = 0
  /// Goes up each time there is more to read in its file.
  public private(set) var linesWritten = 0

  /// The name of its folder.
  public var id: String { file.folder.lastPathComponent }

  @ObservationIgnored private let clock: RecordingClock
  @ObservationIgnored private let file: RecordingFile
  @ObservationIgnored private let language: String?
  @ObservationIgnored private let listener: any Listener
  @ObservationIgnored private let senses: Senses
  @ObservationIgnored private let servers = DevServers()
  @ObservationIgnored private let notes = AsyncStream<Note>.makeStream()
  @ObservationIgnored private var shelf = PictureShelf()
  @ObservationIgnored private var trail = PointerTrail()
  @ObservationIgnored private var selections = SelectionTrail()
  @ObservationIgnored private var focused: Place?
  @ObservationIgnored private var isSpeaking = false
  @ObservationIgnored private var lastHeardMs = 0

  /// `language` is nil when the listener finds it by itself.
  init(
    listener: any Listener, language: String?, folder: RecordingsFolder,
    senses: @MainActor (AVAudioFormat, RecordingClock) throws -> Senses = Senses.ofThisMac
  ) throws {
    self.language = language
    self.listener = listener
    clock = RecordingClock()
    self.senses = try senses(listener.format, clock)
    file = try folder.makeRecording(startedAt: clock.startedAt)
  }

  /// Returns once stopped and written whole.
  func run() async throws {
    note(.started(at: clock.startedAt, language: language, pid: getpid()))
    async let written: Void = writeNotes()
    let focus = Task { await watchFocus() }
    let pointing = Task { await watchPointer() }
    let clicking = Task { await watchClicks() }
    let selecting = Task { await watchSelecting() }
    let listening = await listenToTheEnd()
    // A recording that ended by itself still has them open.
    senses.close()
    await clicking.value
    await selecting.value
    focus.cancel()
    pointing.cancel()
    pointed = nil
    note(trail.leave(atMs: clock.nowMs) + [.ended(atMs: clock.nowMs)])
    notes.continuation.finish()
    try await written
    try listening.get()
  }

  /// What was said is still turned into words after it: `run` returns then.
  func stop() {
    senses.close()
  }

  // MARK: Hearing

  private func listenToTheEnd() async -> Result<Void, any Error> {
    do {
      try await listener.listen(to: senses.audio) { await self.hear($0) }
      return .success(())
    } catch {
      return .failure(error)
    }
  }

  private func hear(_ heard: Heard) {
    lastHeardMs = clock.nowMs
    captions.hear(heard)
    switch heard {
    case .speaking:
      if !isSpeaking {
        note(.speaking(atMs: lastHeardMs))
      }
      isSpeaking = true
    case .said(let utterance):
      isSpeaking = false
      // Before the words: whoever reads them finds the pictures there.
      for held in shelf.take(saidFrom: utterance.startMs) {
        notes.continuation.yield(.picture(held))
      }
      note(.said(utterance))
    case .quiet:
      isSpeaking = false
      note(.quiet(atMs: lastHeardMs))
    }
  }

  private func clearOldCaptions() {
    let areOld = clock.nowMs - lastHeardMs > Self.captionsStayMs
    if areOld, !captions.lines.isEmpty {
      captions = Captions()
    }
  }

  // MARK: Focus

  private func watchFocus() async {
    while !Task.isCancelled {
      await lookAtFocus()
      try? await Task.sleep(for: Self.lookAtFocusEvery)
    }
  }

  private func lookAtFocus() async {
    let atMs = clock.nowMs
    let hasNewCopy = senses.clipboard.hasNewCopy()
    guard let front = await senses.inFront(), !Task.isCancelled else { return }
    if front.place != focused {
      focused = front.place
      note(.focused(front.place, atMs: atMs))
    }
    note(
      selections.saw(
        front.selected, in: front.place, atMs: atMs, newCopy: { hasNewCopy ? senses.clipboard.text : nil }))
  }

  // MARK: Selecting

  /// Most apps tell what is selected at each look at the focus. The others are asked once the mouse has let go.
  private func watchSelecting() async {
    for await release in senses.releases {
      let atMs = clock.nowMs
      guard let front = await senses.inFront(), front.selected == .hidden else { continue }
      let copied = release.canHaveSelected ? await senses.clipboard.copySelection() : nil
      note(selections.copied(copied, in: front.place, atMs: atMs))
    }
  }

  // MARK: Pointing

  private func watchPointer() async {
    while !Task.isCancelled {
      await lookUnderPointer()
      clearOldCaptions()
      stopIfLeftAlone()
      try? await Task.sleep(for: Self.lookEvery)
    }
  }

  private func lookUnderPointer() async {
    let atMs = clock.nowMs
    let seen = await senses.underPointer()
    guard !Task.isCancelled else { return }
    if pointed != seen {
      pointed = seen
    }
    if seconds != atMs / 1000 {
      seconds = atMs / 1000
    }
    note(trail.saw(seen, atMs: atMs))
  }

  private func watchClicks() async {
    for await _ in senses.clicks {
      note(trail.clicked(atMs: clock.nowMs))
    }
  }

  /// Asleep, the Mac stops the clock the words are timed on.
  private func stopIfLeftAlone() {
    let isForgotten = clock.nowMs - lastHeardMs > Self.stopsAfterSilenceMs
    if isForgotten || clock.hasSlept {
      stop()
    }
  }

  // MARK: Writing

  private func note(_ events: [RecordingEvent]) {
    events.forEach(note)
  }

  private func note(_ event: RecordingEvent) {
    switch event {
    case .pointed(let moment):
      holdPicture(of: moment.id)
    case .left(let moment, let atMs):
      shelf.left(moment, atMs: atMs)
    default:
      break
    }
    notes.continuation.yield(.event(event))
  }

  private func holdPicture(of moment: String) {
    guard let pointed else { return }
    if !isSpeaking {
      shelf.dropOld(atMs: clock.nowMs)
    }
    shelf.hold(Task { [senses] in await senses.pictures(pointed.windowFrame, pointed.isOfRetouche) }, of: moment)
  }

  private func writeNotes() async throws {
    do {
      for await note in notes.stream {
        try await write(note)
        linesWritten += 1
      }
    } catch {
      stop()
      throw error
    }
  }

  private func write(_ note: Note) async throws {
    switch note {
    case .event(.pointed(var moment)):
      moment.place = await withProject(moment.place)
      try await file.add(.pointed(moment))
    case .event(.focused(let place, let atMs)):
      try await file.add(.focused(withProject(place), atMs: atMs))
    case .event(.selected(var selection)):
      selection.place = await withProject(selection.place)
      try await file.add(.selected(selection))
    case .event(let event):
      try await file.add(event)
    case .picture(let held):
      if let pictures = await held.pictures.value {
        try await file.add(pictures, of: held.moment)
      }
    }
  }

  private func withProject(_ place: Place) async -> Place {
    var place = place
    if let page = place.page {
      place.page?.folder = await servers.folder(serving: page)
    }
    return place
  }
}

extension ActiveRecording: Equatable {
  nonisolated public static func == (one: ActiveRecording, other: ActiveRecording) -> Bool {
    one === other
  }
}
