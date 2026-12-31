import { expect, test } from "vitest";

import { oneAtATime } from "./one-at-a-time";

test("what is asked during a run is done once after it, with the last value", async () => {
  const done: number[] = [];
  const ask = oneAtATime(async (value: number) => {
    await Promise.resolve();
    done.push(value);
  });

  ask(1);
  ask(2);
  ask(3);

  await expect.poll(() => done).toStrictEqual([1, 3]);
});
