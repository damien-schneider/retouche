import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  SAVED_SESSIONS_NAME,
  TRY_AGAIN_NAME,
} from "../../../voice/view/history/session-history";
import {
  BACK_TO_SESSION_NAME,
  SESSIONS_NAME,
} from "../../../voice/view/spots/voice-head";
import type { LiveListenerProblem } from "../../live";
import {
  liveSummary,
  openPanel,
  RECORDED,
  type ShownLive,
  showLive,
} from "../testing/fake-live";
import {
  AGENT_NAME,
  DISCONNECT_NAME,
  listenCommand,
  WHERE_NAME,
} from "./agent/agent-section";
import { CODE_NAME, CONNECT_NAME } from "./agent/code-form";
import { DOWNLOAD_NAME } from "./download-button";

beforeAll(() => {
  // jsdom lays nothing out, so it has nothing to scroll.
  Object.assign(Element.prototype, { scrollIntoView: () => {} });
});

afterEach(cleanup);

function whereButton(panel: HTMLElement): HTMLElement {
  return within(panel).getByRole("button", {
    name: new RegExp(`^${WHERE_NAME}`, "u"),
  });
}

/** The tray that says who gets the session, opened from the composer. */
async function openWhere(live: ShownLive): Promise<HTMLElement> {
  const panel = openPanel(live);
  fireEvent.click(whereButton(panel));
  return await within(panel).findByRole("dialog", { name: WHERE_NAME });
}

/** The saved sessions, opened from the panel's head. */
function openSessions(live: ShownLive): HTMLElement {
  const panel = openPanel(live);
  fireEvent.click(within(panel).getByRole("button", { name: SESSIONS_NAME }));
  return panel;
}

function savedRow(panel: HTMLElement, label: string): HTMLElement {
  const row = within(panel).getByText(label).closest("li");
  if (row === null) {
    throw new TypeError(`${label} is not in the list`);
  }
  return row;
}

describe("sending to a coding agent", () => {
  it("gives the command for this very site, and connects with its code", async () => {
    const live = showLive();
    const tray = await openWhere(live);

    fireEvent.change(within(tray).getByLabelText(CODE_NAME), {
      target: { value: "  K7QM " },
    });
    fireEvent.click(within(tray).getByRole("button", { name: CONNECT_NAME }));

    expect(listenCommand()).toBe(
      "npx retouche-dev listen http://localhost:3000"
    );
    expect(within(tray).getByText(listenCommand())).toBeTruthy();
    expect(live.actions.connect).toHaveBeenCalledExactlyOnceWith("K7QM");
  });

  it("never asks the computer with a blank code", async () => {
    const live = showLive();
    const tray = await openWhere(live);

    fireEvent.change(within(tray).getByLabelText(CODE_NAME), {
      target: { value: "   " },
    });
    fireEvent.click(within(tray).getByRole("button", { name: CONNECT_NAME }));

    expect(live.actions.connect).not.toHaveBeenCalled();
  });

  it.each([
    { isSentToSite: false, reported: {}, who: "This browser" },
    { isSentToSite: true, reported: {}, who: "Site’s team" },
    {
      isSentToSite: true,
      reported: { listener: { hasAgent: true, kind: "connected" } },
      who: "Coding agent",
    },
    {
      isSentToSite: false,
      reported: { listener: { kind: "off", problem: "gone" } },
      who: "Disconnected",
    },
  ] as const)(
    "says who gets the session without opening anything: $who",
    ({ isSentToSite, reported, who }) => {
      const panel = openPanel(showLive(reported, { isSentToSite }));

      expect(whereButton(panel).textContent).toContain(who);
    }
  );
});

describe("a connection that did not work or was lost", () => {
  it("ties a wrong code to its field", async () => {
    const live = showLive({ listener: { kind: "off", problem: "wrong-code" } });
    const field = within(await openWhere(live)).getByLabelText(CODE_NAME);
    const reason = live.overlay.querySelector(
      `[id="${field.getAttribute("aria-describedby")}"]`
    );

    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(reason?.textContent).toContain("didn’t match");
  });

  it("offers the file, which works in every browser, when nothing answers", async () => {
    const live = showLive({
      listener: { kind: "off", problem: "unreachable" },
      session: RECORDED,
    });
    const tray = await openWhere(live);

    const reasons = within(within(tray).getByRole("alert"))
      .getAllByRole("listitem")
      .map((reason) => reason.textContent);
    expect(reasons).toStrictEqual([
      expect.stringContaining("isn’t running"),
      expect.stringContaining("Chrome"),
      expect.stringContaining("Safari"),
    ]);
    expect(within(tray).getByText("npx retouche-dev open <file>")).toBeTruthy();
    await act(async () => {
      fireEvent.click(
        within(tray).getByRole("button", { name: DOWNLOAD_NAME })
      );
      await Promise.resolve();
    });
    expect(live.actions.download).toHaveBeenCalledExactlyOnceWith(RECORDED.id);
  });

  it.each<LiveListenerProblem>(["unreachable", "wrong-code", "gone"])(
    "leaves the code to enter again after the problem %s",
    async (problem) => {
      const tray = await openWhere(
        showLive({ listener: { kind: "off", problem } })
      );

      expect(within(tray).getByRole("alert")).toBeTruthy();
      expect(within(tray).getByLabelText(CODE_NAME)).toBeTruthy();
    }
  );
});

