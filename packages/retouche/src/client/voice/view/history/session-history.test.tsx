import "../../../../instrument";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ENDPOINTS, type VoiceSession } from "../../../../protocol";
import type { RefreshRoute } from "../../../route/use-dev-route";
import { focusedIn } from "../../../testing/layer-page";
import { COPY_ALL_NAME } from "../../feedback/copy/copy-button";
import {
  readyRoute,
  setUpVoicePage,
  wait,
} from "../../session/testing/voice-page";
import {
  voiceFeedback,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import { useVoice } from "../../use-voice";
import {
  BACK_TO_SESSION_NAME,
  BACK_TO_START_NAME,
  SESSIONS_NAME,
} from "../spots/voice-head";
import { VoiceHarness } from "../testing/voice-harness";
import { KEEP_NAME } from "./delete-control";
import { SAVED_SESSIONS_NAME, TRY_AGAIN_NAME } from "./session-history";

const route = setUpVoicePage();
const READY = readyRoute();

const DELETE_SESSION_NAME = "Delete session";
const CONFIRM_DELETE_NAME = "Delete this session";

function VoicePlace() {
  const voice = useVoice({
    components: [],
    isOffered: true,
    isShown: true,
    refreshRoute: vi.fn<RefreshRoute>(),
    route: READY,
  });
  return <VoiceHarness voice={voice} />;
}

function pastSession(id: string, said: string, startedAt: number) {
  return voiceSession({
    feedback: [voiceFeedback(`${id}-f`, { title: `Fix: ${said}` })],
    folder: `/data/${id}`,
    id,
    passages: [voicePassage(`${id}-p`, { text: said })],
    startedAt,
  });
}

const HEADER = pastSession("past-1", "the header feels heavy", 1000);
const BUTTON = pastSession("past-2", "the save button is grey", 2000);

async function showPlace(...sessions: VoiceSession[]): Promise<void> {
  for (const session of sessions) {
    route.server().sessions.set(session.id, session);
  }
  render(<VoicePlace />);
  await wait(50);
}

function savedRows(): HTMLElement[] {
  const list = screen.queryByRole("list", { name: SAVED_SESSIONS_NAME });
  return list ? within(list).getAllByRole("listitem") : [];
}

function historyToggle(): HTMLElement {
  return screen.getByRole("button", { name: SESSIONS_NAME });
}

async function openHistory(): Promise<HTMLElement[]> {
  fireEvent.click(historyToggle());
  await wait(50);
  return savedRows();
}

function rowSaying(said: string): HTMLElement {
  const row = savedRows().find((item) => item.textContent.includes(said));
  if (!row) {
    throw new Error(`No saved session says "${said}"`);
  }
  return row;
}

async function openSaying(said: string): Promise<void> {
  fireEvent.click(
    within(rowSaying(said)).getByRole("button", { name: new RegExp(said) })
  );
  await wait(100);
}

describe("reopening a past session", () => {
  it("is offered from a button that says Sessions in words", async () => {
    await showPlace(HEADER);

    expect(historyToggle().textContent).toBe(SESSIONS_NAME);
  });

  it("shows its feedback and Copy all", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    await openSaying("the header feels heavy");

    expect(screen.getByText("Fix: the header feels heavy")).toBeTruthy();
    expect(screen.queryByText("Fix: the save button is grey")).toBeNull();
    expect(screen.getByRole("button", { name: COPY_ALL_NAME })).toBeTruthy();
  });

  it("keeps it in the history after going back to the start, without deleting anything", async () => {
    await showPlace(HEADER);
    await openHistory();
    await openSaying("the header feels heavy");
    fireEvent.click(screen.getByRole("button", { name: BACK_TO_START_NAME }));
    await wait(50);

    expect(screen.queryByText("Fix: the header feels heavy")).toBeNull();
    await expect(openHistory()).resolves.toHaveLength(1);
    expect(route.server().sessions.has(HEADER.id)).toBeTruthy();
    expect(
      route
        .server()
        .calls.filter(({ path }) => path.endsWith(ENDPOINTS.voiceHistory))
        .every(({ method }) => method === "GET")
    ).toBeTruthy();
  });
});

