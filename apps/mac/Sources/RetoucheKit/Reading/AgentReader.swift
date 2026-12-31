import Foundation
import JavaScriptCore

/// Reads a recording with the code that answers an agent, so that both always see the same.
public actor AgentReader {
  /// Why a recording can't be shown, in words for the person.
  public struct Unreadable: Error, Equatable {
    public let reason: String
  }

  private struct Outcome: Decodable {
    let view: AgentView?
    let error: String?
  }

  private let code: URL
  private let agentScript: String
  private var context: JSContext?

  /// `code` is made by `scripts/build-look.ts`. `agentScript` is what agents run.
  public init(code: URL, agentScript: String) {
    self.code = code
    self.agentScript = agentScript
  }

  /// Nil until the first line of the recording is written.
  public func view(of recording: URL) throws -> AgentView? {
    let context = try loadedContext()
    let text = try String(contentsOf: recording.appending(path: "events.jsonl"), encoding: .utf8)
    let isAlive: @convention(block) (pid_t) -> Bool = { kill($0, 0) == 0 }
    let reader: [String: Any] = [
      "folder": recording.path, "id": recording.lastPathComponent, "isAlive": isAlive, "script": agentScript,
    ]
    let json = context.objectForKeyedSubscript("readRecording").call(withArguments: [text, reader])
    try throwFailure(of: context)
    let outcome = try JSONDecoder().decode(Outcome.self, from: Data((json?.toString() ?? "").utf8))
    if let error = outcome.error {
      throw Unreadable(reason: error)
    }
    return outcome.view
  }

  private func loadedContext() throws -> JSContext {
    if let context { return context }
    guard let loaded = JSContext() else { throw Unreadable(reason: "macOS gave no JavaScript engine.") }
    loaded.evaluateScript(try String(contentsOf: code, encoding: .utf8))
    try throwFailure(of: loaded)
    context = loaded
    return loaded
  }

  private func throwFailure(of context: JSContext) throws {
    guard let exception = context.exception else { return }
    context.exception = nil
    throw Unreadable(reason: exception.toString())
  }
}
