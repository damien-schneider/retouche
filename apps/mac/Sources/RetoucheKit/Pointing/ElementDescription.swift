import Foundation

/// What a recording keeps of the element under the pointer.
struct ElementDescription: Equatable {
  let element: PointedElement
  let inside: [SurroundingElement]
  let page: PointedPage?

  private static let maxSurroundings = 3

  init(of target: some ScreenNode) {
    let around = target.ancestry.dropFirst()
    element = PointedElement(
      role: plainRole(target.role), label: label(of: target), id: target.domID, classes: target.classes,
      frame: Frame(target.frame))
    inside =
      around
      .prefix { !$0.isRoot }
      .filter(tellsWhereItIs)
      .prefix(Self.maxSurroundings)
      .map {
        SurroundingElement(role: plainRole($0.role), label: oneLine($0.name), id: $0.domID, classes: $0.classes)
      }
    page = target.ancestry.first(where: \.isPage).flatMap(pointedPage)
  }
}

/// The element someone means when they point at `hit`, the deepest one under the pointer.
func pointedTarget<Node: ScreenNode>(from hit: Node) -> Node {
  let ancestry = hit.ancestry
  if let control = ancestry.prefix(maxStepsToControl).prefix(while: { !$0.isRoot }).first(where: \.isControl) {
    return control
  }
  // On a page, a text is no element: the one that holds it has the classes.
  let isPageText = hit.isText && ancestry.contains(where: \.isPage)
  return isPageText ? (hit.parent ?? hit) : hit
}

private let maxStepsToControl = 6
private let maxLabelCharacters = 200
private let maxTextNodes = 60

private func tellsWhereItIs(_ node: some ScreenNode) -> Bool {
  node.domID != nil || !node.classes.isEmpty || oneLine(node.name) != nil
}

/// "AXStaticText" as "static text".
private func plainRole(_ role: String) -> String {
  role.trimmingPrefix("AX").replacing(#/([a-z])([A-Z])/#) { "\($0.1) \($0.2)" }.lowercased()
}

private func label(of node: some ScreenNode) -> String {
  // A paragraph of a long editor is an element of its own, and its text is what someone typed.
  let isInField = node.ancestry.dropFirst().contains(where: \.isField)
  return isInField ? "" : oneLine(node.name) ?? oneLine(texts(in: node).joined(separator: " ")) ?? ""
}

/// The texts a person reads in the element, first ones first. What fields hold stays out.
private func texts<Node: ScreenNode>(in node: Node) -> [String] {
  var found: [String] = []
  var toRead = [node]
  var read = 0
  while read < maxTextNodes, let next = toRead.popLast() {
    read += 1
    if next.isText, let value = next.value {
      found.append(value)
    } else if !next.isField {
      toRead.append(contentsOf: next.children.prefix(maxTextNodes).reversed())
    }
  }
  return found
}

private func oneLine(_ text: String?) -> String? {
  let words = (text ?? "").split(whereSeparator: \.isWhitespace)
  return words.isEmpty ? nil : String(words.joined(separator: " ").prefix(maxLabelCharacters))
}

private func pointedPage(_ page: some ScreenNode) -> PointedPage? {
  page.url.flatMap(PageAddress.init)?.kept.map { PointedPage(url: $0, title: oneLine(page.name), folder: nil) }
}
