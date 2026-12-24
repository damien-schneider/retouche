import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { LiveListenerProblem } from "../../live";
import {
  liveSummary,
  openPanel,
  RECORDED,
  showLive,
} from "../testing/fake-live";
import {
  AGENT_NAME,
  DISCONNECT_NAME,
  listenCommand,
} from "./agent/agent-section";
import { CODE_NAME, CONNECT_NAME } from "./agent/code-form";
import { DOWNLOAD_NAME } from "./download-button";
import { SAVED_NAME } from "./saved-recordings";

beforeAll(() => {
  // jsdom lays nothing out, so it has nothing to scroll.
  Object.assign(Element.prototype, { scrollIntoView: () => {} });
});

afterEach(cleanup);

function fold(panel: HTMLElement, name: string): HTMLElement {
  const details = within(panel).getByText(name).closest("details");
  if (details === null) {
    throw new TypeError(`${name} is not a section that opens`);
  }
  return details;
}

function savedRow(panel: HTMLElement, label: string): HTMLElement {
  const row = within(panel).getByText(label).closest("li");
  if (row === null) {
    throw new TypeError(`${label} is not in the list`);
  }
  return row;
}

describe("sending to a coding agent", () => {
  it("gives the command for this very site, and connects with its code", () => {
    const live = showLive();
    const agent = fold(openPanel(live), AGENT_NAME);

    fireEvent.change(within(agent).getByLabelText(CODE_NAME), {
      target: { value: "  K7QM " },
    });
    fireEvent.click(within(agent).getByRole("button", { name: CONNECT_NAME }));

    expect(listenCommand()).toBe(
      "npx retouche-dev listen http://localhost:3000"
    );
    expect(within(agent).getByText(listenCommand())).toBeTruthy();
    expect(live.actions.connect).toHaveBeenCalledExactlyOnceWith("K7QM");
  });

  it("never asks the computer with a blank code", () => {
    const live = showLive();
    const agent = fold(openPanel(live), AGENT_NAME);

    fireEvent.change(within(agent).getByLabelText(CODE_NAME), {
      target: { value: "   " },
    });
    fireEvent.click(within(agent).getByRole("button", { name: CONNECT_NAME }));

    expect(live.actions.connect).not.toHaveBeenCalled();
  });
});

describe("a connection that did not work or was lost", () => {
  it("ties a wrong code to its field", () => {
    const live = showLive({ listener: { kind: "off", problem: "wrong-code" } });
    const field = within(openPanel(live)).getByLabelText(CODE_NAME);
    const reason = live.overlay.querySelector(
      `[id="${field.getAttribute("aria-describedby")}"]`
    );

    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(reason?.textContent).toContain("didn’t match");
  });

  it("offers the file, which works in every browser, when nothing answers", () => {
    const live = showLive({
      listener: { kind: "off", problem: "unreachable" },
      session: RECORDED,
    });
    const agent = fold(openPanel(live), AGENT_NAME);

    const reasons = within(within(agent).getByRole("alert"))
      .getAllByRole("listitem")
      .map((reason) => reason.textContent);
    expect(reasons).toStrictEqual([
      expect.stringContaining("isn’t running"),
      expect.stringContaining("Chrome"),
      expect.stringContaining("Safari"),
    ]);
    expect(agent.textContent).toContain(`press ${DOWNLOAD_NAME} below`);
    expect(
      within(agent).getByText("npx retouche-dev open <file>")
    ).toBeTruthy();
  });

  it.each<LiveListenerProblem>(["unreachable", "wrong-code", "gone"])(
    "opens on its own when the connection has the problem %s",
    (problem) => {
      const live = showLive({ listener: { kind: "off", problem } });

      expect(fold(openPanel(live), AGENT_NAME)).toHaveProperty("open", true);
    }
  );
});

