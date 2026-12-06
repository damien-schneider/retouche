import "../../../instrument";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ENDPOINTS } from "../../../protocol";
import { voiceTranscriptRequestSchema } from "../../../voice/transcription-wire";
import { breakRecorders } from "./testing/fake-media-recorder";
import {
  isMicrophoneOpen,
  sayAloud,
  sayQuietly,
  unplugMicrophone,
  speakAt,
  stallAudio,
} from "./testing/voice-browser";
import {
  chooseHearing,
  clickStart,
  passages,
  speak,
  startListening,
} from "./testing/voice-listening";
import {
  hover,
  press,
  readyRoute,
  setUpVoicePage,
  TRANSCRIBER,
  upgradeButton,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();
const TRANSCRIBED = readyRoute(undefined, [TRANSCRIBER]);
const STREAMED = readyRoute(undefined, [
  { id: "mistral", name: "Mistral", source: "saved" },
]);

function linkedTexts(index: number): string[] {
  const session = voice().session;
  const passage = session?.passages[index];
  return (passage?.momentIds ?? []).map(
    (id) =>
      session?.moments.find((moment) => moment.id === id)?.element.text ?? ""
  );
}

describe("through the configured transcriber", () => {
  it("turns each sentence into a passage", async () => {
    await startListening("transcriber", TRANSCRIBED);
    await speak("the logo is blurry");
    await speak("make the footer sticky");

    expect(passages()).toStrictEqual([
      "the logo is blurry",
      "make the footer sticky",
    ]);
  });

  it("keeps the spoken order when a later sentence comes back first", async () => {
    const release = route.server().holdTranscriptOf("the logo is blurry");
    await startListening("transcriber", TRANSCRIBED);
    await speak("the logo is blurry");
    await speak("make the footer sticky");
    const beforeRelease = passages();
    release();
    await wait(100);

    expect(beforeRelease).toStrictEqual([]);
    expect(passages()).toStrictEqual([
      "the logo is blurry",
      "make the footer sticky",
    ]);
    const [first, second] = voice().session?.passages ?? [];
    expect(first?.startMs).toBeLessThan(second?.startMs ?? 0);
  });

  it("tells the transcriber the language the developer chose", async () => {
    await chooseHearing("transcriber", TRANSCRIBED);
    await press(() => {
      voice().actions.setPreferences({ language: "fr-FR" });
    });
    await clickStart();
    await speak("le logo est flou");

    const sent = route
      .server()
      .calls.filter(({ path }) => path === ENDPOINTS.voiceTranscript)
      .map(({ body }) => voiceTranscriptRequestSchema.parse(body).language);
    expect(sent).toStrictEqual(["fr"]);
  });
});

describe("through a key that streams the words as they are said", () => {
  it("shows the words while the sentence is said, then keeps the sentence", async () => {
    await startListening("transcriber", STREAMED);
    sayAloud("the logo is blurry");
    await wait(800);
    const whileSaid = voice().feed.read().interim;
    speakAt(0);
    await wait(2500);

    expect(whileSaid).toBe("the logo is blurry");
    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice().feed.read().interim).toBe("");
  });

  it("keeps the words in view until the sentence they make is kept", async () => {
    await startListening("transcriber", STREAMED);
    const release = route.server().holdTranscriptOf("the logo is blurry");
    sayAloud("the logo is blurry");
    await wait(800);
    speakAt(0);
    await wait(2500);
    const whileKept = voice().feed.read().interim;
    const keptBefore = passages();
    release();
    await wait(100);

    expect(keptBefore).toStrictEqual([]);
    expect(whileKept).toBe("the logo is blurry");
    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice().feed.read().interim).toBe("");
  });

  it("keeps each sentence apart, in the order said", async () => {
    await startListening("transcriber", STREAMED);
    await speak("the logo is blurry");
    await speak("make the footer sticky");

    expect(passages()).toStrictEqual([
      "the logo is blurry",
      "make the footer sticky",
    ]);
  });

  it("keeps streaming on a page whose labels run too long to prime it", async () => {
    render(<a href="#long">{`https://example.com/${"a".repeat(120)}`}</a>);
    await startListening("transcriber", STREAMED);
    await speak("the logo is blurry");

    expect(passages()).toStrictEqual(["the logo is blurry"]);
    expect(voice().problem).toBeNull();
  });
});

describe("when a key that streams cannot hear", () => {
  it("shows the problem while the sentence is still being said", async () => {
    route.server().failTranscriptsWith("Mistral refused the key.");
    await startListening("transcriber", STREAMED);
    sayAloud("the logo is blurry");
    await wait(800);
    const whileSaid = voice().problem;
    speakAt(0);
    await wait(2500);

    expect(whileSaid).toBe("transcript-failed");
    expect(passages()).toStrictEqual([]);
  });

  it("asks for a reload when the browser’s audio never opens", async () => {
    stallAudio();
    await startListening("transcriber", STREAMED);
    await wait(5000);

    expect(voice()).toMatchObject({ phase: "idle", problem: "audio-failed" });
  });
});

