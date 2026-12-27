import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { VoiceAnalysisRun, VoiceUsage } from "../../../../protocol";
import {
  fakeVoice,
  voicePassage,
  voiceRun,
  voiceSession,
} from "../../testing/voice-fixture";
import { VoiceView } from "../spots/voice-view";

afterEach(cleanup);

const COMPACT = new Intl.NumberFormat(undefined, { notation: "compact" });
const DOLLARS = new Intl.NumberFormat(undefined, {
  currency: "USD",
  maximumSignificantDigits: 2,
  style: "currency",
});

function usage(reported: Partial<VoiceUsage>): VoiceUsage {
  return {
    cachedTokens: null,
    costUsd: null,
    inputTokens: null,
    outputTokens: null,
    ...reported,
  };
}

function renderRuns(runs: VoiceAnalysisRun[]): HTMLElement {
  const session = voiceSession({
    analysis: {
      agent: { id: "claude", name: "Claude Code" },
      at: Date.now(),
      error: null,
      passageCount: 1,
      runs,
    },
    passages: [voicePassage("p1")],
  });
  return render(
    <VoiceView editor={null} voice={fakeVoice({ session }).voice} />
  ).container;
}

function runLine(): HTMLElement {
  return screen.getByRole("button", { name: /Claude Code/u });
}

// What the run line's tip says once it opens.
function shownAfter(runs: VoiceAnalysisRun[]): string {
  renderRuns(runs);
  fireEvent.click(runLine());
  return screen.getByRole("tooltip").textContent;
}

describe("the run line", () => {
  it("counts the last run's tokens in one number, leaving the detail to its tip", () => {
    const container = renderRuns([
      voiceRun({
        usage: usage({
          cachedTokens: 9800,
          inputTokens: 12_400,
          outputTokens: 860,
        }),
      }),
    ]);

    expect(runLine().textContent).toContain(`${COMPACT.format(13_260)} tokens`);
    expect(container.textContent).not.toContain(COMPACT.format(9800));
  });

  it("has no tip before the agent has run", () => {
    renderRuns([]);

    expect(screen.getByText("Claude Code")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Claude Code/u })).toBeNull();
  });
});

describe("the tokens an analysis run used", () => {
  it("shows the last run's tokens in and out, the cached share and the cost", () => {
    const shown = shownAfter([
      voiceRun({
        usage: usage({
          cachedTokens: 9800,
          costUsd: 0.042,
          inputTokens: 12_400,
          outputTokens: 860,
        }),
      }),
    ]);

    expect(shown).toContain(COMPACT.format(12_400));
    expect(shown).toContain(COMPACT.format(9800));
    expect(shown).toContain(COMPACT.format(860));
    expect(shown).toContain(DOLLARS.format(0.042));
  });

  it("leaves out what the writer did not report", () => {
    const shown = shownAfter([
      voiceRun({ usage: usage({ inputTokens: 5321, outputTokens: 77 }) }),
    ]);

    expect(shown).toContain(COMPACT.format(5321));
    expect(shown).toContain(COMPACT.format(77));
    expect(shown).not.toContain("$");
    expect(shown).not.toMatch(/cache/i);
  });

  it("says once that the writer reports no usage", () => {
    const bare = shownAfter([voiceRun({ at: 1 })]);
    cleanup();
    const twice = shownAfter([voiceRun({ at: 1 }), voiceRun({ at: 2 })]);

    expect(bare).toMatch(/doesn’t report its token usage/u);
    expect(bare).not.toMatch(/\d/u);
    expect(twice).toBe(bare);
  });
});

describe("the tokens the whole session used", () => {
  it("adds up the session once there are several runs", () => {
    const first = voiceRun({
      at: 1,
      usage: usage({ inputTokens: 1000, outputTokens: 100 }),
    });
    const second = voiceRun({
      at: 2,
      usage: usage({ inputTokens: 2000, outputTokens: 200 }),
    });

    expect(shownAfter([first])).not.toContain(COMPACT.format(3000));
    cleanup();
    const both = shownAfter([first, second]);

    expect(both).toContain(COMPACT.format(3000));
    expect(both).toContain(COMPACT.format(300));
  });

  it("marks a session total that misses runs which reported nothing", () => {
    const shown = shownAfter([
      voiceRun({ at: 1, usage: usage({ inputTokens: 1000 }) }),
      voiceRun({ at: 2 }),
      voiceRun({ at: 3, usage: usage({ inputTokens: 2000 }) }),
    ]);

    expect(shown).toContain(`${COMPACT.format(3000)}+`);
  });
});
