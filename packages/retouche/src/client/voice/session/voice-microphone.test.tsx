import "../../../instrument";
import { describe, expect, it } from "vitest";

import {
  listening,
  openMicrophones,
  plugMicrophones,
} from "./testing/voice-browser";
import { chooseHearing, clickStart } from "./testing/voice-listening";
import { press, setUpVoicePage, voice } from "./testing/voice-page";

setUpVoicePage();

const MICROPHONES = ["MacBook Pro Microphone", "Studio Display Microphone"];

async function recordFrom(microphone: string | null): Promise<void> {
  plugMicrophones(MICROPHONES, { isAllowed: true });
  await chooseHearing("browser");
  await press(() => {
    voice().actions.setPreferences({ microphone });
  });
  await clickStart();
}

describe("the microphone a session records from", () => {
  it("is the system's default until another is picked", async () => {
    await recordFrom(null);

    expect(openMicrophones()).toStrictEqual(["default"]);
    expect(listening().hears).toBe("default");
  });

  it("is the one picked, for the level and for the browser's speech service alike", async () => {
    await recordFrom("mic-2");

    expect(openMicrophones()).toStrictEqual(["mic-2"]);
    expect(listening().hears).toBe("mic-2");
  });

  it("falls back to the system's default when the one picked is unplugged", async () => {
    await recordFrom("mic-9");

    expect(openMicrophones()).toStrictEqual(["default"]);
    expect(voice().problem).toBeNull();
  });
});
