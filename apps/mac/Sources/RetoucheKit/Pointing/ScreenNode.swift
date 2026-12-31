import CoreGraphics
import Foundation

/// An element of the screen as accessibility describes it. A protocol so that what is read from it,
/// and what must never be, is tested without a screen.
protocol ScreenNode {
  var role: String { get }
  /// The name the app gives it, or what a field asks for. Never what someone typed.
  var name: String? { get }
  /// What a text says, or what a field holds.
  var value: String? { get }
  var domID: String? { get }
  var classes: [String] { get }
  var frame: CGRect { get }
  /// Set on the root of a web page.
  var url: URL? { get }
  var parent: Self? { get }
  var children: [Self] { get }
}

extension ScreenNode {
  /// The element, then those around it, nearest first, up to its window.
  var ancestry: [Self] {
    var found = [self]
    while found.count < maxAncestors, let parent = found.last?.parent, parent.role != "AXApplication" {
      found.append(parent)
    }
    return found
  }

  private var maxAncestors: Int { 60 }

  var isControl: Bool { ScreenRoles.controls.contains(role) }
  var isField: Bool { ScreenRoles.fields.contains(role) }
  var isText: Bool { role == "AXStaticText" }
  /// It holds the page or the window, so it says nothing about what was meant.
  var isRoot: Bool { ScreenRoles.roots.contains(role) }
  var isPage: Bool { role == "AXWebArea" }
}

private enum ScreenRoles {
  static let fields: Set = ["AXComboBox", "AXSearchField", "AXSecureTextField", "AXTextArea", "AXTextField"]
  static let controls = fields.union([
    "AXButton", "AXCheckBox", "AXDisclosureTriangle", "AXLink", "AXMenuBarItem", "AXMenuButton", "AXMenuItem",
    "AXPopUpButton", "AXRadioButton", "AXSlider", "AXSwitch", "AXTab",
  ])
  static let roots: Set = ["AXApplication", "AXWebArea", "AXWindow"]
}
