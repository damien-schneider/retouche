import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { RunActivity } from "../../session/sync/analysis-run";
import {
  fakeVoice,
  voicePassage,
  voiceSession,
} from "../../testing/voice-fixture";
import { VoiceView } from "../spots/voice-view";
import {
  RUN_DRAFTS_NAME,
  RUN_TOOLS_NAME,
  TOOL_STATE_NAMES,
} from "./run-activity";

afterEach(cleanup);

const CLAUDE = { id: "claude", name: "Claude Code" };

function activity(overrides: Partial<RunActivity> = {}): RunActivity {
  return {
    agent: CLAUDE,
    answer: "",
    model: null,
    startedAt: Date.now(),
    thinking: "",
    thinkingFrom: 0,
    tools: [],
    ...overrides,
  };
}

function showRun(first: RunActivity) {
  const fake = fakeVoice({
    analysis: { agent: CLAUDE, kind: "running" },
    session: voiceSession({ passages: [voicePassage("p1")] }),
  });
  fake.running(first);
  render(<VoiceView editor={null} voice={fake.voice} />);
  return (next: RunActivity) => {
    act(() => {
      fake.running(next);
    });
  };
}

describe("a run that is writing feedback", () => {
  it("names the agent, then the model once the agent reports it", () => {
    const update = showRun(activity());

    expect(screen.getByText(CLAUDE.name)).toBeTruthy();
    expect(screen.queryByText("Claude Sonnet 5.5")).toBeNull();

    update(activity({ model: "claude-sonnet-5-5" }));

    expect(screen.getByText("Claude Sonnet 5.5")).toBeTruthy();
  });

  it("counts the time the run has taken", () => {
    showRun(activity({ startedAt: Date.now() - 65_000 }));

    expect(document.body.textContent).toContain("1:05");
  });
});

describe("what the agent does during a run", () => {
  it("lists the tools the agent uses, telling the running one from the finished", () => {
    showRun(
      activity({
        tools: [
          { act: "read", id: "a", state: "done", title: "Read logo.svg" },
          { act: "search", id: "b", state: "running", title: 'rg "Obs"' },
        ],
      })
    );

    const [read, search] = within(
      screen.getByRole("list", { name: RUN_TOOLS_NAME })
    ).getAllByRole("listitem");

    expect(read?.textContent).toContain("Read logo.svg");
    expect(
      within(read ?? document.body).getByRole("img", {
        name: TOOL_STATE_NAMES.done,
      })
    ).toBeTruthy();
    expect(
      within(search ?? document.body).getByRole("img", {
        name: TOOL_STATE_NAMES.running,
      })
    ).toBeTruthy();
  });

  it("marks each tool with what it does, through its outcome", () => {
    const update = showRun(
      activity({
        tools: [{ act: "search", id: "b", state: "running", title: "rg Obs" }],
      })
    );
    update(
      activity({
        tools: [{ act: "search", id: "b", state: "done", title: "rg Obs" }],
      })
    );

    const [search] = within(
      screen.getByRole("list", { name: RUN_TOOLS_NAME })
    ).getAllByRole("listitem");

    expect(search?.dataset).toMatchObject({ act: "search", state: "done" });
  });
});

describe("what the agent thinks during a run", () => {
  it("shows what the agent is thinking, as it thinks", () => {
    const update = showRun(activity({ thinking: "The logo " }));
    update(activity({ thinking: "The logo looks soft at this size." }));

    expect(document.body.textContent).toContain(
      "The logo looks soft at this size."
    );
  });

  it("adds new thinking words without redrawing the ones already shown", () => {
    const update = showRun(activity({ thinking: "The logo " }));
    const logo = screen.getByText("logo");

    update(activity({ thinking: "The logo looks soft." }));

    expect(screen.getByText("logo")).toBe(logo);
    expect(screen.getByText("soft.")).toBeTruthy();
  });

  it("keeps shown thinking words in place once older thinking is let go", () => {
    const update = showRun(activity({ thinking: "The logo looks soft." }));
    const soft = screen.getByText("soft.");

    update(
      activity({ thinking: "logo looks soft. Check it.", thinkingFrom: 4 })
    );

    expect(screen.getByText("soft.")).toBe(soft);
  });
});

describe("the cards a run drafts", () => {
  it("lists each card as the agent drafts it, before the run ends", () => {
    showRun(
      activity({
        answer: String.raw`{"items":[{"id":"x","title":"Sharpen the \"Pro\" logo","detail":"…"},{"id":"y","title":"Fix the me`,
      })
    );

    const drafts = within(
      screen.getByRole("list", { name: RUN_DRAFTS_NAME })
    ).getAllByRole("listitem");

    expect(drafts.map(({ textContent }) => textContent)).toStrictEqual([
      'Sharpen the "Pro" logo',
      "Fix the me",
    ]);
  });
});
