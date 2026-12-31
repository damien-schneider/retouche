import ApplicationServices

/// An element of another app, read through the accessibility API.
struct AccessibilityNode: ScreenNode {
  /// An app that hangs must not hold the recording: each question gives up after this.
  private static let answerWithin: Float = 0.1

  let element: AXUIElement

  static func app(_ pid: pid_t) -> AccessibilityNode {
    AccessibilityNode(answeringInTime: AXUIElementCreateApplication(pid))
  }

  private init(answeringInTime element: AXUIElement) {
    AXUIElementSetMessagingTimeout(element, Self.answerWithin)
    self.element = element
  }

  /// Electron apps describe their pages only once asked. Others refuse, which changes nothing.
  func askForPages() {
    AXUIElementSetAttributeValue(element, "AXManualAccessibility" as CFString, kCFBooleanTrue)
  }

  func deepest(at point: CGPoint) -> AccessibilityNode? {
    var found: AXUIElement?
    let answer = AXUIElementCopyElementAtPosition(element, Float(point.x), Float(point.y), &found)
    return answer == .success ? found.map(AccessibilityNode.init(answeringInTime:)) : nil
  }

  var role: String { text(kAXRoleAttribute) ?? "" }
  var name: String? { text(kAXTitleAttribute) ?? text(kAXDescriptionAttribute) ?? text(kAXPlaceholderValueAttribute) }
  var value: String? { text(kAXValueAttribute) }
  var domID: String? { text("AXDOMIdentifier") }
  var classes: [String] { attribute("AXDOMClassList") as? [String] ?? [] }
  var url: URL? { attribute(kAXURLAttribute) as? URL }
  var parent: AccessibilityNode? { node(kAXParentAttribute) }
  var focusedWindow: AccessibilityNode? { node(kAXFocusedWindowAttribute) }
  var focusedElement: AccessibilityNode? { node(kAXFocusedUIElementAttribute) }
  /// What a window shows: the page of the active tab in a browser, the open file elsewhere.
  var document: URL? { text(kAXDocumentAttribute).flatMap(URL.init(string:)) }
  var children: [AccessibilityNode] {
    (attribute(kAXChildrenAttribute) as? [AXUIElement] ?? []).map(AccessibilityNode.init(answeringInTime:))
  }

  var frame: CGRect {
    var origin = CGPoint.zero
    var size = CGSize.zero
    read(kAXPositionAttribute, as: .cgPoint, into: &origin)
    read(kAXSizeAttribute, as: .cgSize, into: &size)
    return CGRect(origin: origin, size: size)
  }

  private func attribute(_ name: String) -> CFTypeRef? {
    var value: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
  }

  private func text(_ name: String, of range: CFTypeRef) -> String? {
    var text: CFTypeRef?
    AXUIElementCopyParameterizedAttributeValue(element, name as CFString, range, &text)
    return text as? String
  }

  private func text(_ name: String) -> String? {
    guard let text = attribute(name) as? String, !text.isEmpty else { return nil }
    return text
  }

  private func node(_ name: String) -> AccessibilityNode? {
    guard let value = attribute(name), CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return AccessibilityNode(answeringInTime: unsafeDowncast(value, to: AXUIElement.self))
  }

  private func read<Value: BitwiseCopyable>(_ name: String, as type: AXValueType, into value: inout Value) {
    guard let stored = attribute(name), CFGetTypeID(stored) == AXValueGetTypeID() else { return }
    AXValueGetValue(unsafeDowncast(stored, to: AXValue.self), type, &value)
  }
}

extension AccessibilityNode: SelectableNode {
  var selectedText: SelectedText {
    // Everything selected in a terminal can be megabytes, asked again at each look.
    var range = CFRange()
    read(kAXSelectedTextRangeAttribute, as: .cfRange, into: &range)
    if range.length > SelectedText.maxCharacters {
      range.length = SelectedText.maxCharacters + 1
      let start = AXValueCreate(.cfRange, &range).flatMap { text(kAXStringForRangeParameterizedAttribute, of: $0) }
      if let start {
        return SelectedText(start)
      }
    }
    var selected: CFTypeRef?
    let answer = AXUIElementCopyAttributeValue(element, kAXSelectedTextAttribute as CFString, &selected)
    return answer == .success || answer == .noValue ? SelectedText(selected as? String) : .hidden
  }

  var selectedTextInPage: SelectedText {
    SelectedText(attribute("AXSelectedTextMarkerRange").flatMap { text("AXStringForTextMarkerRange", of: $0) })
  }
}

extension AccessibilityNode: Equatable {
  static func == (first: Self, second: Self) -> Bool {
    CFEqual(first.element, second.element)
  }
}