describe("a connection that works", () => {
  it("points to the prompt in the terminal only while no agent follows", async () => {
    const live = showLive({ listener: { hasAgent: false, kind: "connected" } });
    const tray = await openWhere(live);
    const agent = within(tray).getByRole("region", { name: AGENT_NAME });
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
  liveSummary("s3", { label: "" }),
];

describe("opening a saved session", () => {
  it("shows it in place of the list", async () => {
    const live = showLive({ sessions: saved });
    const panel = openSessions(live);

    await act(async () => {
      fireEvent.click(within(panel).getByText("Move the logo"));
      await Promise.resolve();
    });

    expect(live.actions.openSession).toHaveBeenCalledExactlyOnceWith("s2");
    expect(
      within(panel).queryByRole("list", { name: SAVED_SESSIONS_NAME })
    ).toBeNull();
  });

  it("stays on the list and says so when the browser can't read it", async () => {
    const live = showLive({ sessions: saved });
    live.actions.openSession.mockResolvedValue("failed");
    const panel = openSessions(live);

    fireEvent.click(within(panel).getByText("Move the logo"));

    const notice = await within(panel).findByText(/didn’t let Retouche open/);
    expect(notice.getAttribute("role")).toBe("status");
    expect(savedRow(panel, "Move the logo")).toBeTruthy();
  });

  it("leaves the list on Escape before it leaves the panel", () => {
    const live = showLive({ sessions: saved });
    const panel = openSessions(live);

    fireEvent.keyDown(
      within(panel).getByRole("button", { name: BACK_TO_SESSION_NAME }),
      { key: "Escape" }
    );
    const afterOne = panel.hasAttribute("inert");
    fireEvent.keyDown(
      within(panel).getByRole("button", { name: SESSIONS_NAME }),
      {
        key: "Escape",
      }
    );

    expect(afterOne).toBeFalsy();
    expect(panel.hasAttribute("inert")).toBeTruthy();
  });
});

describe("deleting a saved session", () => {
  it("deletes one only on the second press, then keeps the focus on the list", async () => {
    const live = showLive({ sessions: saved });
    const panel = openSessions(live);
    const row = savedRow(panel, "Move the logo");

    fireEvent.click(
      within(row).getByRole("button", { name: "Delete session" })
    );
    const asked = live.actions.remove.mock.calls.length;
    await act(async () => {
      fireEvent.click(
        within(row).getByRole("button", { name: "Delete this session" })
      );
      await Promise.resolve();
    });
    live.report({ sessions: saved.slice(1) });

    expect(asked).toBe(0);
    expect(live.actions.remove).toHaveBeenCalledExactlyOnceWith("s2");
    expect(live.focused()?.getAttribute("aria-label")).toBe(SESSIONS_NAME);
  });

  it("keeps it in the list and says so when the delete fails", async () => {
    const live = showLive({ sessions: saved });
    live.actions.remove.mockRejectedValue(new Error("storage"));
    const row = savedRow(openSessions(live), "Move the logo");

    fireEvent.click(
      within(row).getByRole("button", { name: "Delete session" })
    );
    fireEvent.click(
      within(row).getByRole("button", { name: "Delete this session" })
    );

    const reason = await within(row).findByRole("alert");
    expect(reason.textContent).toContain("couldn’t delete this session");
  });
});

describe("the sessions saved in this browser", () => {
  it("downloads the one asked for, and says so when it can’t", async () => {
    const live = showLive({ session: RECORDED, sessions: saved });
    live.actions.download.mockRejectedValue(new Error("storage"));
    const row = savedRow(openSessions(live), "Nothing said");

    fireEvent.click(within(row).getByRole("button", { name: DOWNLOAD_NAME }));

    const reason = await within(row).findByRole("alert");
    expect(reason.textContent).toContain("couldn’t make the file");
    expect(live.actions.download).toHaveBeenCalledExactlyOnceWith("s3");
  });

  it("tells an empty list from one still being read", () => {
    const live = showLive({ sessions: null });
    const panel = openSessions(live);
    const reading = panel.textContent;

    live.report({ sessions: [] });

    expect(reading).toContain("Loading sessions");
    expect(reading).not.toContain("No saved sessions");
    expect(panel.textContent).toContain("No saved sessions yet");
  });

  it("says when the browser would not read them, and reads again when asked", () => {
    const live = showLive({ sessions: "unreadable" });
    const panel = openSessions(live);

    expect(within(panel).getByRole("alert").textContent).toContain(
      "couldn’t read your saved sessions"
    );
    fireEvent.click(
      within(panel).getByRole("button", { name: TRY_AGAIN_NAME })
    );

    expect(live.actions.retry).toHaveBeenCalledOnce();
  });
});

describe("a session not stored yet", () => {
  it("offers no file, since there is none to make", async () => {
    const live = showLive({ session: { ...RECORDED, id: "" } });

    expect(
      within(await openWhere(live)).queryByRole("button", {
        name: DOWNLOAD_NAME,
      })
    ).toBeNull();
  });
});
