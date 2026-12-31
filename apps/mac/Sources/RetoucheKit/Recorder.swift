import Foundation
import Observation
import os

/// Starts and stops recordings, one at a time.
@MainActor
@Observable
public final class Recorder {
  public enum Phase: Equatable {
    case idle(RecorderProblem?)
    /// The first time in a language of Apple, macOS downloads it: from 0 to 1.
    case preparing(download: Double?)
    case recording(ActiveRecording)
    /// The last words are being written.
    case stopping
  }

  public private(set) var phase = Phase.idle(nil)

  public var recording: ActiveRecording? {
    if case .recording(let recording) = phase { recording } else { nil }
  }

  @ObservationIgnored private let folder: RecordingsFolder
  @ObservationIgnored private var work: Task<Void, Never>?
  @ObservationIgnored private let log = Logger(subsystem: "dev.retouche.mac", category: "recorder")

  public init(folder: RecordingsFolder = RecordingsFolder()) {
    self.folder = folder
  }

  public func start(hearingWith hearing: Hearing) {
    guard case .idle = phase else { return }
    phase = .preparing(download: nil)
    work = Task {
      do {
        try await record(hearingWith: hearing)
        phase = .idle(nil)
      } catch {
        log.error("Recording failed: \(error)")
        phase = .idle(RecorderProblem(error))
      }
    }
  }

  /// Once what caused it is fixed.
  public func forgetProblem() {
    if case .idle = phase {
      phase = .idle(nil)
    }
  }

  public func stop() {
    guard let recording else { return }
    phase = .stopping
    recording.stop()
  }

  /// Whether words would be lost by quitting now.
  public var isWriting: Bool {
    switch phase {
    case .recording, .stopping: true
    case .idle, .preparing: false
    }
  }

  /// Stops, and returns once the last words are on the disk.
  public func finishWriting() async {
    stop()
    await work?.value
  }

  private func record(hearingWith hearing: Hearing) async throws {
    try await hearing.withListener { download in
      Task { @MainActor in self.showDownload(download) }
    } use: { listener in
      let recording = try ActiveRecording(listener: listener, language: hearing.language, folder: folder)
      phase = .recording(recording)
      try await recording.run()
    }
  }

  private func showDownload(_ download: Double) {
    guard case .preparing = phase else { return }
    phase = .preparing(download: download)
  }
}

/// Why a recording could not start, or stopped by itself.
public enum RecorderProblem: Equatable, Sendable {
  case disk
  case language
  case localModel
  case microphone
  /// Mistral ended it, for the reason it gives.
  case mistral(String)
  case mistralKeyRefused
  case mistralKeyUnreadable
  case mistralUnreachable
  case speech

  init(_ error: any Error) {
    self =
      switch error {
      case is LanguageNotInstalled: .language
      case is SpeechUnavailable: .speech
      case is MicrophoneMissing: .microphone
      case is LocalVoxtralStopped: .localModel
      case is MistralKeyUnreadable: .mistralKeyUnreadable
      case VoxtralFailure.keyRefused: .mistralKeyRefused
      case VoxtralFailure.unreachable: .mistralUnreachable
      case VoxtralFailure.stopped(let reason): .mistral(reason)
      case let error as NSError where error.domain == NSCocoaErrorDomain || error.domain == NSPOSIXErrorDomain: .disk
      case let error as NSError where error.domain.hasPrefix("com.apple.coreaudio"): .microphone
      default: .speech
      }
  }
}
