import { expect, test } from "vitest";

import type { CaptionLine } from "../app/contract.gen";
import { NOTHING_SHOWN, shownAfter } from "./shown-captions";

function line(row: number): CaptionLine {
  return {
    id: { row, sentence: 1 },
    words: [{ arrival: 0, id: 0, text: `line ${row}` }],
  };
}

test("a line that goes stays for the time it leaves", () => {
  const two = shownAfter(NOTHING_SHOWN, { lines: [line(0), line(1)] });
  const next = shownAfter(two, { lines: [line(1), line(2)] });

  expect(next.lines.map(({ id }) => id.row)).toStrictEqual([0, 1, 2]);
});

test("the last lines stay while they all fade out", () => {
  const one = shownAfter(NOTHING_SHOWN, { lines: [line(0)] });

  expect(shownAfter(one, { lines: [] })).toStrictEqual({
    isLeaving: true,
    lines: [line(0)],
  });
});

test("lines that faded out don't come back with the next words", () => {
  const faded = shownAfter(shownAfter(NOTHING_SHOWN, { lines: [line(0)] }), {
    lines: [],
  });

  expect(shownAfter(faded, { lines: [line(3)] }).lines).toStrictEqual([
    line(3),
  ]);
});
