/// Where on screen something happens: an app, the window it shows, and the page or document in it.
public struct Place: Codable, Equatable, Sendable {
  public let app: PointedApp
  public let window: String?
  public var page: PointedPage?
}

public struct PointedApp: Codable, Equatable, Sendable {
  public let name: String
  /// Where the app runs from. One built from source runs from its own project.
  public let path: String?
  /// The project it was built from, when it tells.
  public let folder: String?

  init(name: String, path: String?, folder: String? = nil) {
    self.name = name
    self.path = path
    self.folder = folder
  }
}

public struct PointedPage: Codable, Equatable, Sendable {
  public let url: String
  public let title: String?
  /// The folder its development server runs in, when this Mac serves it.
  public var folder: String?
}
