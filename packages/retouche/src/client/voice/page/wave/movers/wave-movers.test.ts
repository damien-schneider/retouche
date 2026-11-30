import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WIDGET_MARKER } from "../../../../shell/widget-events";
import { type Movers, trackMovers } from "./wave-movers";

const SCREEN = { height: 800, width: 1200 };

function placed(element: Element, ...boxes: DOMRect[]) {
  const spy = vi.spyOn(element, "getBoundingClientRect");
  for (const box of boxes) {
    spy.mockReturnValueOnce(box);
  }
  const last = boxes.at(-1);
  if (last) {
    spy.mockReturnValue(last);
  }
}

function added(tag: string, ...boxes: DOMRect[]) {
  const element = document.createElement(tag);
  element.textContent = "Ticking";
  document.body.append(element);
  placed(element, ...boxes);
  return element;
}

const flushed = async () => {
  await Promise.resolve();
};

function holesOf(movers: Movers) {
  const into = new Float32Array(24 * 4);
  const count = movers.holes(into);
  return Array.from({ length: count }, (_, slot) => [
    ...into.subarray(slot * 4, slot * 4 + 4),
  ]);
}

let movers: Movers | null = null;

beforeEach(() => {
  Object.defineProperty(document, "getAnimations", {
    configurable: true,
    value: () => [],
  });
});

afterEach(() => {
  movers?.stop();
  movers = null;
  document.body.replaceChildren();
  Reflect.deleteProperty(document, "getAnimations");
});

describe("what the wave leaves live because it moves", () => {
  it("keeps an element whose text changes during the wave live", async () => {
    const counter = added("p", new DOMRect(40, 60, 100, 20));
    movers = trackMovers(SCREEN);

    counter.textContent = "Ticked";
    await flushed();

    expect(holesOf(movers)).toStrictEqual([[40, 60, 140, 80]]);
  });

  it("covers where a moving element was as well as where it is now", async () => {
    const ball = added(
      "div",
      new DOMRect(10, 10, 20, 20),
      new DOMRect(200, 10, 20, 20)
    );
    movers = trackMovers(SCREEN);

    ball.style.transform = "translateX(190px)";
    await flushed();

    expect(holesOf(movers)).toStrictEqual([[10, 10, 220, 30]]);
  });

  it("leaves a playing video out of the snapshot from the start", () => {
    const video = added("video", new DOMRect(0, 0, 320, 180));
    movers = trackMovers(SCREEN);

    expect(movers.isMoving(video)).toBeTruthy();
    expect(holesOf(movers)).toHaveLength(1);
  });

  it("keeps a container scrolled during the wave live", () => {
    const list = added("ul", new DOMRect(600, 100, 200, 300));
    movers = trackMovers(SCREEN);

    list.dispatchEvent(new Event("scroll"));

    expect(holesOf(movers)).toStrictEqual([[600, 100, 800, 400]]);
  });
});

describe("what the wave still bends", () => {
  it("still bends an element that fills most of the screen", async () => {
    const page = added("main", new DOMRect(0, 0, 1200, 800));
    movers = trackMovers(SCREEN);

    page.dataset.state = "busy";
    await flushed();

    expect(movers.isMoving(page)).toBeFalsy();
    expect(holesOf(movers)).toHaveLength(0);
  });

  it("never counts Retouche's own elements as the page moving", async () => {
    const overlay = added("div", new DOMRect(0, 0, 100, 100));
    overlay.setAttribute(WIDGET_MARKER, "");
    movers = trackMovers(SCREEN);

    overlay.textContent = "Recording";
    await flushed();

    expect(holesOf(movers)).toHaveLength(0);
  });

  it("stops watching once the wave is over", async () => {
    const counter = added("p", new DOMRect(40, 60, 100, 20));
    movers = trackMovers(SCREEN);

    movers.stop();
    counter.textContent = "Ticked";
    await flushed();

    expect(holesOf(movers)).toHaveLength(0);
  });
});
