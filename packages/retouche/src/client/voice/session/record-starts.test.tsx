import "../../../instrument";
import { cleanup } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { holdMicrophone, listening } from "./testing/voice-browser";
import {
  press,
  setUpVoicePage,
  showVoicePage,
  voice,
  wait,
} from "./testing/voice-page";

setUpVoicePage();

async function startRecording(): Promise<void> {
  showVoicePage();
  await press(() => {
    voice().actions.start();
  });
}

describe("counting the starts of a recording", () => {
  it("counts each time the developer starts or resumes it", async () => {
    await startRecording();
    const started = voice().recordStarts;
    await press(() => {
      voice().actions.pause();
    });
    await press(() => {
      voice().actions.resume();
    });

    expect(started).toBe(1);
    expect(voice().recordStarts).toBe(2);
  });

  it("counts the start while the microphone is still opening", async () => {
    const answer = holdMicrophone();
    showVoicePage();
    await press(() => {
      voice().actions.start();
    });
    const waiting = voice();
    answer();
    await wait(100);

    expect(waiting).toMatchObject({ phase: "starting", recordStarts: 1 });
    expect(voice()).toMatchObject({ phase: "recording", recordStarts: 1 });
  });

  it("leaves out picking the recording back up after a reload", async () => {
    await startRecording();
    listening().conclude("the hero image is cropped");
    await wait(1500);
    cleanup();
    showVoicePage();
    await wait(100);

    expect(voice().phase).toBe("recording");
    expect(voice().recordStarts).toBe(0);
  });
});
