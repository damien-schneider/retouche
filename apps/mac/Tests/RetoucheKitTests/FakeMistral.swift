import Foundation
import Network
import Synchronization

/// Mistral's realtime transcription on this Mac: for each session, the words to say once it has heard that much audio.
final class FakeMistral: Sendable {
  struct Reply {
    let afterMs: Int
    let text: String
  }

  struct Session {
    var messages: [String] = []
    var heardMs = 0
  }

  private struct State {
    var dropsFirst: Int
    var sessions: [Session] = []
  }

  private let listener: NWListener
  private let state: Mutex<State>
  private let replies: [[Reply]]
  private let failure: String?

  /// The first `droppedConnections` close before anything is said, as on a network that comes and goes.
  init(replies: [[Reply]], droppedConnections: Int = 0, failingWith failure: String? = nil) async throws {
    let parameters = NWParameters.tcp
    parameters.defaultProtocolStack.applicationProtocols.insert(NWProtocolWebSocket.Options(), at: 0)
    listener = try NWListener(using: parameters, on: .any)
    state = Mutex(State(dropsFirst: droppedConnections))
    self.replies = replies
    self.failure = failure
    listener.newConnectionHandler = { [weak self] in self?.open($0) }
    await listener.startAndWait()
  }

  var api: URL { URL(string: "http://127.0.0.1:\(listener.port!.rawValue)/v1")! }
  var sessions: [Session] { state.withLock { $0.sessions } }

  func stop() {
    listener.cancel()
  }

  private func open(_ connection: NWConnection) {
    let session = state.withLock { state -> Int? in
      if state.dropsFirst > 0 {
        state.dropsFirst -= 1
        return nil
      }
      state.sessions.append(Session())
      return state.sessions.count - 1
    }
    connection.start(queue: .global())
    guard let session else { return connection.cancel() }
    say(["type": "session.created"], on: connection)
    hear(connection, session: session)
  }

  private func hear(_ connection: NWConnection, session: Int) {
    connection.receiveMessage { [weak self] data, _, _, error in
      guard let self, let data, error == nil,
        let message = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let type = message["type"] as? String
      else { return }
      let audio = (message["audio"] as? String).flatMap { Data(base64Encoded: $0) }
      let (before, now) = state.withLock { state in
        let before = state.sessions[session].heardMs
        state.sessions[session].messages.append(type)
        state.sessions[session].heardMs += (audio?.count ?? 0) / 32
        return (before, state.sessions[session].heardMs)
      }
      let isOver = type == "input_audio.end"
      let due = session < replies.count ? replies[session].filter { $0.afterMs > before && (isOver || $0.afterMs <= now) } : []
      for reply in due {
        say(["type": "transcription.text.delta", "text": reply.text], on: connection)
      }
      if isOver, let failure {
        say(["type": "error", "error": ["message": failure, "code": 1]], on: connection)
      } else if isOver {
        say(["type": "transcription.done", "text": ""], on: connection)
      }
      hear(connection, session: session)
    }
  }

  private func say(_ message: [String: Any], on connection: NWConnection) {
    let context = NWConnection.ContentContext(
      identifier: "text", metadata: [NWProtocolWebSocket.Metadata(opcode: .text)])
    connection.send(
      content: try? JSONSerialization.data(withJSONObject: message), contentContext: context, completion: .idempotent)
  }
}

/// A server that answers everything with one HTTP status.
final class FakeStatus: Sendable {
  private let listener: NWListener

  init(_ status: Int) async throws {
    listener = try NWListener(using: .tcp, on: .any)
    listener.newConnectionHandler = { connection in
      connection.start(queue: .global())
      connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { _, _, _, _ in
        connection.send(
          content: Data("HTTP/1.1 \(status) Status\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}".utf8),
          completion: .contentProcessed { _ in connection.cancel() })
      }
    }
    await listener.startAndWait()
  }

  var api: URL { URL(string: "http://127.0.0.1:\(listener.port!.rawValue)/v1")! }

  func stop() {
    listener.cancel()
  }
}

extension NWListener {
  fileprivate func startAndWait() async {
    await withCheckedContinuation { continuation in
      stateUpdateHandler = { [weak self] state in
        guard case .ready = state else { return }
        self?.stateUpdateHandler = nil
        continuation.resume()
      }
      start(queue: .global())
    }
  }
}