describe("a saved session that can't open right away", () => {
  it("opens one session at a time, the first one pressed", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    const other = within(rowSaying("the save button is grey")).getByRole(
      "button",
      { name: /the save button is grey/ }
    );
    fireEvent.click(
      within(rowSaying("the header feels heavy")).getByRole("button", {
        name: /the header feels heavy/,
      })
    );
    fireEvent.click(other);
    await wait(200);

    expect(screen.getByText("Fix: the header feels heavy")).toBeTruthy();
    expect(
      route
        .server()
        .calls.some(({ search }) => search.get("session") === BUTTON.id)
    ).toBeFalsy();
  });

  it("says when a session's files are gone and drops it from the list", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    route.server().sessions.delete(HEADER.id);
    await openSaying("the header feels heavy");

    expect(screen.getByRole("status").textContent).toMatch(/\S/);
    expect(savedRows()).toHaveLength(1);
  });

  it("keeps the list in place when the dev server can't be reached to open one", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    route.server().goDown();
    await openSaying("the header feels heavy");

    expect(screen.getByRole("status").textContent).toMatch(/dev server/u);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(savedRows()).toHaveLength(2);
  });
});

describe("deleting from the history", () => {
  it("asks first, and Keep leaves the session alone", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    const row = rowSaying("the header feels heavy");
    fireEvent.click(
      within(row).getByRole("button", { name: DELETE_SESSION_NAME })
    );
    fireEvent.click(within(row).getByRole("button", { name: KEEP_NAME }));
    await wait(50);

    expect(route.server().sessions.size).toBe(2);
    expect(savedRows()).toHaveLength(2);
    expect(focusedIn(row) ?? document.activeElement).toBe(
      within(row).getByRole("button", { name: DELETE_SESSION_NAME })
    );
  });
});

describe("a delete on its way", () => {
  it("asks the server once when pressed twice, with no Keep left to press", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    const row = rowSaying("the header feels heavy");
    fireEvent.click(
      within(row).getByRole("button", { name: DELETE_SESSION_NAME })
    );
    const confirm = within(row).getByRole("button", {
      name: CONFIRM_DELETE_NAME,
    });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(within(row).queryByRole("button", { name: KEEP_NAME })).toBeNull();
    await wait(50);

    expect(
      route
        .server()
        .calls.filter(
          ({ method, path }) =>
            method === "POST" && path === ENDPOINTS.voiceHistory
        )
    ).toHaveLength(1);
    expect(savedRows()).toHaveLength(1);
  });
});

describe("a deleted session", () => {
  it("is the only one removed", async () => {
    await showPlace(HEADER, BUTTON);
    await openHistory();
    const row = rowSaying("the header feels heavy");
    fireEvent.click(
      within(row).getByRole("button", { name: DELETE_SESSION_NAME })
    );
    fireEvent.click(
      within(row).getByRole("button", { name: CONFIRM_DELETE_NAME })
    );
    await wait(50);

    expect([...route.server().sessions.keys()]).toStrictEqual([BUTTON.id]);
    expect(savedRows()).toHaveLength(1);
  });

  it("returns to the start screen when the open session is deleted", async () => {
    await showPlace(HEADER);
    await openHistory();
    await openSaying("the header feels heavy");
    await openHistory();
    const row = rowSaying("the header feels heavy");
    fireEvent.click(
      within(row).getByRole("button", { name: DELETE_SESSION_NAME })
    );
    fireEvent.click(
      within(row).getByRole("button", { name: CONFIRM_DELETE_NAME })
    );
    await wait(50);

    expect(route.server().sessions.size).toBe(0);
    expect(screen.queryByText("Fix: the header feels heavy")).toBeNull();
    expect(screen.queryByRole("button", { name: COPY_ALL_NAME })).toBeNull();
  });
});

describe("the history list", () => {
  it("says when nothing is saved yet", async () => {
    await showPlace();
    await openHistory();

    expect(savedRows()).toHaveLength(0);
    expect(screen.getByText(/no saved sessions/iu)).toBeTruthy();
  });

  it("lists many sessions, newest first", async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      pastSession(`past-${index}`, `remark number ${index}`, index * 1000)
    );
    await showPlace(...many);
    const rows = await openHistory();

    expect(rows).toHaveLength(30);
    expect(rows[0]?.textContent).toContain("remark number 29");
  });

  it("says when the history can't be read, and tries again", async () => {
    await showPlace(HEADER);
    route.server().goDown();
    await openHistory();

    expect(screen.getByRole("alert")).toBeTruthy();

    route.server().comeBack();
    fireEvent.click(screen.getByRole("button", { name: TRY_AGAIN_NAME }));
    await wait(50);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(savedRows()).toHaveLength(1);
  });
});

describe("a history still loading, or left empty", () => {
  it("says the history is empty once its own files are gone", async () => {
    await showPlace(HEADER);
    await openHistory();
    await openSaying("the header feels heavy");
    route.server().sessions.delete(HEADER.id);
    await openHistory();

    expect(savedRows()).toHaveLength(0);
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: BACK_TO_SESSION_NAME }));

    expect(screen.getByText("Fix: the header feels heavy")).toBeTruthy();
  });
});
