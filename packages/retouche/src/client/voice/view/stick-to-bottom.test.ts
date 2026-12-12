import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stickToBottom } from "./stick-to-bottom";

interface Layout {
  listTop: number;
}

function layoutOf(element: HTMLElement, read: () => number, key: string) {
  Object.defineProperty(element, key, { configurable: true, get: read });
}

function setUp(layout: Layout) {
  const scroller = document.createElement("div");
  scroller.className = "dt-body";
  const view = document.createElement("div");
  const list = document.createElement("ol");
  const params = document.createElement("div");
  view.append(list, params);
  scroller.append(view);
  document.body.append(scroller);
  layoutOf(view, () => 0, "offsetTop");
  layoutOf(view, () => 600, "offsetHeight");
  layoutOf(list, () => layout.listTop, "offsetTop");
  const glides = [list, params].map((child) => {
    const animate = vi.fn<HTMLElement["animate"]>();
    Object.defineProperty(child, "animate", { value: animate });
    return animate;
  });
  const scrolls = vi.fn<HTMLElement["scrollTo"]>();
  Object.defineProperty(scroller, "scrollTo", { value: scrolls });
  const stop = stickToBottom(view);
  return { glides, list, scroller, scrolls, stop };
}

function sizeOf(
  scroller: HTMLElement,
  scrollHeight: number,
  clientHeight: number
): void {
  layoutOf(scroller, () => scrollHeight, "scrollHeight");
  layoutOf(scroller, () => clientHeight, "clientHeight");
}

function scrollTo(scroller: HTMLElement, top: number): void {
  scroller.scrollTop = top;
  scroller.dispatchEvent(new Event("scroll"));
}

async function settled(): Promise<void> {
  await Promise.resolve();
}

function preferMotion(isReduced: boolean): void {
  vi.stubGlobal("matchMedia", () => ({ matches: isReduced }));
}

beforeEach(() => {
  preferMotion(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("a conversation pinned to the bottom", () => {
  it("scrolls smoothly to a line that arrives below it", async () => {
    const layout = { listTop: 400 };
    const { glides, list, scroller, scrolls } = setUp(layout);
    sizeOf(scroller, 1000, 400);

    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();

    expect(scrolls).toHaveBeenCalledWith({ behavior: "smooth", top: 600 });
    expect(glides[0]).not.toHaveBeenCalled();
  });

  it("keeps following while its own smooth scroll is still on the way down", async () => {
    const layout = { listTop: 400 };
    const { list, scroller, scrolls } = setUp(layout);
    sizeOf(scroller, 1000, 400);
    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();
    scrollTo(scroller, 500);

    layout.listTop = 280;
    list.append(document.createElement("li"));
    await settled();

    expect(scrolls).toHaveBeenCalledTimes(2);
  });

  it("lowers it smoothly when the recorder leaves", async () => {
    const layout = { listTop: 340 };
    const { glides, list } = setUp(layout);

    layout.listTop = 400;
    list.lastChild?.remove();
    list.append(document.createTextNode(""));
    await settled();

    expect(glides[0]).toHaveBeenCalledWith(
      [{ translate: "0 -60px" }, { translate: "0 0" }],
      expect.anything()
    );
  });
});

describe("a conversation that holds still", () => {
  it("leaves the page still while you read further up", async () => {
    const layout = { listTop: 400 };
    const { glides, list, scroller, scrolls } = setUp(layout);
    sizeOf(scroller, 2000, 500);
    scrollTo(scroller, 1500);
    scrollTo(scroller, 200);

    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();

    expect(scrolls).not.toHaveBeenCalled();
    expect(glides[0]).not.toHaveBeenCalled();
  });

  it("jumps when a whole other session takes its place", async () => {
    const layout = { listTop: 500 };
    const { list, scrolls } = setUp(layout);

    layout.listTop = -900;
    list.append(document.createElement("li"));
    await settled();

    expect(scrolls).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "instant" })
    );
  });

  it("jumps for people who ask for less motion", async () => {
    preferMotion(true);
    const layout = { listTop: 400 };
    const { list, scrolls } = setUp(layout);

    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();

    expect(scrolls).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: "instant" })
    );
  });
});
