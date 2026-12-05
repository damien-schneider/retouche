import "../../../instrument";
import { cleanup } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { listening } from "./testing/voice-browser";
import {
  press,
  setUpVoicePage,
  showSession,
  showVoicePage,
  startRecording,
  voice,
  wait,
} from "./testing/voice-page";

setUpVoicePage();

const MINUTE = 60_000;

async function recordASentence(): Promise<void> {
  await startRecording();
  listening().conclude("the avatar is stretched");
  await wait(1500);
}

async function finishASession(): Promise<void> {
  await recordASentence();
  await press(() => {
    voice().actions.stop();
  });
  await wait(100);
}

async function leaveSessionFor(ms: number): Promise<void> {
  await showSession(false);
  await wait(ms);
  await showSession(true);
}

async function reload(): Promise<void> {
  cleanup();
  showVoicePage();
  await wait(100);
}

describe("coming back to Session", () => {
  it("opens on a new session once the last one was left for a long while", async () => {
    await finishASession();
    await leaveSessionFor(16 * MINUTE);
    expect(voice().phase).toBe("idle");
    expect(voice().session).toBeNull();
  });

  it("is still on the session left a moment ago", async () => {
    await finishASession();
    await leaveSessionFor(5 * MINUTE);
    expect(voice().session?.passages).toHaveLength(1);
  });

  it("counts the time away from when it was last on screen, not from when it ended", async () => {
    await finishASession();
    await wait(14 * MINUTE);
    await leaveSessionFor(5 * MINUTE);
    expect(voice().session?.passages).toHaveLength(1);
  });

  it("counts a glance as being back on it", async () => {
    await finishASession();
    await leaveSessionFor(14 * MINUTE);
    await wait(5000);
    await leaveSessionFor(14 * MINUTE);
    expect(voice().session?.passages).toHaveLength(1);
  });

  it("keeps a paused recording however long it was left", async () => {
    await recordASentence();
    await press(() => {
      voice().actions.pause();
    });
    await leaveSessionFor(16 * MINUTE);
    expect(voice().phase).toBe("paused");
    expect(voice().session?.passages).toHaveLength(1);
  });
});

describe("reloading the page", () => {
  it("brings back the session on screen, however long it was read", async () => {
    await finishASession();
    await wait(16 * MINUTE);
    await reload();
    expect(voice().session?.passages).toHaveLength(1);
  });

  it("opens on a new session when the last one was left long before", async () => {
    await finishASession();
    await showSession(false);
    await wait(16 * MINUTE);
    await reload();
    expect(voice().session).toBeNull();
  });
});
