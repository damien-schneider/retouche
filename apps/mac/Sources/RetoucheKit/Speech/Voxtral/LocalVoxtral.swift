import Foundation
import os

private let log = Logger(subsystem: "dev.retouche.mac", category: "local-model")

struct LocalVoxtralStopped: Error {}

/// The Voxtral model and the llama.cpp server that voice sessions download, in
/// `packages/retouche/src/server/voice/transcribers/local/local-catalog.ts`.
struct LocalVoxtral {
  private static let startLimit: Duration = .seconds(60)

  private let program: URL
  private let voice: URL
  private let weights: URL

  /// The most precise one there. Nil when none is.
  static func downloaded(
    in folder: URL = .applicationSupportDirectory.appending(path: "retouche/local-speech")
  ) -> LocalVoxtral? {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    let programs = names.filter { $0.hasPrefix("llama-") }.sorted { $0.localizedStandardCompare($1) == .orderedAscending }
    let voxtral = folder.appending(path: "voxtral")
    guard let program = programs.last.map({ folder.appending(path: $0).appending(path: "llama-server") }),
      let weights = ["Q4_K_M.gguf", "Q2_K.gguf"].map({ voxtral.appending(path: $0) }).first(where: isPresent)
    else { return nil }
    let voice = voxtral.appending(path: "mmproj-Q8_0.gguf")
    return isPresent(program) && isPresent(voice) ? LocalVoxtral(program: program, voice: voice, weights: weights) : nil
  }

  /// Takes some 5 seconds, and 4 GB of memory until it stops.
  func start() async throws -> Running {
    let process = Process()
    let lifeline = Pipe()
    let output = Pipe()
    process.executableURL = URL(filePath: "/bin/sh")
    process.arguments =
      ["-c", stopsWithItsParent, "sh", program.path]
      + ["--model", weights.path, "--mmproj", voice.path, "--host", "127.0.0.1", "--port", "0"]
      + ["--n-gpu-layers", "99", "--ctx-size", "4096", "--parallel", "1", "--no-ui"]
    process.standardInput = lifeline
    process.standardOutput = output
    process.standardError = output
    // Read to its end: unread, it would fill up and block the server.
    let (texts, text) = AsyncStream<String>.makeStream()
    output.fileHandleForReading.readabilityHandler = { handle in
      let data = handle.availableData
      text.yield(String(decoding: data, as: UTF8.self))
      if data.isEmpty {
        handle.readabilityHandler = nil
        text.finish()
      }
    }
    try process.run()
    let limit = Task {
      try await Task.sleep(for: Self.startLimit)
      process.terminate()
    }
    defer { limit.cancel() }
    var said = ""
    for await text in texts {
      said += text
      if let match = said.firstMatch(of: /listening on (http:\/\/127\.0\.0\.1:\d+)\s/), let address = URL(string: String(match.1)) {
        return Running(server: .llama(at: address), process: process, lifeline: lifeline)
      }
    }
    try? lifeline.fileHandleForWriting.close()
    log.error("The local model did not start: \(said.suffix(1000), privacy: .public)")
    throw LocalVoxtralStopped()
  }

  struct Running {
    let server: VoxtralServer
    fileprivate let process: Process
    fileprivate let lifeline: Pipe

    func stop() {
      process.terminate()
      try? lifeline.fileHandleForWriting.close()
    }
  }
}

private func isPresent(_ file: URL) -> Bool {
  FileManager.default.fileExists(atPath: file.path)
}

/// Becomes the server, and leaves a watcher that ends it once the pipe closes.
/// Retouche killed outright then leaves no model in memory.
private let stopsWithItsParent = """
  exec 3<&0
  { cat <&3; kill $$; } >/dev/null 2>&1 &
  exec "$@" </dev/null 3<&-
  """
