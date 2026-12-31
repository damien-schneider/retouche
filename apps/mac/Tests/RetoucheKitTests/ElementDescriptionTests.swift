import CoreGraphics
import Foundation
import Testing

@testable import RetoucheKit

private final class FakeNode: ScreenNode {
  let role: String
  let name: String?
  let value: String?
  let domID: String?
  let classes: [String]
  let frame = CGRect(x: 0, y: 0, width: 10, height: 10)
  let url: URL?
  let children: [FakeNode]
  private(set) weak var parent: FakeNode?

  init(
    _ role: String, name: String? = nil, value: String? = nil, id: String? = nil, classes: [String] = [],
    url: String? = nil, children: [FakeNode] = []
  ) {
    self.role = role
    self.name = name
    self.value = value
    domID = id
    self.classes = classes
    self.url = url.flatMap(URL.init(string:))
    self.children = children
    for child in children {
      child.parent = self
    }
  }
}

private func page(_ children: FakeNode...) -> FakeNode {
  FakeNode("AXWebArea", name: "Settings", url: "http://localhost:3000/settings", children: children)
}

@Suite struct WhatIsPointedAt {
  @Test func `a button, when the pointer is on the icon in it`() {
    let icon = FakeNode("AXImage")
    let root = page(FakeNode("AXButton", name: "Save", classes: ["btn"], children: [FakeNode("AXGroup", children: [icon])]))

    let element = ElementDescription(of: pointedTarget(from: icon)).element
    #expect(element.role == "button")
    #expect(element.label == "Save")
    #expect(element.classes == ["btn"])
    #expect(root.role == "AXWebArea")
  }

  @Test func `the paragraph of a page, not the bare text in it`() {
    let text = FakeNode("AXStaticText", value: "19 € per\n month")
    let root = page(FakeNode("AXGroup", classes: ["price"], children: [text]))

    let element = ElementDescription(of: pointedTarget(from: text)).element
    #expect(element.classes == ["price"])
    #expect(element.label == "19 € per month")
    #expect(root.role == "AXWebArea")
  }

  @Test func `the text itself in a native app, where nothing else names it`() {
    let text = FakeNode("AXStaticText", value: "Groceries")
    let window = FakeNode("AXWindow", name: "Notes", children: [FakeNode("AXGroup", children: [text])])

    #expect(pointedTarget(from: text) === text)
    #expect(window.role == "AXWindow")
  }

  @Test func `where it is, up to the page and never past it`() {
    let button = FakeNode("AXButton", name: "Save")
    let form = FakeNode("AXGroup", id: "profile", children: [FakeNode("AXGroup", children: [button])])
    let browser = FakeNode("AXWindow", name: "Dia", children: [FakeNode("AXGroup", id: "tabs", children: [page(form)])])

    let description = ElementDescription(of: button)
    #expect(description.inside.map(\.id) == ["profile"])
    #expect(description.page?.title == "Settings")
    #expect(browser.role == "AXWindow")
  }
}

@Suite struct WhatIsNeverKept {
  @Test(arguments: ["AXTextField", "AXSecureTextField", "AXTextArea", "AXComboBox"])
  func `what someone typed in the field they point at`(role: String) {
    let typed = FakeNode("AXStaticText", value: "hunter2")
    let field = FakeNode(role, name: "Password", value: "hunter2", children: [typed])
    let root = page(field)

    #expect(ElementDescription(of: pointedTarget(from: typed)).element.label == "Password")
    #expect(root.role == "AXWebArea")
  }

  @Test func `what someone typed deep in an editor`() {
    let typed = FakeNode("AXStaticText", value: "hunter2")
    let paragraph = FakeNode("AXGroup", name: "hunter2", classes: ["paragraph"], children: [typed])
    let nested = (0..<8).reduce(paragraph) { inner, _ in FakeNode("AXGroup", children: [inner]) }
    let root = page(FakeNode("AXTextArea", name: "Message", children: [nested]))

    let element = ElementDescription(of: pointedTarget(from: typed)).element
    #expect(element.label.isEmpty)
    #expect(element.classes == ["paragraph"])
    #expect(root.role == "AXWebArea")
  }

  @Test func `what someone typed in a field without a name`() {
    let field = FakeNode("AXTextField", value: "hunter2", children: [FakeNode("AXStaticText", value: "hunter2")])
    #expect(ElementDescription(of: field).element.label.isEmpty)
  }

  @Test func `what someone typed in a form they point at`() {
    let form = FakeNode(
      "AXGroup",
      children: [
        FakeNode("AXStaticText", value: "Password"),
        FakeNode("AXTextField", value: "hunter2", children: [FakeNode("AXStaticText", value: "hunter2")]),
      ])
    #expect(ElementDescription(of: form).element.label == "Password")
  }

  @Test(arguments: zip(
    [
      "https://sam:pass@shop.test/orders?token=abc#mail=sam@shop.test",
      "http://localhost:3000/orders?tab=paid#row-3",
      "http://shop.localhost/orders?tab=paid",
    ],
    ["https://shop.test/orders", "http://localhost:3000/orders?tab=paid#row-3", "http://shop.localhost/orders?tab=paid"]))
  func `the parts of a site's address that can carry a secret`(address: String, kept: String) {
    let button = FakeNode("AXButton", name: "Save")
    let root = FakeNode("AXWebArea", url: address, children: [button])

    #expect(ElementDescription(of: button).page?.url == kept)
    #expect(root.role == "AXWebArea")
  }
}