describe("cutting sentences apart", () => {
  it("keeps pointing within a sentence whole when an earlier sentence comes back late", async () => {
    const release = route.server().holdTranscriptOf("the price is wrong");
    await startListening("transcriber", TRANSCRIBED);
    await speak("the price is wrong");
    sayAloud("this button is too small");
    await hover(upgradeButton());
    release();
    await hover(screen.getByRole("heading"));
    await hover(upgradeButton());
    speakAt(0);
    await wait(2500);

    expect(passages()).toHaveLength(2);
    expect(
      linkedTexts(1).filter((text) => text === upgradeButton().textContent)
    ).toHaveLength(1);
  });

  it("keeps the first quiet word said just before a loud sentence", async () => {
    await startListening("transcriber", TRANSCRIBED);
    await wait(2010);
    sayQuietly("so");
    await wait(40);
    sayAloud("the logo is blurry");
    await wait(800);
    speakAt(0);
    await wait(2500);

    expect(passages()).toStrictEqual(["so the logo is blurry"]);
  });

  it("skips sounds that carry no words", async () => {
    await startListening("transcriber", TRANSCRIBED);
    await speak("");
    await speak("the logo is blurry");

    expect(passages()).toStrictEqual(["the logo is blurry"]);
  });
});

describe("when the transcriber cannot hear", () => {
  it("shows the problem when the transcriber fails", async () => {
    route.server().failTranscriptsWith("The transcriber refused the key.");
    await startListening("transcriber", TRANSCRIBED);
    await speak("the logo is blurry");

    expect(voice().problem).toBe("transcript-failed");
    expect(passages()).toStrictEqual([]);
  });

  it("says the microphone is gone when it is unplugged", async () => {
    await startListening("transcriber", TRANSCRIBED);
    await press(unplugMicrophone);

    expect(voice().problem).toBe("mic-missing");
  });

  it("says the microphone is gone when it can no longer record", async () => {
    await startListening("transcriber", TRANSCRIBED);
    breakRecorders();
    await wait(2500);

    expect(voice().problem).toBe("mic-missing");
  });
});

describe("moving on while the last sentence is still being transcribed", () => {
  it.each([
    {
      moveOn: () => {
        voice().actions.newSession();
      },
      what: "a new session begins",
    },
    {
      moveOn: () => {
        voice().actions.start();
      },
      what: "the next recording starts",
    },
  ])(
    "keeps the sentence, the end and the feedback when $what",
    async ({ moveOn }) => {
      const release = route.server().holdTranscriptOf("the logo is blurry");
      await startListening("transcriber", TRANSCRIBED);
      await speak("the logo is blurry");
      await press(() => {
        voice().actions.stop();
      });
      await press(moveOn);
      release();
      await wait(100);

      const ended = route.server().sessions.get("session-1");
      expect(ended?.passages.map(({ text }) => text)).toStrictEqual([
        "the logo is blurry",
      ]);
      expect(ended?.endedAt).toStrictEqual(expect.any(Number));
      expect(ended?.feedback).toHaveLength(1);
    }
  );
});

describe("a sentence that fails to transcribe once recording is over", () => {
  it.each([
    {
      end: () => {
        voice().actions.pause();
      },
      phase: "paused",
    },
    {
      end: () => {
        voice().actions.stop();
      },
      phase: "idle",
    },
  ])(
    "is still reported, leaving the session $phase",
    async ({ end, phase }) => {
      const release = route.server().holdTranscriptOf("the logo is blurry");
      await startListening("transcriber", TRANSCRIBED);
      await speak("the logo is blurry");
      route.server().failTranscriptsWith("Too many requests.");
      await press(end);
      release();
      await wait(100);

      expect(voice()).toMatchObject({ phase, problem: "transcript-failed" });
    }
  );
});

describe("recording again before the last sentence is transcribed", () => {
  it.each([
    {
      end: () => {
        voice().actions.stop();
      },
      how: "stopped",
    },
    {
      end: () => {
        voice().actions.pause();
      },
      how: "paused",
    },
  ])(
    "reports the lost sentence instead of listening on after it was $how",
    async ({ end }) => {
      const release = route.server().holdTranscriptOf("the logo is blurry");
      await startListening("transcriber", TRANSCRIBED);
      await speak("the logo is blurry");
      route.server().failTranscriptsWith("Too many requests.");
      await press(end);
      await press(() => {
        voice().actions.resume();
      });
      release();
      await wait(100);

      expect(voice()).toMatchObject({
        phase: "idle",
        problem: "transcript-failed",
        session: null,
      });
      expect(isMicrophoneOpen()).toBeFalsy();
    }
  );
});
