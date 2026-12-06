import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { fakeVoice } from "../voice-fixture";
import { VoiceStart } from "./voice-start";

afterEach(cleanup);

const KEPT = /where the session is kept/u;

interface StartScreen {
  escapesPassedOn: () => number;
}

function showStart(): StartScreen {
  let escapes = 0;
  render(
    <div
      ref={(panel) => {
        panel?.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            escapes += 1;
          }
        });
      }}
    >
      <VoiceStart voice={fakeVoice().voice} />
    </div>
  );
  return { escapesPassedOn: () => escapes };
}

function keptIcon(): HTMLElement {
  return screen.getByRole("button", { name: KEPT });
}

describe("where a session is kept", () => {
  it("tells where when its icon is hovered", async () => {
    showStart();
    expect(screen.queryByRole("tooltip")).toBeNull();
    fireEvent.mouseEnter(keptIcon());
    const tip = await screen.findByRole("tooltip");
    expect(tip.textContent).toMatch(/outside your project/iu);
  });

  it("tells where when its icon is focused", async () => {
    showStart();
    act(() => {
      keptIcon().focus();
    });
    await expect(screen.findByRole("tooltip")).resolves.toBeTruthy();
  });

  it("tells where when its icon is pressed on a touch screen", async () => {
    showStart();
    fireEvent.click(keptIcon());
    await expect(screen.findByRole("tooltip")).resolves.toBeTruthy();
  });

  it("hides the tip on Escape without closing what it sits in", async () => {
    const panel = showStart();
    act(() => {
      keptIcon().focus();
    });
    await screen.findByRole("tooltip");
    fireEvent.keyDown(keptIcon(), { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(panel.escapesPassedOn()).toBe(0);
  });

  it("lets a second Escape close what it sits in", async () => {
    const panel = showStart();
    act(() => {
      keptIcon().focus();
    });
    await screen.findByRole("tooltip");
    fireEvent.keyDown(keptIcon(), { key: "Escape" });
    fireEvent.keyDown(keptIcon(), { key: "Escape" });
    expect(panel.escapesPassedOn()).toBe(1);
  });

  it("describes the list of what a session keeps", () => {
    showStart();
    const list = screen.getByRole("list");
    const tip = screen.getByRole("tooltip", { hidden: true });
    expect(list.getAttribute("aria-describedby")).toBe(tip.id);
    expect(tip.textContent).toMatch(/outside your project/iu);
  });
});
