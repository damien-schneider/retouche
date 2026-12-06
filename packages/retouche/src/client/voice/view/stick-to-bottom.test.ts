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
  const stop = stickToBottom(view);
  return { glides, list, params, scroller, stop };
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
  it("lifts what was said smoothly when a line arrives below it", async () => {
    const layout = { listTop: 400 };
    const { glides, list } = setUp(layout);

    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();

    for (const glide of glides) {
      expect(glide).toHaveBeenCalledWith(
        [{ translate: "0 60px" }, { translate: "0 0" }],
        expect.objectContaining({ composite: "add" })
      );
    }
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

  it("keeps the newest line in view while a lift is still under way", async () => {
    const layout = { listTop: 400 };
    const { list, params, scroller } = setUp(layout);
    layoutOf(scroller, () => 1000, "scrollHeight");
    layoutOf(scroller, () => 400, "clientHeight");
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const { style } = document.createElement("div");
      const translate = element === params ? "0px 40px" : "none";
      Object.defineProperty(style, "translate", { value: translate });
      return style;
    });

    list.append(document.createElement("li"));
    await settled();

    expect(scroller.scrollTop).toBe(560);
  });
});

describe("a conversation that holds still", () => {
  it("leaves the page still while you read further up", async () => {
    const layout = { listTop: 400 };
    const { glides, list, scroller } = setUp(layout);
    layoutOf(scroller, () => 2000, "scrollHeight");
    layoutOf(scroller, () => 500, "clientHeight");
    scroller.scrollTop = 200;
    scroller.dispatchEvent(new Event("scroll"));

    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();

    expect(glides[0]).not.toHaveBeenCalled();
  });

  it("jumps when a whole other session takes its place", async () => {
    const layout = { listTop: 500 };
    const { glides, list } = setUp(layout);

    layout.listTop = -900;
    list.append(document.createElement("li"));
    await settled();

    expect(glides[0]).not.toHaveBeenCalled();
  });

  it("jumps for people who ask for less motion", async () => {
    preferMotion(true);
    const layout = { listTop: 400 };
    const { glides, list } = setUp(layout);

    layout.listTop = 340;
    list.append(document.createElement("li"));
    await settled();

    expect(glides[0]).not.toHaveBeenCalled();
  });
});
