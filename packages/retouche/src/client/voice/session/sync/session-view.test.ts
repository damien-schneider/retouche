import { describe, expect, it } from "vitest";

import { voiceSession } from "../../testing/voice-fixture";
import { newerSession } from "./session-view";

describe("answers that arrive out of order", () => {
  it("keeps what a later write already answered", () => {
    const dismissed = voiceSession({ id: "one", revision: 5 });
    const lateUpload = voiceSession({ id: "one", revision: 4 });

    expect(newerSession(dismissed, lateUpload)).toBe(dismissed);
  });

  it("takes another session whatever its count", () => {
    const current = voiceSession({ id: "one", revision: 5 });
    const opened = voiceSession({ id: "two", revision: 0 });

    expect(newerSession(current, opened)).toBe(opened);
  });
});
