import { expect, test } from "vitest";

import { boxIn, elementCrop } from "./element-crop";

const WINDOW = { height: 800, width: 1200, x: 100, y: 50 };

test("a small element keeps enough room around it to stay sharp", () => {
  const crop = elementCrop({ height: 20, width: 40, x: 300, y: 250 }, WINDOW);

  expect(crop?.square).toStrictEqual({
    height: 130,
    width: 130,
    x: 155,
    y: 145,
  });
});

test("only the part of an element that its window shows counts", () => {
  const crop = elementCrop({ height: 100, width: 400, x: 0, y: 0 }, WINDOW);

  expect(crop?.element).toStrictEqual({ height: 50, width: 300, x: 0, y: 0 });
});

test("an element outside its window has no crop", () => {
  expect(elementCrop({ height: 10, width: 10, x: 0, y: 0 }, WINDOW)).toBeNull();
});

test("a box is told in shares of what holds it", () => {
  expect(
    boxIn(
      { height: 10, width: 20, x: 60, y: 30 },
      { height: 100, width: 200, x: 10, y: 20 }
    )
  ).toStrictEqual({ height: "10%", left: "25%", top: "10%", width: "10%" });
});
