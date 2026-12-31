import AppKit
import RetoucheKit
import os

final class AppDelegate: NSObject, NSApplicationDelegate {
  let recorder: Recorder
  let controls: Controls
  private var overlay: Overlay?

  override init() {
    recorder = Recorder()
    controls = Controls(recorder: recorder)
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    overlay = Overlay(controls: controls)
    do {
      try RecordingsFolder().deleteOldRecordings()
    } catch {
      Logger(subsystem: "dev.retouche.mac", category: "app").error("Old recordings are still there: \(error)")
    }
  }

  func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
    guard recorder.isWriting else { return .terminateNow }
    Task {
      await recorder.finishWriting()
      app.reply(toApplicationShouldTerminate: true)
    }
    return .terminateLater
  }
}
