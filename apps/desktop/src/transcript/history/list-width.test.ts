import { expect, test } from "vitest";

import { allowedWidth } from "./list-width";

test.each([
  ["follows the pointer", 300.4, 300],
  ["stops while a title can still be read", 20, 180],
  ["leaves the larger part to what is read", 900, 450],
])("the list %s", (_, wanted, width) => {
  expect(allowedWidth(wanted, 1000)).toBe(width);
});
