import { describe, expect, it } from "vitest";

import {
  elementLabel,
  type VoiceElement,
  voiceSessionSchema,
} from "./protocol";

const BUTTON = {
  callSite: null,
  component: null,
  componentSite: null,
  role: "button",
  tag: "button",
};

function recorded(fields: {
  ariaLabel?: string;
  placeholder?: string;
  textContent: string;
}): VoiceElement {
  return {
    ...BUTTON,
    ariaLabel: fields.ariaLabel ?? null,
    placeholder: fields.placeholder ?? null,
    textContent: fields.textContent,
  };
}

describe("naming a pointed element", () => {
  it("calls an element by its aria-label over the text it holds", () => {
    expect(
      elementLabel(recorded({ ariaLabel: "Close", textContent: "×" }))
    ).toBe("Close");
  });

  it("calls an element with an empty aria-label by its text", () => {
    expect(elementLabel(recorded({ ariaLabel: "", textContent: "Save" }))).toBe(
      "Save"
    );
  });

  it("calls a field by its placeholder", () => {
    expect(
      elementLabel(recorded({ placeholder: "Search docs", textContent: "" }))
    ).toBe("Search docs");
  });

  it("puts long text on one shortened line", () => {
    const label = elementLabel(
      recorded({ textContent: `\n  Read the docs\n\n  ${"word ".repeat(40)}` })
    );

    expect(label).toMatch(/^Read the docs word(?: word)+…$/);
    expect(label.length).toBeLessThanOrEqual(80);
  });
});

describe("reading a session recorded before the raw sources", () => {
  it("keeps the label it stored", () => {
    const session = voiceSessionSchema.parse({
      analysis: { agent: null, at: null, error: null, passageCount: 0 },
      dismissed: [],
      endedAt: null,
      feedback: [],
      folder: "/app",
      id: "v1",
      language: "en-US",
      moments: [
        {
          atMs: 0,
          durationMs: 0,
          element: { ...BUTTON, text: "Save" },
          id: "m1",
          kind: "point",
          page: "/",
          rect: { height: 20, width: 60, x: 0, y: 0 },
          shotId: null,
        },
      ],
      origin: "http://localhost:3000",
      passages: [],
      shots: [],
      startedAt: 0,
    });

    expect(
      session.moments.map(({ element }) => elementLabel(element))
    ).toStrictEqual(["Save"]);
  });
});
