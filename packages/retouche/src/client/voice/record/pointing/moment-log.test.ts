import { describe, expect, it, vi } from "vitest";

import { DEV_PAGE } from "../dev-page";
import { MomentLog } from "./moment-log";

function pointAt(rect: DOMRect) {
  const element = document.createElement("button");
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);
  const shots: string[] = [];
  const log = new MomentLog({
    now: () => 0,
    onChange: vi.fn<() => void>(),
    page: DEV_PAGE,
    shot: () => shots.at(-1) ?? null,
  });
  log.record({ element, kind: "point" });
  return {
    pictured: () => {
      log.illustrate();
      return log.all[0]?.shotId;
    },
    take: (shotId: string) => {
      shots.push(shotId);
    },
  };
}

describe("an element pointed at before a screenshot could be taken", () => {
  it("gets the next one, and keeps it", () => {
    const pointed = pointAt(new DOMRect(10, 10, 80, 20));
    expect(pointed.pictured()).toBeNull();

    pointed.take("first");
    expect(pointed.pictured()).toBe("first");

    pointed.take("second");
    expect(pointed.pictured()).toBe("first");
  });

  it("gets none once it has scrolled out of the picture", () => {
    const pointed = pointAt(new DOMRect(10, -400, 80, 20));
    pointed.take("first");
    expect(pointed.pictured()).toBeNull();
  });
});
