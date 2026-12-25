import { describe, expect, it } from "vitest";

import type { ListedTranscriber } from "../../../protocol";
import {
  browseWith,
  isMicrophoneOpen,
  sayAloud,
  speakAt,
} from "../../voice/session/testing/voice-browser";
import {
  hover,
  press,
  upgradeButton,
  wait,
} from "../../voice/session/testing/voice-page";
import {
  type FakeReceiver,
  serveReceiver,
} from "../send/testing/fake-receiver";
import {
  live,
  openPage,
  putButtonOnScreen,
  record,
  reload,
  ROUTE,
  STAMP,
  stop,
  strayRequests,
} from "./testing/live-page";

const MISTRAL: ListedTranscriber = {
  id: "mistral",
  name: "Mistral",
  source: "config",
};

// Dia carries the speech API without a service behind it.
const DIA = ["Chromium", "Dia"];

function serveTranscribingRoute(): FakeReceiver {
  const route = serveReceiver(location.origin + ROUTE);
  route.transcribers = [MISTRAL];
  return route;
}

async function speak(sentence: string): Promise<void> {
  sayAloud(sentence);
  await wait(800);
  speakAt(0);
  await wait(2500);
}

async function recordInDia(): Promise<FakeReceiver> {
  browseWith(DIA);
  const route = serveTranscribingRoute();
  await openPage({ sendTo: ROUTE });
  await press(() => {
    live().actions.start();
  });
  return route;
}

describe("a recording the app's route transcribes", () => {
  it("holds what was said and the stamp of what was pointed at", async () => {
    const route = await recordInDia();
    expect(live()).toMatchObject({ isBlocked: false, language: null });

    putButtonOnScreen();
    await hover(upgradeButton());
    await speak("this button should be blue");
    await stop();

    const sent = route.sessions.get(live().session?.id ?? "");
    expect(sent?.passages[0]?.text).toBe("this button should be blue");
    expect(sent?.moments[0]?.element.stamps).toStrictEqual([STAMP]);
    expect(route.shots.size).toBe(1);
    expect(strayRequests()).toStrictEqual([]);
  });

  it("goes on after a reload", async () => {
    const route = await recordInDia();
    await speak("make it blue");
    await reload({ brands: DIA, sendTo: ROUTE });
    await wait(500);
    await speak("and larger");

    expect(live().phase).toBe("recording");
    expect(route.sessions.size).toBe(1);
    expect(live().session?.passages.map(({ text }) => text)).toStrictEqual([
      "make it blue",
      "and larger",
    ]);
  });

  it("keeps the sentence being transcribed when the person signs out", async () => {
    browseWith(DIA);
    serveTranscribingRoute();
    const signOut = await openPage({ sendTo: ROUTE });
    await press(() => {
      live().actions.start();
    });
    sayAloud("make it blue");
    await wait(800);

    signOut();
    expect(isMicrophoneOpen()).toBeFalsy();
    await wait(3000);
    await openPage({ sendTo: ROUTE });
    await wait(500);

    expect(live().session?.passages[0]?.text).toBe("make it blue");
  });
});

describe("a sentence the route could not transcribe", () => {
  it("is sent again when the network dropped it", async () => {
    const route = await recordInDia();
    route.next.transcript = ["lost"];
    await speak("make it blue");
    await wait(1000);

    expect(live().problem).toBeNull();
    expect(live().session?.passages[0]?.text).toBe("make it blue");
  });

  it("pauses the recording and says so when the provider fails", async () => {
    const route = await recordInDia();
    await speak("make it blue");
    route.next.transcript = [502];
    await speak("and larger");

    expect(live()).toMatchObject({
      phase: "paused",
      problem: "transcript-failed",
    });
    expect(live().session?.passages).toHaveLength(1);
  });
});

describe("who turns speech into text", () => {
  it.each([
    ["the route has no key", ROUTE],
    ["the site has no route", null],
  ])("is nobody when %s", async (_name, sendTo) => {
    browseWith(DIA);
    serveReceiver(location.origin + ROUTE);
    await openPage({ sendTo });

    expect(live()).toMatchObject({ isBlocked: true, problem: "unsupported" });
  });

  it("is the browser where it can, and the route is never asked", async () => {
    const route = serveTranscribingRoute();
    await openPage({ sendTo: ROUTE });
    await record("make it blue");
    await stop();

    expect(route.requests).not.toContain("transcribers");
    expect(route.requests).not.toContain("transcript");
    expect(live().language).not.toBeNull();
  });
});
