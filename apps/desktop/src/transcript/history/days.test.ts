import { expect, test } from "vitest";

import { dayName } from "./days";

const NOW = new Date(2026, 2, 30, 0, 5).getTime();

test.each([
  ["just before midnight", new Date(2026, 2, 29, 23, 59), "Yesterday"],
  ["a few minutes ago", new Date(2026, 2, 30, 0, 1), "Today"],
  // The clocks changed that night in Europe: the day before lasted 23 hours.
  ["at the start of the day before", new Date(2026, 2, 29, 0, 0), "Yesterday"],
])("%s is told as people say it", (_, time, name) => {
  expect(dayName(time.getTime(), NOW)).toBe(name);
});

test("an older day has its date", () => {
  expect(dayName(new Date(2026, 2, 24, 12).getTime(), NOW)).toContain("24");
});
