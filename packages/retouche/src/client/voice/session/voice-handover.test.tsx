import "../../../instrument";
import { act, cleanup, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { elementLabel } from "../../../protocol";
import { isAnyoneListening, listening } from "./testing/voice-browser";
import { passages } from "./testing/voice-listening";
import {
  hover,
  press,
  recordSaying,
  setUpVoicePage,
  showVoicePage,
  startRecording,
  upgradeButton,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();

function storedByTheTab(): [string, string][] {
  return Array.from({ length: sessionStorage.length }, (_, index) => {
    const key = sessionStorage.key(index) ?? "";
    return [key, sessionStorage.getItem(key) ?? ""];
  });
}

// The next page only gets what the tab stored: whatever the old one does later never happened.
async function loadPageWith(stored: [string, string][]): Promise<void> {
  cleanup();
  sessionStorage.clear();
  for (const [key, value] of stored) {
    sessionStorage.setItem(key, value);
  }
  showVoicePage();
  await wait(100);
}

async function reload(): Promise<void> {
  act(() => {
    fireEvent(window, new Event("pagehide"));
  });
  await loadPageWith(storedByTheTab());
}

function savedTexts(id: string): string[] | undefined {
  return route
    .server()
    .sessions.get(id)
    ?.passages.map(({ text }) => text);
}

describe("reloading before the dev server saved what was said", () => {
  it("keeps every sentence and saves it once the dev server is back", async () => {
    await recordSaying("the header is cramped");
    route.server().goDown();
    await hover(upgradeButton());
    listening().conclude("this button is too small");
    await wait(1500);
    route.server().comeBack();
    await reload();
    await wait(1500);

    expect(voice()).toMatchObject({ phase: "recording", problem: null });
    expect(passages()).toStrictEqual([
      "the header is cramped",
      "this button is too small",
    ]);
    expect(savedTexts("session-1")).toStrictEqual(passages());
    const pointed = voice().session?.moments.map(({ element }) =>
      elementLabel(element)
    );
    expect(pointed).toContain("Upgrade");
  });

  it("keeps a sentence cut in the middle", async () => {
    await startRecording();
    listening().say("the footer links are");
    await reload();
    await wait(1500);

    expect(passages()).toStrictEqual(["the footer links are"]);
    expect(savedTexts("session-1")).toStrictEqual(["the footer links are"]);
  });

  it("keeps a recording the dev server never heard of", async () => {
    await startRecording();
    route.server().goDown();
    listening().conclude("the price is wrong");
    await wait(1500);
    await reload();

    expect(passages()).toStrictEqual(["the price is wrong"]);
    expect(voice().problem).toBe("save-failed");

    route.server().comeBack();
    await press(() => {
      voice().actions.retrySync();
    });

    expect(voice().problem).toBeNull();
    expect([...route.server().sessions.keys()]).toStrictEqual(["session-1"]);
    expect(savedTexts("session-1")).toStrictEqual(["the price is wrong"]);
  });
});

describe("reloading after stopping while the dev server is down", () => {
  it("ends the recording and writes its feedback once the dev server is back", async () => {
    await startRecording();
    route.server().goDown();
    listening().conclude("the price is wrong");
    await wait(1500);
    await press(() => {
      voice().actions.stop();
    });
    route.server().comeBack();
    await reload();

    expect(voice().phase).toBe("idle");
    expect(isAnyoneListening()).toBeFalsy();
    expect(route.server().sessions.get("session-1")?.endedAt).toStrictEqual(
      expect.any(Number)
    );
    expect(voice().session?.feedback).toHaveLength(1);
  });
});

describe("duplicating the tab while it records", () => {
  it("offers to continue instead of opening the microphone a second time", async () => {
    await recordSaying("the header is cramped");
    await wait(2500);
    await loadPageWith(storedByTheTab());

    expect(isAnyoneListening()).toBeFalsy();
    expect(voice()).toMatchObject({ phase: "idle", problem: "interrupted" });
    expect(passages()).toStrictEqual(["the header is cramped"]);
  });
});
