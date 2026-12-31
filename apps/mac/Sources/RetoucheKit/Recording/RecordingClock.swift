import AVFAudio
import Foundation

/// The time since a recording started, on the clock the microphone stamps its audio with.
struct RecordingClock: Sendable {
  private static let sleepSeconds = 5.0

  let startedAt = Date.now
  private let startSeconds = Self.seconds(atHostTime: mach_absolute_time())

  var nowMs: Int {
    Int((seconds(atHostTime: mach_absolute_time()) * 1000).rounded())
  }

  /// The clock stands still while the Mac sleeps, and real time does not.
  var hasSlept: Bool {
    Date.now.timeIntervalSince(startedAt) - Double(nowMs) / 1000 > Self.sleepSeconds
  }

  func seconds(atHostTime hostTime: UInt64) -> TimeInterval {
    max(0, Self.seconds(atHostTime: hostTime) - startSeconds)
  }

  private static func seconds(atHostTime hostTime: UInt64) -> TimeInterval {
    AVAudioTime.seconds(forHostTime: hostTime)
  }
}
