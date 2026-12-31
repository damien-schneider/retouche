import { expect, test } from "vitest";

import { type Beat, momentAt, msAt, nextBeat, ticksOf, yAt } from "./tape";

/** One second of voice drawn on 100 px, five of silence on 50, then another second on 20. */
const PINS = [
  { ms: 0, y: 0 },
  { ms: 1000, y: 100 },
  { ms: 6000, y: 150 },
  { ms: 7000, y: 170 },
];

function beat(text: string, fromMs: number, toMs: number): Beat {
  return { fromMs, momentId: null, text, toMs };
}

test("a moment is found where it is drawn, however much its row stretches time", () => {
  expect(yAt(PINS, 500)).toBe(50);
  expect(yAt(PINS, 3500)).toBe(125);
  expect(msAt(PINS, 125)).toBe(3500);
  expect(msAt(PINS, 160)).toBe(6500);
});

test("what is past either end is told at that end", () => {
  expect(msAt(PINS, -10)).toBe(0);
  expect(msAt(PINS, 400)).toBe(7000);
  expect(yAt(PINS, 90_000)).toBe(170);
});

test("what follows without a pause starts in its own row, not at the foot of the one above", () => {
  const pins = [
    { ms: 0, y: 0 },
    { ms: 1000, y: 40 },
    { ms: 1000, y: 60 },
    { ms: 2000, y: 100 },
  ];

  expect(yAt(pins, 1000)).toBe(60);
});

test("lines are wide where a word is heard, and only there", () => {
  const ticks = ticksOf(PINS, [beat("bigger", 0, 1000)]);
  const silent = ticks.filter(({ ms }) => ms >= 1000);
  const heard = ticks.filter(({ ms }) => ms < 1000);

  expect(new Set(silent.map(({ width }) => width)).size).toBe(1);
  expect(Math.min(...heard.map(({ width }) => width))).toBeGreaterThan(
    silent[0]!.width
  );
});

test("a pointer on the track finds the word, or the instant when nothing is said", () => {
  const beats = [beat("make", 1000, 1200), beat("this", 1200, 1500)];
  const rested = { fromMs: 2000, momentId: "a", toMs: 4000 };

  expect(momentAt(1300, beats, [rested])).toStrictEqual({
    fromMs: 1200,
    momentId: null,
    toMs: 1500,
  });
  expect(momentAt(3000, beats, [rested])).toStrictEqual({
    fromMs: 3000,
    momentId: "a",
    toMs: 3000,
  });
  expect(momentAt(9000, beats, [rested]).momentId).toBeNull();
});

test("the arrows go from word to word, from wherever the pointer left it", () => {
  const beats = [beat("make", 1000, 1200), beat("this", 1200, 1500)];

  expect(nextBeat(beats, null, 1)?.text).toBe("make");
  expect(nextBeat(beats, 1000, 1)?.text).toBe("this");
  expect(nextBeat(beats, 1400, -1)?.text).toBe("this");
  expect(nextBeat(beats, 1000, -1)).toBeUndefined();
});
