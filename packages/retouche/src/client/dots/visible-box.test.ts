import { describe, expect, it, onTestFinished } from "vitest";

import { visibleBox } from "./visible-box";

function boxed(parent: Element, box: DOMRect, position = "static"): Element {
  const element = document.createElement("div");
  element.style.position = position;
  element.getBoundingClientRect = () => box;
  parent.append(element);
  onTestFinished(() => {
    element.remove();
  });
  return element;
}

function clippingCard(): Element {
  const card = boxed(document.body, new DOMRect(0, 0, 100, 40));
  card.setAttribute("style", "overflow-x: hidden; overflow-y: hidden");
  return card;
}

const OUTSIDE = new DOMRect(400, 300, 80, 20);

describe("the part of an element in view", () => {
  it("is nothing outside the container that clips it", () => {
    expect(visibleBox(boxed(clippingCard(), OUTSIDE))).toBeNull();
  });

  it("is all of what is fixed to the page from inside that container", () => {
    const toast = boxed(clippingCard(), OUTSIDE, "fixed");

    expect(visibleBox(boxed(toast, OUTSIDE))).toMatchObject({
      height: 20,
      left: 400,
      top: 300,
      width: 80,
    });
  });
});
