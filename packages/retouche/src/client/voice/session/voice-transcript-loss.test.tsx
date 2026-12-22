import "../../../instrument";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { ENDPOINTS, ROUTE_BASE } from "../../../protocol";
import { network } from "../../testing/network";
import {
  isMicrophoneOpen,
  sayAloud,
  speakAt,
  unplugMicrophone,
} from "./testing/voice-browser";
import { passages, speak, startListening } from "./testing/voice-listening";
import {
  press,
  readyRoute,
  refreshCode,
  setUpVoicePage,
  TRANSCRIBER,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();
const TRANSCRIBED = readyRoute(undefined, [TRANSCRIBER]);
const STREAMED = readyRoute(undefined, [
  { id: "mistral", name: "Mistral", source: "saved" },
]);

describe("a first sentence still being transcribed when recording breaks off", () => {
  it("is kept when the microphone is unplugged", async () => {
    const release = route.server().holdTranscriptOf("the logo is blurry");
    await startListening("transcriber", TRANSCRIBED);
    await speak("the logo is blurry");
    await press(unplugMicrophone);
    release();
    await wait(100);

    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice().problem).toBe("mic-missing");
    expect(isMicrophoneOpen()).toBeFalsy();
  });

  it("is kept when the overlay's code refreshes", async () => {
    const release = route.server().holdTranscriptOf("the logo is blurry");
    await startListening("transcriber", TRANSCRIBED);
    await speak("the logo is blurry");
    await refreshCode();
    release();
    await wait(100);

    expect(passages()).toStrictEqual(["the logo is blurry"]);
  });

  it("goes back to the start when it held no words", async () => {
    const release = route.server().holdTranscriptOf("");
    await startListening("transcriber", TRANSCRIBED);
    await speak("");
    await press(unplugMicrophone);
    release();
    await wait(100);

    expect(voice()).toMatchObject({
      phase: "idle",
      problem: "mic-missing",
      session: null,
    });
  });
});

describe("a streamed sentence the dev server drops", () => {
  it("keeps the words already heard when it is lost halfway", async () => {
    await startListening("transcriber", STREAMED);
    sayAloud("the logo is blurry");
    await wait(800);
    route.server().failTranscriptsWith("The stream is gone.");
    await wait(300);

    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice()).toMatchObject({
      phase: "paused",
      problem: "transcript-failed",
    });
  });

  it("keeps the words already heard when only its end is lost", async () => {
    const release = route.server().holdTranscriptOf("the logo is blurry");
    await startListening("transcriber", STREAMED);
    sayAloud("the logo is blurry");
    await wait(800);
    speakAt(0);
    await wait(2500);
    route.server().failTranscriptsWith("The stream is gone.");
    release();
    await wait(100);

    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice().problem).toBe("transcript-failed");
  });
});

describe("a dev server restarting while a sentence is sent to it", () => {
  it("transcribes the sentence once it answers again", async () => {
    await startListening("transcriber", TRANSCRIBED);
    network.use(
      http.post(
        `*${ROUTE_BASE}${ENDPOINTS.voiceTranscript}`,
        () => HttpResponse.error(),
        { once: true }
      )
    );
    await speak("the logo is blurry");
    await wait(600);

    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice()).toMatchObject({ phase: "recording", problem: null });
  });
});
