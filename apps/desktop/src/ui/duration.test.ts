import { expect, test } from "vitest";

import { duration } from "./duration";

test.each([
  [0, "0:00"],
  [65.9, "1:05"],
  [600, "10:00"],
  [3725, "1:02:05"],
])("writes %d seconds as %s", (seconds, written) => {
  expect(duration(seconds)).toBe(written);
});
