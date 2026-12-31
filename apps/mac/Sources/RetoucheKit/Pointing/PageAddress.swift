import Foundation

private let ownHosts: Set = ["127.0.0.1", "[::1]", "::1", "localhost"]

/// The address of a page, as a recording keeps it.
struct PageAddress {
  private let parts: URLComponents

  init?(_ url: URL) {
    guard let parts = URLComponents(url: url, resolvingAgainstBaseURL: true) else { return nil }
    self.parts = parts
  }

  /// A query or a hash says which tab or item a page of this Mac shows. Elsewhere it can carry a token,
  /// an email address or a search, so it goes.
  var kept: String? {
    var kept = parts
    kept.user = nil
    kept.password = nil
    if !isOnThisMac {
      kept.query = nil
      kept.fragment = nil
    }
    return kept.string
  }

  /// The port of the server on this Mac behind the page. A name like `shop.localhost` often goes through
  /// a proxy, which says nothing about the page, so it has none.
  var localPort: Int? {
    guard let host = parts.host, ownHosts.contains(host) else { return nil }
    return parts.port ?? (parts.scheme == "https" ? 443 : 80)
  }

  private var isOnThisMac: Bool {
    localPort != nil || parts.scheme == "file" || parts.host?.hasSuffix(".localhost") == true
  }
}
