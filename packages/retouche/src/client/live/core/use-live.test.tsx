import { act, cleanup, render } from "@testing-library/react";
import { snapdom } from "@zumer/snapdom";
import { http, HttpResponse } from "msw";
import { StrictMode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LISTEN_ORIGIN, liveFileSchema } from "../../../live/live-protocol";
import { network } from "../../testing/network";
import {
  denyMicrophone,
  fakeVoiceBrowser,
  isAnyoneListening,
  isMicrophoneOpen,
  listening,
} from "../../voice/session/testing/voice-browser";
import {
  hover,
  press,
  upgradeButton,
  wait,
} from "../../voice/session/testing/voice-page";
import type { Live } from "../live";
import { serveReceiver } from "../send/testing/fake-receiver";
import { emptyBrowserStorage } from "../storage/testing/browser-storage";
import { useLive } from "./use-live";

const ROUTE = "/api/retouche-live";
const STAMP = "0123456789ab.1";
const CODE = "ABCD-2345";

let shown: Live | null = null;
let unexpected: string[] = [];
let saved: Blob[] = [];

function live(): Live {
  if (!shown) {
    throw new Error("Nothing records on this page");
  }
  return shown;
}

function Recorder({ sendTo }: { sendTo: string | null }) {
  const current = useLive({ sendTo });
  useEffect(() => {
    shown = current;
  });
  return null;
}

/** A page of the deployed app, as the browser loads it. Returns what leaves it. */
async function openPage({ sendTo = null }: { sendTo?: string | null } = {}) {
  const page = render(
    <StrictMode>
      <button aria-label="Upgrade" data-rt={STAMP} type="button">
        Upgrade
      </button>
      <Recorder sendTo={sendTo} />
    </StrictMode>
  );
  await wait(100);
  return page.unmount;
}

async function record(...sentences: string[]): Promise<void> {
  await press(() => {
    live().actions.start();
  });
  await hover(upgradeButton());
  for (const sentence of sentences) {
    listening().conclude(sentence);
    await wait(2000);
  }
}

async function stop(): Promise<void> {
  await press(() => {
    live().actions.stop();
  });
  await wait(2000);
}

/** `pagehide` is all a page hears of its end: nothing unmounts, and nothing of it runs after. */
async function reload(options?: { sendTo: string }): Promise<void> {
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
  });
  vi.clearAllTimers();
  document.body.replaceChildren();
  fakeVoiceBrowser();
  watchDownloads();
  await openPage(options);
}

