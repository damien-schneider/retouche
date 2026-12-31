import Foundation

/// Who asked, on the other side of the C boundary. `context` is theirs and says where answers go.
///
/// It stays valid until `end`, which is called once, after everything else: that call frees it. So nothing
/// but the task of `answer` may tell, never a callback that could still run after it.
struct Caller: @unchecked Sendable {
  typealias Tell = @convention(c) (_ context: UnsafeMutableRawPointer, _ json: UnsafePointer<UInt8>, _ bytes: Int) -> Void
  /// `failure` is null when all went well.
  typealias End = @convention(c) (
    _ context: UnsafeMutableRawPointer, _ failure: UnsafePointer<UInt8>?, _ bytes: Int
  ) -> Void

  private let context: UnsafeMutableRawPointer
  private let told: Tell
  private let ended: End

  init(context: UnsafeMutableRawPointer, tell: Tell, end: End) {
    self.context = context
    told = tell
    ended = end
  }

  @discardableResult
  func answer(_ work: @escaping @Sendable () async throws -> Void) -> Task<Void, Never> {
    Task {
      do {
        try await work()
        ended(context, nil, 0)
      } catch {
        let failure = Array(error.localizedDescription.utf8)
        ended(context, failure, failure.count)
      }
    }
  }

  func tell(_ answer: some Encodable) throws {
    let json = Array(try JSONEncoder().encode(answer))
    told(context, json, json.count)
  }
}

/// A text of the caller, copied: the pointer is only theirs to lend for the length of the call.
func text(_ bytes: UnsafePointer<UInt8>, _ count: Int) -> String {
  String(decoding: UnsafeBufferPointer(start: bytes, count: count), as: UTF8.self)
}
