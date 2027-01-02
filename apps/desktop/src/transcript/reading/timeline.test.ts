import { expect, test } from "vitest";

import {
  pointed,
  said,
  selected,
  started,
} from "../../../../../packages/retouche/src/server/screen/__tests__/recording-fixture";
import { readAsAgent } from "../../../../../packages/retouche/src/server/screen/seen/agent-view";
import { type TimelineRow, timelineOf } from "./timeline";

/** The rows of a recording read as the agent does. */
function rowsOf(...lines: object[]): TimelineRow[] {
  const reading = readAsAgent(
    [started(), ...lines, { type: "ended", atMs: 60_000 }]
      .map((line) => `${JSON.stringify(line)}\n`)
      .join(""),
    {
      folder: "/recordings",
      id: "one",
      isAlive: () => false,
      now: 0,
      script: "look",
    }
  );
  if ("error" in reading || !reading.view) {
    throw new Error("The recording can't be read.");
  }
  return timelineOf(reading.view);
}

/** Each row in a few words. */
function told(...lines: object[]): string[] {
  return rowsOf(...lines).map(inFewWords);
}

function inFewWords(row: TimelineRow): string {
  switch (row.kind) {
    case "passage": {
      const words = row.runs.flatMap((run) => run.words);
      const text =
        words.length === 0
          ? "(nothing)"
          : words.map((word) => word.text).join(" ");
      return `${text} <- ${row.pointed.map(({ pointed: { id } }) => id).join(" ")}`;
    }
    case "place": {
      return `in ${row.place.app.name} ${row.place.page?.url ?? ""}`.trim();
    }
    case "selection": {
      return `selected ${row.selected.text}`;
    }
  }
}

test("a sentence comes with what it points at, under where it happened", () => {
  expect(
    told(pointed("a", 1000), said("make this one bigger please", 1200))
  ).toStrictEqual(["in Dia", "make this one bigger please <- a"]);
});

test("a place is told once, until another takes over", () => {
  const page = { url: "http://localhost:3000/" };
  expect(
    told(
      pointed("a", 1000, { page }),
      said("look at this", 1100),
      { atMs: 3000, moment: "a", type: "left" },
      selected("s", 8000, "npm run dev"),
      pointed("b", 12_000, { page }),
      said("and at that", 12_100)
    )
  ).toStrictEqual([
    "in Dia http://localhost:3000/",
    "look at this <- a",
    "in Terminal",
    "selected npm run dev",
    "in Dia http://localhost:3000/",
    "and at that <- b",
  ]);
});

test("a word lasts until the next one, those heard at once share that time, and a pause is no word", () => {
  const [, row] = rowsOf(pointed("a", 900), {
    endMs: 5000,
    startMs: 1000,
    type: "said",
    words: [
      { atMs: 1000, text: "make" },
      { atMs: 1000, text: "this" },
      { atMs: 1300, text: "one" },
      { atMs: 5000, text: "bigger" },
    ],
  });
  const words =
    row?.kind === "passage" ? row.runs.flatMap((run) => run.words) : [];

  expect(
    words.map(({ fromMs, text, toMs }) => [text, fromMs, toMs])
  ).toStrictEqual([
    ["make", 1000, 1300],
    ["this", 1000, 1300],
    ["one", 1300, 2300],
    ["bigger", 5000, 5200],
  ]);
});

test("rows never overlap: a rest gives way to what comes next, a sentence keeps all its time", () => {
  const rows = rowsOf(
    pointed("a", 1000),
    selected("s1", 3000, "bun run dev"),
    { atMs: 5000, moment: "a", type: "left" },
    said("and now this other thing", 10_000),
    selected("s2", 10_400, "Error: not found")
  );

  expect(
    rows.flatMap((row) =>
      row.kind === "place" ? [] : [[row.atMs, row.span.fromMs, row.span.toMs]]
    )
  ).toStrictEqual([
    [1000, 1000, 3000],
    [3000, 3000, 3000],
    [10_000, 10_000, 11_000],
    [10_400, 11_000, 11_000],
  ]);
});

test("the wait before a row goes to the place that opens it", () => {
  const rows = rowsOf(
    pointed("a", 4000),
    said("look at this", 4000),
    said("and this", 9000)
  );

  expect(rows.map(({ gapMs, kind }) => [kind, gapMs])).toStrictEqual([
    ["place", 4000],
    ["passage", 0],
    ["passage", 4400],
  ]);
});
