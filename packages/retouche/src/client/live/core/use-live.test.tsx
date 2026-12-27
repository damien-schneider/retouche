import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LISTEN_ORIGIN, liveFileSchema } from "../../../live/live-protocol";
import {
  denyMicrophone,
  isAnyoneListening,
  isMicrophoneOpen,
  listening,
} from "../../voice/session/testing/voice-browser";
import { press, wait } from "../../voice/session/testing/voice-page";
import { serveReceiver } from "../send/testing/fake-receiver";
import {
  lastSaved,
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

const CODE = "ABCD-2345";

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
        label: "this button should be blue",
        page: "/plans",
      },
    ]);
    expect(JSON.stringify(session)).not.toContain("secret");
    expect(strayRequests()).toStrictEqual([]);
  });

  it("exports a file that holds the recording and its picture", async () => {
    await openPage();
    putButtonOnScreen();
    await record("this button should be blue");
    await stop();

    const file = live().actions.download(live().session?.id ?? "");
    await wait(500);
    await file;

    const text = await lastSaved()?.text();
    const content = liveFileSchema.parse(JSON.parse(text ?? ""));
    const [shot] = content.session.shots;
    expect(content.session.passages[0]?.text).toBe(
      "this button should be blue"
    );
    expect(content.shots[shot?.id ?? ""]).toBe(
      `data:image/jpeg;base64,${btoa("jpeg bytes")}`
    );
    expect(strayRequests()).toStrictEqual([]);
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

async function open(id: string) {
  const opening = live().actions.openSession(id);
  await wait(500);
  return await opening;
}

describe("several recordings", () => {
  it("starts a new one after the first ended", async () => {
    await openPage();
    await record("first");
    await stop();
    await record("second");

    expect(live().sessions).toMatchObject([
      { label: "second" },
      { label: "first" },
    ]);
  });
});

describe("opening a saved session", () => {
  it("opens a saved one again, adds to it, and finds it there on the next page", async () => {
    await openPage();
    await record("first");
    await stop();
    const id = live().session?.id ?? "";
    await record("second");
    await stop();

    await open(id);
    const shown = live().session?.passages.map(({ text }) => text);
    await press(() => {
      live().actions.resume();
    });
    listening().conclude("and larger");
    await wait(2000);
    await stop();
    await reload();
    await wait(500);

    expect(shown).toStrictEqual(["first"]);
    expect(live().session?.id).toBe(id);
    expect(live().session?.passages.map(({ text }) => text)).toStrictEqual([
      "first",
      "and larger",
    ]);
    expect(live().sessions).toHaveLength(2);
  });

  it("keeps the open one when the one asked for is gone or can't be read", async () => {
    await openPage();
    await record("first");
    await stop();

    const missing = await open("no-such-session");
    const refused = vi
      .spyOn(IDBObjectStore.prototype, "get")
      .mockImplementation(() => {
        throw new DOMException("The database is closing", "InvalidStateError");
      });
    const failed = await open(live().session?.id ?? "");
    refused.mockRestore();

    expect(missing).toBe("missing");
    expect(failed).toBe("failed");
    expect(live().session?.passages[0]?.text).toBe("first");
  });
});

describe("leaving the open session", () => {
  it("goes back to an empty session, and keeps the one it leaves", async () => {
    await openPage();
    await record("first");
    await stop();

    await press(() => {
      live().actions.newSession();
    });

    expect(live().session).toBeNull();
    expect(live().sessions).toMatchObject([{ label: "first" }]);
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
    putButtonOnScreen();
    await record("make it blue");
    await stop();

    const sent = route.sessions.get(live().session?.id ?? "");
    expect(sent?.passages[0]?.text).toBe("make it blue");
    expect(sent?.endedAt).toStrictEqual(expect.any(Number));
    expect(route.shots.size).toBe(1);
    expect(live().upload).toBe("sent");
    expect(strayRequests()).toStrictEqual([]);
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
