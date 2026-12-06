import "../instrument";
import { cleanup, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import Layer from "./layer";
import {
  config,
  giveElementsSize,
  openButton,
  overlay,
} from "./testing/layer-page";

const PLACED_BOXES = new Map([
  ["button", new DOMRect(212, 212, 80, 32)],
  ["card", new DOMRect(200, 200, 300, 200)],
]);

function placedBox(this: Element): DOMRect {
  const place = this instanceof HTMLElement ? this.dataset.place : undefined;
  return PLACED_BOXES.get(place ?? "") ?? new DOMRect();
}

function rounded(radius: number) {
  return {
    backgroundColor: "rgb(240, 240, 240)",
    borderBottomLeftRadius: `${radius}px`,
    borderBottomRightRadius: `${radius}px`,
    borderTopLeftRadius: `${radius}px`,
    borderTopRightRadius: `${radius}px`,
  };
}

function RoundedCard({ children }: { children: ReactNode }) {
  return (
    <section data-place="card" style={rounded(14)}>
      {children}
    </section>
  );
}

function NestedButton() {
  return (
    <button data-place="button" style={rounded(10)} type="button">
      Save
    </button>
  );
}

beforeAll(() => {
  giveElementsSize();
  Element.prototype.getBoundingClientRect = placedBox;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe("the count on the bar", () => {
  it("counts a nested corner that breaks, instead of showing the page as clean", async () => {
    render(
      <>
        <RoundedCard>
          <NestedButton />
        </RoundedCard>
        <Layer config={config} />
      </>
    );
    const layer = await waitFor(overlay);

    await waitFor(() => {
      expect(openButton(layer).textContent).toBe("1");
    });
  });
});
