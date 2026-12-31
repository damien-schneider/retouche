import AVFAudio
import CoreMedia
import Speech

/// A tenth of a second or so of the microphone, ready for the transcriber.
struct AudioPiece: Sendable {
  let input: AnalyzerInput
  let end: CMTime
  let level: Float
  let ms: Int
}

/// Turns what the microphone gives into what the transcriber takes. One per stretch of audio without a gap.
final class AudioCutter {
  private let converter: AVAudioConverter
  private let format: AVAudioFormat
  private var end: CMTime

  init?(from source: AVAudioFormat, to format: AVAudioFormat, startingAt start: CMTime) {
    guard let converter = AVAudioConverter(from: source, to: format) else { return nil }
    // With echo cancellation on, the voice is the first channel. Mixed with the others, the echo is back.
    converter.channelMap = [0]
    self.converter = converter
    self.format = format
    end = start
  }

  func piece(of buffer: AVAudioPCMBuffer) -> AudioPiece? {
    guard let converted = converted(buffer), converted.frameLength > 0 else { return nil }
    let start = end
    end = start + CMTime(value: CMTimeValue(converted.frameLength), timescale: CMTimeScale(format.sampleRate))
    return AudioPiece(
      input: AnalyzerInput(buffer: converted, bufferStartTime: start), end: end, level: loudness(of: buffer), ms: Int(((end - start).seconds * 1000).rounded()))
  }

  private func converted(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    let ratio = format.sampleRate / buffer.format.sampleRate
    let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 1
    guard let output = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else { return nil }
    nonisolated(unsafe) var pending: AVAudioPCMBuffer? = buffer
    // `.noDataNow`, never the end: the next piece goes on from the samples held here.
    let status = converter.convert(to: output, error: nil) { _, status in
      defer { pending = nil }
      status.pointee = pending == nil ? .noDataNow : .haveData
      return pending
    }
    return status == .error ? nil : output
  }
}

/// The root mean square of the first channel, from 0 to 1.
private func loudness(of buffer: AVAudioPCMBuffer) -> Float {
  guard let samples = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return 0 }
  let voice = UnsafeBufferPointer(start: samples, count: Int(buffer.frameLength))
  return (voice.reduce(0) { $0 + $1 * $1 } / Float(voice.count)).squareRoot()
}
