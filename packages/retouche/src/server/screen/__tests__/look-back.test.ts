// @vitest-environment node
import { rmSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LookRequest } from "../look";
import { markIn, readAnswer } from "./read-answer";
import {
  ended,
  Recordings,
  said,
  started,
  STARTED_AT,
} from "./recording-fixture";

let recordings = new Recordings();

beforeEach(() => {
  recordings = new Recordings();
  vi.useFakeTimers({ now: STARTED_AT });
});

afterEach(() => {
  vi.useRealTimers();
});

async function read(request: Partial<LookRequest> = {}): Promise<string> {
  return await readAnswer({ ...request, folder: recordings.folder });
}

describe("an earlier conversation, asked for by its id", () => {
  it("is read with all its parts, and without the ones made since", async () => {
    recordings.write([started(), said("First.", 100), ended]);
    recordings.write(
      [started({ continues: Recordings.live }), said("Then.", 100), ended],
      Recordings.between
    );
    recordings.write(
      [started(), said("Elsewhere.", 100), ended],
      Recordings.later
    );

    const first = await read({ conversation: Recordings.live });
    const second = await read({ after: markIn(first) });

    expect(first).toContain("First.");
    expect(first).toContain("Read on with");
    expect(second).toContain("Then.");
    expect(second).not.toContain("Read on with");
  });

  it("is never replaced by the next one when nothing was said in it", async () => {
    recordings.write([started(), ended]);
    recordings.write(
      [started(), said("Elsewhere.", 100), ended],
      Recordings.later
    );

    await expect(read({ conversation: Recordings.live })).resolves.toContain(
      "Nothing new was said"
    );
  });

  it("says so once it is deleted", async () => {
    recordings.write([started(), said("Elsewhere.", 100)], Recordings.later);

    await expect(read({ conversation: Recordings.live })).resolves.toContain(
      "No recording of the conversation"
    );
  });
});

describe("when it was said", () => {
  const DAY_MS = 86_400_000;

  it("comes with the time it is now, so that an old request doesn't pass for a new one", async () => {
    recordings.write([started(), said("Bigger.", 100), ended]);
    vi.setSystemTime(STARTED_AT + 3 * DAY_MS);

    await expect(read()).resolves.toMatch(
      /recording of Dec 27, 2026, \d\d:00, finished.*\nIt is now Dec 30, 2026, \d\d:00\./
    );
  });

  it("is told of a recording under way too", async () => {
    recordings.write([started(), said("Bigger.", 100)]);
    vi.setSystemTime(STARTED_AT + 5 * 60_000);

    await expect(read()).resolves.toMatch(
      /live since Dec 27, 2026, \d\d:00, .*\nIt is now Dec 27, 2026, \d\d:05\./
    );
  });
});

describe("a recording the app deletes because nothing was said in it", () => {
  it("leaves the agent that followed it waiting for the next one", async () => {
    recordings.write([started(), said("Long ago.", 100), ended]);
    recordings.write([started()], Recordings.between);
    const after = markIn(await read({ after: markIn(await read()) }));
    rmSync(join(recordings.folder, Recordings.between), { recursive: true });

    await expect(read({ after })).resolves.toBe("none");

    recordings.write([started(), said("Now.", 100)], Recordings.later);
    await expect(read({ after })).resolves.toContain("Now.");
  });
});
