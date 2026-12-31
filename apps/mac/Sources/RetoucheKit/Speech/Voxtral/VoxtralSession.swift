import Foundation

enum VoxtralFailure: Error, Equatable {
  case keyRefused
  /// The server ended it, for the reason it gives.
  case stopped(String)
  case unreachable
}

/// One connection to a Voxtral model, for one sentence.
struct VoxtralSession: Sendable {
  private static let openLimit: Duration = .seconds(10)
  private static let pausesBetweenTries: [Duration] = [.milliseconds(300), .seconds(1), .seconds(2)]

  private let server: VoxtralServer
  private let socket: URLSessionWebSocketTask

  /// Tries again when the network drops for a moment: the audio waits meanwhile.
  static func open(on server: VoxtralServer) async throws -> VoxtralSession {
    for pause in pausesBetweenTries {
      do {
        return try await connect(to: server)
      } catch VoxtralFailure.unreachable {
        try await Task.sleep(for: pause)
      }
    }
    return try await connect(to: server)
  }

  private static func connect(to server: VoxtralServer) async throws -> VoxtralSession {
    let session = VoxtralSession(server: server, socket: URLSession.shared.webSocketTask(with: server.request))
    session.socket.resume()
    do {
      try await session.within(openLimit) {
        while try await session.next() != .opened {}
        if let settings = server.settings {
          try await session.send(settings)
        }
      }
      return session
    } catch {
      session.close()
      throw error
    }
  }

  func send(_ audio: Data) async throws {
    try await send(#"{"type":"\#(server.audioType)","audio":"\#(audio.base64EncodedString())"}"#)
  }

  /// No more audio: the last words come, then `nextWords` returns nil.
  func end() async throws {
    try await send(server.end)
  }

  /// The next piece of text, with its own spaces. It never corrects an earlier one.
  func nextWords() async throws -> String? {
    while true {
      switch try await next() {
      case .words(let text): return text
      case .finished: return nil
      case .opened, .other: continue
      }
    }
  }

  func close() {
    socket.cancel()
  }

  /// Closes the connection past `limit`: a server gone silent would be waited for without end.
  func within(_ limit: Duration, _ work: @escaping @Sendable () async throws -> Void) async throws {
    try await withThrowingTaskGroup { group in
      group.addTask { try await work() }
      group.addTask {
        try await Task.sleep(for: limit)
        close()
        throw VoxtralFailure.unreachable
      }
      defer { group.cancelAll() }
      try await group.next()
    }
  }

  private func send(_ message: String) async throws {
    do {
      try await socket.send(.string(message))
    } catch {
      throw failure
    }
  }

  private func next() async throws -> VoxtralEvent {
    let message: URLSessionWebSocketTask.Message
    do {
      message = try await socket.receive()
    } catch {
      throw failure
    }
    guard case .string(let text) = message else { return .other }
    return try VoxtralEvent(text)
  }

  /// Why the connection is gone. A refusal answers the request that opens it.
  private var failure: VoxtralFailure {
    switch (socket.response as? HTTPURLResponse)?.statusCode {
    case 401, 403: .keyRefused
    case let status? where status >= 400: .stopped("it answered with status \(status)")
    default: .unreachable
    }
  }
}

private enum VoxtralEvent: Equatable {
  case finished
  case opened
  case other
  case words(String)

  private struct Message: Decodable {
    struct Failure: Decodable {
      let message: String
    }

    let type: String
    let text: String?
    let delta: String?
    let error: Failure?
  }

  init(_ json: String) throws {
    let message = try JSONDecoder().decode(Message.self, from: Data(json.utf8))
    switch message.type {
    case "session.created": self = .opened
    case "transcription.text.delta": self = .words(message.text ?? "")
    case "conversation.item.input_audio_transcription.delta": self = .words(message.delta ?? "")
    case "transcription.done", "conversation.item.input_audio_transcription.completed": self = .finished
    case "error": throw VoxtralFailure.stopped(message.error?.message ?? "it gave no reason")
    default: self = .other
    }
  }
}
