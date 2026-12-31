import CoreGraphics

/// One visit of the pointer to an element, long enough to mean it.
public struct Moment: Equatable, Sendable {
  public let id: String
  public let atMs: Int
  public let pointer: Point
  public var place: Place
  public let element: PointedElement
  /// The elements around it, nearest first.
  public let inside: [SurroundingElement]
}

extension Moment: Codable {
  private enum Key: CodingKey {
    case atMs, element, id, inside, pointer
  }

  public init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: Key.self)
    id = try fields.decode(String.self, forKey: .id)
    atMs = try fields.decode(Int.self, forKey: .atMs)
    pointer = try fields.decode(Point.self, forKey: .pointer)
    place = try Place(from: decoder)
    element = try fields.decode(PointedElement.self, forKey: .element)
    inside = try fields.decode([SurroundingElement].self, forKey: .inside)
  }

  public func encode(to encoder: any Encoder) throws {
    try place.encode(to: encoder)
    var fields = encoder.container(keyedBy: Key.self)
    try fields.encode(atMs, forKey: .atMs)
    try fields.encode(element, forKey: .element)
    try fields.encode(id, forKey: .id)
    try fields.encode(inside, forKey: .inside)
    try fields.encode(pointer, forKey: .pointer)
  }
}

public struct PointedElement: Codable, Equatable, Sendable {
  public let role: String
  public let label: String
  public let id: String?
  public let classes: [String]
  public let frame: Frame
}

public struct SurroundingElement: Codable, Equatable, Sendable {
  public let role: String
  public let label: String?
  public let id: String?
  public let classes: [String]
}

/// In points, from the top left of the main display, as every place on screen here.
public struct Point: Codable, Equatable, Sendable {
  public let x: Int
  public let y: Int

  public init(_ point: CGPoint) {
    x = Int(point.x.rounded())
    y = Int(point.y.rounded())
  }
}

public struct Frame: Codable, Equatable, Sendable {
  public let x: Int
  public let y: Int
  public let width: Int
  public let height: Int

  public init(_ rect: CGRect) {
    x = Int(rect.minX.rounded())
    y = Int(rect.minY.rounded())
    width = Int(rect.width.rounded())
    height = Int(rect.height.rounded())
  }

  public var rect: CGRect {
    CGRect(x: x, y: y, width: width, height: height)
  }
}
