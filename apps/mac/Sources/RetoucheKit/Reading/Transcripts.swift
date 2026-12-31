import Foundation
import Observation

/// The recordings still on this Mac, each as an agent sees it, the last one first.
@MainActor
@Observable
public final class Transcripts {
  public struct Transcript: Equatable, Identifiable, Sendable {
    public enum Content: Equatable, Sendable {
      case seen(AgentView)
      case unreadable(String)
    }

    public let id: String
    public let startedAt: Date
    public let content: Content

    public var isLive: Bool {
      if case .seen(let view) = content { view.isLive } else { false }
    }
  }

  public private(set) var all: [Transcript] = []
  /// Whether `all` holds everything there is.
  public private(set) var isLoaded = false
  public var selection: String?

  @ObservationIgnored private let folder: RecordingsFolder
  @ObservationIgnored private let reader: AgentReader

  public init(folder: RecordingsFolder = RecordingsFolder(), reader: AgentReader) {
    self.folder = folder
    self.reader = reader
  }

  public var selected: Transcript? {
    all.first { $0.id == selection }
  }

  public func picture(_ name: String, of transcript: String) -> URL {
    folder.url.appending(components: transcript, name)
  }

  /// Reads what is there, then what `recorder` adds, until cancelled.
  public func follow(_ recorder: Recorder) async throws {
    for recording in try folder.recordings() {
      await read(recording)
    }
    isLoaded = true
    var live: String?
    // Its last words come after `recording` is gone: it is read once more when all is written.
    for await written in Observations({ Written(in: recorder) }) {
      live = written.recording ?? live
      if let live {
        await read(live)
      }
      if !written.isWriting {
        live = nil
      }
    }
  }

  public func moveToTrash(_ transcript: Transcript) throws {
    try folder.moveToTrash(transcript.id)
    all.removeAll { $0.id == transcript.id }
    if selection == transcript.id {
      selection = all.first { $0.id < transcript.id }?.id ?? all.last?.id
    }
  }

  private func read(_ recording: String) async {
    guard let startedAt = RecordingsFolder.startDate(of: recording), let content = await content(of: recording) else {
      return
    }
    show(Transcript(id: recording, startedAt: startedAt, content: content))
  }

  /// Nil until something is written.
  private func content(of recording: String) async -> Transcript.Content? {
    do {
      return try await reader.view(of: folder.url.appending(path: recording)).map(Transcript.Content.seen)
    } catch let error as AgentReader.Unreadable {
      return .unreadable(error.reason)
    } catch {
      return .unreadable(error.localizedDescription)
    }
  }

  private func show(_ transcript: Transcript) {
    if let index = all.firstIndex(where: { $0.id == transcript.id }) {
      if all[index] != transcript {
        all[index] = transcript
      }
      return
    }
    all.append(transcript)
    all.sort { $0.id > $1.id }
    if selection == nil || transcript.isLive {
      selection = transcript.id
    }
  }
}

private struct Written: Equatable, Sendable {
  let recording: String?
  let lines: Int
  let isWriting: Bool

  @MainActor
  init(in recorder: Recorder) {
    recording = recorder.recording?.id
    lines = recorder.recording?.linesWritten ?? 0
    isWriting = recorder.isWriting
  }
}