describe("a connection that works", () => {
  it("points to the prompt in the terminal only while no agent follows", () => {
    const live = showLive({ listener: { hasAgent: false, kind: "connected" } });
    const agent = fold(openPanel(live), AGENT_NAME);
    const whileNoneFollows = agent.textContent;

    live.report({ listener: { hasAgent: true, kind: "connected" } });

    expect(whileNoneFollows).toContain("the prompt your terminal printed");
    expect(agent.textContent).not.toContain("prompt");
    expect(agent.textContent).toContain("Your coding agent is following");
    fireEvent.click(
      within(agent).getByRole("button", { name: DISCONNECT_NAME })
    );
    expect(live.actions.disconnect).toHaveBeenCalledOnce();
  });
});

const saved = [
  liveSummary("s2", { label: "Move the logo" }),
  liveSummary("s3", { label: null }),
];

describe("deleting a saved recording", () => {
  it("deletes one only on the second press, then keeps the focus on the list", async () => {
    const live = showLive({ sessions: saved });
    const panel = openPanel(live);
    const row = savedRow(panel, "Move the logo");

    fireEvent.click(
      within(row).getByRole("button", { name: "Delete recording" })
    );
    const asked = live.actions.remove.mock.calls.length;
    await act(async () => {
      fireEvent.click(
        within(row).getByRole("button", { name: "Delete this recording" })
      );
      await Promise.resolve();
    });
    live.report({ sessions: saved.slice(1) });

    expect(asked).toBe(0);
    expect(live.actions.remove).toHaveBeenCalledExactlyOnceWith("s2");
    expect(live.focused()?.textContent).toContain(SAVED_NAME);
  });

  it("keeps the recording in the list and says so when the delete fails", async () => {
    const live = showLive({ sessions: saved });
    live.actions.remove.mockRejectedValue(new Error("storage"));
    const row = savedRow(openPanel(live), "Move the logo");

    fireEvent.click(
      within(row).getByRole("button", { name: "Delete recording" })
    );
    fireEvent.click(
      within(row).getByRole("button", { name: "Delete this recording" })
    );

    const reason = await within(row).findByRole("alert");
    expect(reason.textContent).toContain("couldn’t delete this recording");
  });
});

describe("the recordings saved in this browser", () => {
  it("downloads the one asked for, and says so when it can’t", async () => {
    const live = showLive({ session: RECORDED, sessions: saved });
    live.actions.download.mockRejectedValue(new Error("storage"));
    const row = savedRow(openPanel(live), "Nothing said");

    fireEvent.click(within(row).getByRole("button", { name: DOWNLOAD_NAME }));

    const reason = await within(row).findByRole("alert");
    expect(reason.textContent).toContain("couldn’t make the file");
    expect(live.actions.download).toHaveBeenCalledExactlyOnceWith("s3");
  });

  it("tells an empty list from one still being read", () => {
    const live = showLive({ sessions: null });
    const list = fold(openPanel(live), SAVED_NAME);
    const reading = list.textContent;

    live.report({ sessions: [] });

    expect(reading).toContain("Looking for saved recordings");
    expect(reading).not.toContain("No saved recordings");
    expect(list.textContent).toContain("No saved recordings yet");
  });
});

describe("a recording not stored yet", () => {
  it("offers no file, since there is none to make", () => {
    const live = showLive({ session: { ...RECORDED, id: "" } });

    expect(
      within(openPanel(live)).queryByRole("button", { name: DOWNLOAD_NAME })
    ).toBeNull();
  });
});

describe("saved recordings the browser would not read", () => {
  it("says so instead of showing an empty list, and reads again when asked", () => {
    const live = showLive({ sessions: "unreadable" });
    const section = fold(openPanel(live), SAVED_NAME);

    expect(section.textContent).toContain(
      "didn’t let Retouche read the saved recordings"
    );
    fireEvent.click(within(section).getByRole("button", { name: "Try again" }));

    expect(live.actions.retry).toHaveBeenCalledOnce();
  });
});