function watchDownloads(): void {
  vi.spyOn(URL, "createObjectURL").mockImplementation((file) => {
    if (file instanceof Blob) {
      saved.push(file);
    }
    return `blob:${saved.length}`;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  fakeVoiceBrowser();
  emptyBrowserStorage();
  unexpected = [];
  saved = [];
  network.use(
    http.all("*", ({ request }) => {
      unexpected.push(request.url);
      return HttpResponse.error();
    })
  );
  // jsdom paints nothing.
  vi.spyOn(snapdom, "toCanvas").mockImplementation(
    async () => await Promise.resolve(document.createElement("canvas"))
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((take) => {
    take(new Blob(["jpeg bytes"], { type: "image/jpeg" }));
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  watchDownloads();
});

afterEach(async () => {
  cleanup();
  // The recording a test leaves open still writes its end.
  await wait(5000);
  shown = null;
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a recording on a deployed page", () => {
  it("ends in the browser with what was said, pointed at and seen, and nothing asked of any server", async () => {
    history.replaceState(null, "", "/plans?token=secret");
    await openPage();
    await record("this button should be blue");
    await stop();

    const { session, sessions } = live();
    expect(session?.endedAt).toStrictEqual(expect.any(Number));
    expect(session?.passages[0]?.text).toBe("this button should be blue");
    expect(session?.passages[0]?.page).toBe("/plans");
    expect(session?.moments[0]?.element.stamps).toStrictEqual([STAMP]);
    expect(session?.shots).toHaveLength(1);
    expect(sessions).toHaveLength(1);
    expect(sessions).toMatchObject([
      {
        id: session?.id,
        isRecording: false,
        label: "this button should be blue",
        page: "/plans",
      },
    ]);
    expect(JSON.stringify(session)).not.toContain("secret");
    expect(unexpected).toStrictEqual([]);
  });

  it("exports a file that holds the recording and its picture", async () => {
    await openPage();
    await record("this button should be blue");
    await stop();
    saved = [];

    const file = live().actions.download(live().session?.id ?? "");
    await wait(500);
    await file;

    const text = await saved[0]?.text();
    const content = liveFileSchema.parse(JSON.parse(text ?? ""));
    const [shot] = content.session.shots;
    expect(content.session.passages[0]?.text).toBe(
      "this button should be blue"
    );
    expect(content.shots[shot?.id ?? ""]).toBe(
      `data:image/jpeg;base64,${btoa("jpeg bytes")}`
    );
    expect(unexpected).toStrictEqual([]);
  });
});

describe("a recording that something stops", () => {
  it("says the browser refuses to keep it, and saves it once it can", async () => {
    const refused = vi.spyOn(indexedDB, "open").mockImplementation(() => {
      throw new DOMException("Not in a private window", "SecurityError");
    });
    await openPage();
    await record("make it blue");
    expect(live().problem).toBe("save-failed");
    expect(live().sessions).toBe("unreadable");

    refused.mockRestore();
    act(() => {
      live().actions.retry();
    });
    await wait(5000);

    expect(live().problem).toBeNull();
    expect(live().session?.passages[0]?.text).toBe("make it blue");
    expect(live().sessions).toHaveLength(1);
  });

  it("does not start while the microphone is denied", async () => {
    denyMicrophone();
    await openPage();
    await press(() => {
      live().actions.start();
    });

    expect(live().problem).toBe("mic-denied");
    expect(live().phase).toBe("idle");
  });
});

describe("leaving the page", () => {
  it("goes on with the same recording after a reload", async () => {
    await openPage();
    await record("make it blue");
    const id = live().session?.id;

    await reload();
    await wait(500);
    listening().conclude("and larger");
    await wait(2000);

    expect(live().phase).toBe("recording");
    expect(live().session?.id).toBe(id);
    expect(live().session?.passages.map(({ text }) => text)).toStrictEqual([
      "make it blue",
      "and larger",
    ]);
  });

  it("closes the microphone when the person signs out, and keeps what they said", async () => {
    const signOut = await openPage();
    await record("make it blue");
    listening().conclude("and larger");

    signOut();
    expect(isMicrophoneOpen()).toBeFalsy();
    expect(isAnyoneListening()).toBeFalsy();
    await wait(3000);
    await openPage();
    await wait(500);

    expect(live().phase).toBe("idle");
    expect(live().session?.passages.map(({ text }) => text)).toStrictEqual([
      "make it blue",
      "and larger",
    ]);
  });
});

describe("several recordings", () => {
  it("starts a new one after the first ended", async () => {
    await openPage();
    await record("first");
    await stop();
    await record("second");

    expect(live().sessions).toMatchObject([
      { isRecording: true, label: "second" },
      { isRecording: false, label: "first" },
    ]);
  });

  it("forgets the open one when it is removed, for the next page too", async () => {
    await openPage();
    await record("make it blue");
    await stop();

    const removed = live().actions.remove(live().session?.id ?? "");
    await wait(500);
    await removed;
    expect(live().session).toBeNull();
    expect(live().sessions).toStrictEqual([]);

    await reload();
    expect(live().session).toBeNull();
    expect(live().sessions).toStrictEqual([]);
  });
});

describe("sending to the app", () => {
  it("delivers the recording and its picture", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    await openPage({ sendTo: ROUTE });
    await record("make it blue");
    await stop();

    const sent = route.sessions.get(live().session?.id ?? "");
    expect(sent?.passages[0]?.text).toBe("make it blue");
    expect(sent?.endedAt).toStrictEqual(expect.any(Number));
    expect(route.shots.size).toBe(1);
    expect(live().upload).toBe("sent");
    expect(unexpected).toStrictEqual([]);
  });

  it("delivers from the next page what the last one could not", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.outage = "lost";
    await openPage({ sendTo: ROUTE });
    await record("make it blue");
    await stop();
    expect(live().upload).toBe("failed");
    route.outage = null;

    await reload({ sendTo: ROUTE });
    await wait(500);

    expect(route.sessions.size).toBe(1);
    expect(live().upload).toBe("sent");
  });
});

describe("sending to an agent on this computer", () => {
  it("connects with a code, and stays connected after a reload", async () => {
    const listener = serveReceiver(LISTEN_ORIGIN);
    listener.code = CODE;
    listener.hasAgent = true;
    await openPage();
    await record("make it blue");
    expect(listener.requests).toStrictEqual([]);

    const connected = live().actions.connect(CODE);
    await wait(500);
    await connected;
    expect(live().listener).toStrictEqual({
      hasAgent: true,
      kind: "connected",
    });
    expect(listener.sessions.size).toBe(1);

    await reload();
    await wait(500);

    expect(live().listener.kind).toBe("connected");
    expect(listener.requests.filter((kind) => kind === "pair")).toHaveLength(1);
  });
});
