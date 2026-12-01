import { afterEach, describe, expect, it } from "vitest";

import { placeOf } from "./glow-place";

function stageWith({ isPinned, side }: { isPinned: boolean; side: string }) {
  const stage = document.createElement("div");
  stage.className = "dt-stage";
  stage.style.setProperty("--r", "32px");
  const under = document.createElement("span");
  under.className = "dt-frame-under";
  under.style.visibility = isPinned ? "visible" : "hidden";
  const surface = document.createElement("div");
  surface.className = "dt-surface";
  surface.dataset.side = side;
  surface.style.borderBottomLeftRadius = isPinned ? "0px" : "16px";
  surface.getBoundingClientRect = () =>
    DOMRect.fromRect({
      height: 800,
      width: 400,
      x: side === "right" ? 1000 : 0,
      y: 0,
    });
  stage.append(under, surface);
  document.body.append(stage);
  return surface;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("where the recording glow lies", () => {
  it("covers the lower half of a floating panel and follows its corners", () => {
    const place = placeOf(stageWith({ isPinned: false, side: "right" }));
    expect(place).toStrictEqual({
      height: 400,
      left: 1000,
      panel: [0, 400],
      radius: 16,
      top: 400,
      wedge: [0, 0],
      width: 400,
    });
  });

  it("reaches into the page's rounded corner beside a panel pinned right", () => {
    const place = placeOf(stageWith({ isPinned: true, side: "right" }));
    expect(place).toMatchObject({
      left: 968,
      panel: [32, 432],
      radius: 0,
      wedge: [32, 0],
      width: 432,
    });
  });

  it("reaches into the page's rounded corner beside a panel pinned left", () => {
    const place = placeOf(stageWith({ isPinned: true, side: "left" }));
    expect(place).toMatchObject({
      left: 0,
      panel: [0, 400],
      wedge: [0, 32],
      width: 432,
    });
  });
});
