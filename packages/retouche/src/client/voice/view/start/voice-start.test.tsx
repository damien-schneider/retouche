import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { VoiceStart } from "./voice-start";

afterEach(cleanup);

const PANEL = { left: 0, right: 420 };
const TIP_WIDTH = 248;

function placeAt(left: number): void {
  const surface = document.querySelector(".dt-surface");
  const tip = screen.getByRole("tooltip", { hidden: true });
  Object.assign(surface ?? {}, {
    getBoundingClientRect: () => new DOMRect(PANEL.left, 0, PANEL.right, 800),
  });
  Object.assign(tip, {
    getBoundingClientRect: () => {
      const shift = Number.parseFloat(tip.style.marginLeft || "0");
      return new DOMRect(left + shift, 500, TIP_WIDTH, 40);
    },
  });
}

function showStart(): void {
  render(
    <div className="dt-surface">
      <VoiceStart>{null}</VoiceStart>
    </div>
  );
}

function tipBox(): DOMRect {
  return screen.getByRole("tooltip", { hidden: true }).getBoundingClientRect();
}

describe("where a session is kept", () => {
  it("opens its tip inside the panel when the icon sits near its edge", () => {
    showStart();
    placeAt(300);
    fireEvent.pointerOver(
      screen.getByRole("button", { name: /where the session is kept/u })
    );
    expect(tipBox().right).toBeLessThanOrEqual(PANEL.right);
    expect(tipBox().left).toBeGreaterThanOrEqual(PANEL.left);
  });

  it("leaves its tip beside the icon when the panel has room", () => {
    showStart();
    placeAt(80);
    fireEvent.focus(
      screen.getByRole("button", { name: /where the session is kept/u })
    );
    expect(tipBox().left).toBe(80);
  });
});
