import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { VoiceAnalysisRun, VoiceUsage } from "../../../../protocol";
import { VoiceView } from "../../voice-view";
import {
  fakeVoice,
  voicePassage,
  voiceRun,
  voiceSession,
} from "../voice-fixture";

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

function shownAfter(runs: VoiceAnalysisRun[]): string {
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
  const { container } = render(
    <VoiceView editor={null} voice={fakeVoice({ session }).voice} />
  );
  fireEvent.click(
    screen.getByRole("button", { expanded: false, name: /Claude Code/u })
  );
  return container.textContent;
}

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
    const none = shownAfter([]);
    cleanup();
    const bare = shownAfter([voiceRun({ at: 1 })]);
    cleanup();
    const twice = shownAfter([voiceRun({ at: 1 }), voiceRun({ at: 2 })]);

    expect(bare.length).toBeGreaterThan(none.length);
    expect(bare.match(/\d/g)).toStrictEqual(none.match(/\d/g));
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
