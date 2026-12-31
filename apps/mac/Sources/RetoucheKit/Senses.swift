import AVFAudio
import AppKit

/// What a recording hears and sees. The tests bring a voice and a screen of their own.
struct Senses {
  let audio: AudioPieces
  let clicks: AsyncStream<Void>
  let releases: AsyncStream<MouseRelease>
  let inFront: @MainActor () async -> InFront?
  let clipboard: Clipboard
  let underPointer: @MainActor () async -> Sighting?
  let pictures: @Sendable (_ window: CGRect, _ showingRetouche: Bool) async -> ScreenPictures?
  /// Ends `audio`, `clicks` and `releases`. What came before is still there to read.
  let close: @MainActor () -> Void
}

extension Senses {
  /// Opens this Mac's microphone, and hears in `format`.
  @MainActor
  static func ofThisMac(hearingIn format: AVAudioFormat, clock: RecordingClock) throws -> Senses {
    let microphone = Microphone(format: format, clock: clock)
    let mouse = Mouse()
    let reader = ElementReader()
    let ownReader = OwnReader()
    try microphone.open()
    return Senses(
      audio: microphone.audio,
      clicks: mouse.clicks,
      releases: mouse.releases,
      inFront: {
        // Opening Retouche puts it in front: what the person works in is behind it.
        guard let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != getpid() else { return nil }
        return await reader.inFront(PointedApp(app), pid: app.processIdentifier)
      },
      clipboard: Clipboard(),
      underPointer: {
        guard let window = WindowUnderPointer.current(), let point = CGEvent(source: nil)?.location else { return nil }
        return window.isOfRetouche
          ? ownReader.sighting(at: point, in: window) : await reader.sighting(at: point, in: window)
      },
      pictures: { await screenPictures(ofWindow: $0, showingRetouche: $1) },
      close: {
        microphone.close()
        mouse.close()
      })
  }
}
