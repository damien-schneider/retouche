import AVFAudio
import Speech

/// The audio of `inputs`, in the format the analyzer takes. Most often it is the same one.
struct FittedInputs: AsyncSequence, Sendable {
  let inputs: AsyncStream<AnalyzerInput>
  let format: AVAudioFormat

  func makeAsyncIterator() -> Iterator {
    Iterator(inputs: inputs.makeAsyncIterator(), format: format)
  }

  struct Iterator: AsyncIteratorProtocol {
    var inputs: AsyncStream<AnalyzerInput>.Iterator
    let format: AVAudioFormat
    /// One for all of the audio: it goes on from the samples it held.
    private var converter: AVAudioConverter?

    init(inputs: AsyncStream<AnalyzerInput>.Iterator, format: AVAudioFormat) {
      self.inputs = inputs
      self.format = format
    }

    mutating func next(isolation: isolated (any Actor)?) async throws -> AnalyzerInput? {
      guard let input = await inputs.next(isolation: isolation) else { return nil }
      guard input.buffer.format != format else { return input }
      return AnalyzerInput(buffer: try converted(input.buffer))
    }

    private mutating func converted(_ buffer: AVAudioPCMBuffer) throws -> AVAudioPCMBuffer {
      if converter == nil {
        converter = AVAudioConverter(from: buffer.format, to: format)
      }
      let ratio = format.sampleRate / buffer.format.sampleRate
      let capacity = AVAudioFrameCount((Double(buffer.frameLength) * ratio).rounded(.up)) + 1
      guard let converter, let output = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: capacity) else {
        throw AudioNotConverted()
      }
      nonisolated(unsafe) var pending: AVAudioPCMBuffer? = buffer
      var failure: NSError?
      // `.noDataNow`, never the end: the next piece goes on from the samples held here.
      converter.convert(to: output, error: &failure) { _, status in
        defer { pending = nil }
        status.pointee = pending == nil ? .noDataNow : .haveData
        return pending
      }
      if let failure { throw failure }
      return output
    }
  }
}

private struct AudioNotConverted: LocalizedError {
  var errorDescription: String? { "The transcriber can't take the audio of this Mac's microphone" }
}
