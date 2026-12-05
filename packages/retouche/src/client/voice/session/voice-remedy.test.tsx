import "../../../instrument";
import { describe, expect, it } from "vitest";

import { listening, speakAt } from "./testing/voice-browser";
import {
  press,
  readyRoute,
  setUpVoicePage,
  showVoicePage,
  TRANSCRIBER,
  voice,
  wait,
} from "./testing/voice-page";

setUpVoicePage();

async function recordWithBrowser(): Promise<void> {
  showVoicePage(readyRoute(undefined, [TRANSCRIBER]));
  await wait(0);
  await press(() => {
    voice().actions.start();
  });
}

describe("after the browser fails to hear", () => {
  it("lets the problem go once another way to listen is picked", async () => {
    await recordWithBrowser();
    speakAt(0.6);
    await wait(6000);
    const before = voice().problem;
    await press(() => {
      voice().actions.setPreferences({
        hearing: "transcriber",
        transcriber: TRANSCRIBER.id,
      });
    });

    expect(before).toBe("speech-silent");
    expect(voice().problem).toBeNull();
  });

  it("keeps the problem while what is changed would not fix it", async () => {
    await recordWithBrowser();
    speakAt(0.6);
    await wait(6000);
    await press(() => {
      voice().actions.setPreferences({ images: 3, language: "fr-FR" });
    });

    expect(voice().problem).toBe("speech-silent");
  });

  it("lets a language problem go once another language is picked", async () => {
    await recordWithBrowser();
    await press(() => {
      listening().fail("language-not-supported");
    });
    const before = voice().problem;
    await press(() => {
      voice().actions.setPreferences({ language: "fr-FR" });
    });

    expect(before).toBe("speech-language");
    expect(voice().problem).toBeNull();
  });
});
