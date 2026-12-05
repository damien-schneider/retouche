import "../../../instrument";
import { cleanup } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { isAnyoneListening, listening } from "./testing/voice-browser";
import {
  press,
  refreshCode,
  setUpVoicePage,
  showVoicePage,
  startRecording,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();

async function reviewThenLoseIt(): Promise<void> {
  await startRecording();
  listening().conclude("the avatar is stretched");
  await wait(1500);
  await press(() => {
    voice().actions.stop();
  });
  await wait(100);
  route.server().goDown();
  cleanup();
  showVoicePage();
  await wait(100);
  route.server().comeBack();
}

describe("a new recording over a review the page could not bring back", () => {
  it("goes back to the start, not to that review, when the overlay's code refreshes before a word", async () => {
    await reviewThenLoseIt();
    await press(() => {
      voice().actions.start();
    });
    await wait(500);
    await refreshCode();

    expect(voice()).toMatchObject({ phase: "idle", session: null });
  });

  it("is the session a reload brings back once something is said", async () => {
    await reviewThenLoseIt();
    await press(() => {
      voice().actions.start();
    });
    listening().conclude("the price is too small");
    await wait(1500);
    cleanup();
    showVoicePage();
    await wait(100);

    expect(voice().session?.id).toBe("session-2");
    expect(voice().session?.passages).toHaveLength(1);
  });
});

describe("refreshing the overlay's code while recording", () => {
  it("keeps recording the same session", async () => {
    await startRecording();
    listening().conclude("the header is cramped");
    await wait(1500);
    await refreshCode();

    expect(voice().phase).toBe("recording");
    expect(isAnyoneListening()).toBeTruthy();
    expect(voice().session?.id).toBe("session-1");
  });
});
