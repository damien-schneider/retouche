/// Text someone selected, and where.
public struct Selection: Equatable, Sendable {
  public let id: String
  public let atMs: Int
  public let text: String
  public var place: Place
  public let code: CodeLines?
}

/// Where a text is in a project, when the editor tells.
public struct CodeLines: Codable, Equatable, Sendable {
  public let file: String
  /// Counted from 1, as editors show them.
  public let firstLine: Int
  public let lastLine: Int
}

extension Selection: Codable {
  private enum Key: CodingKey {
    case atMs, code, id, text
  }

  public init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: Key.self)
    id = try fields.decode(String.self, forKey: .id)
    atMs = try fields.decode(Int.self, forKey: .atMs)
    text = try fields.decode(String.self, forKey: .text)
    place = try Place(from: decoder)
    code = try fields.decodeIfPresent(CodeLines.self, forKey: .code)
  }

  public func encode(to encoder: any Encoder) throws {
    try place.encode(to: encoder)
    var fields = encoder.container(keyedBy: Key.self)
    try fields.encode(atMs, forKey: .atMs)
    try fields.encodeIfPresent(code, forKey: .code)
    try fields.encode(id, forKey: .id)
    try fields.encode(text, forKey: .text)
  }
}
