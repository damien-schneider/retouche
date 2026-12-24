import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { VoiceSession } from "../../../protocol";
import { voicePassage, voiceShot } from "../../voice/testing/voice-fixture";
import { LiveStorage } from "./live-storage";
import { emptyBrowserStorage } from "./testing/browser-storage";

const DAY_MS = 24 * 60 * 60_000;

/** The storage as one tab opens it. */
function tab(openId: string | null = null): LiveStorage {
  return new LiveStorage({
    openId: () => openId,
    onRemoved: () => {},
    onWritten: () => {},
  });
}

async function recorded(
  storage: LiveStorage,
  startedAt = Date.now()
): Promise<VoiceSession> {
  return await storage.change({
    kind: "create",
    language: "en-US",
    origin: "https://app.example",
    startedAt,
  });
}

async function say(
  storage: LiveStorage,
  id: string,
  passage: string
): Promise<VoiceSession> {
  return await storage.change({
    id,
    kind: "record",
    moments: [],
    passages: [voicePassage(passage)],
  });
}

async function picture(
  storage: LiveStorage,
  session: string,
  shot: string
): Promise<void> {
  const { path: _path, ...taken } = voiceShot(shot);
  await storage.addShot({
    image: new Blob(["jpeg bytes"], { type: "image/jpeg" }),
    session,
    shot: taken,
  });
}

beforeEach(() => {
  emptyBrowserStorage();
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("recordings in the browser", () => {
  it("keeps what two tabs write at the same time", async () => {
    const [here, there] = [tab(), tab()];
    const { id, revision } = await recorded(here);

    await Promise.all([
      say(here, id, "p1"),
      picture(there, id, "shot1"),
      say(there, id, "p2"),
      picture(here, id, "shot2"),
    ]);

    const session = await tab().read(id);
    expect(session?.passages.map((each) => each.id).toSorted()).toStrictEqual([
      "p1",
      "p2",
    ]);
    expect(session?.shots.map((each) => each.id).toSorted()).toStrictEqual([
      "shot1",
      "shot2",
    ]);
    expect(session?.revision).toBe(revision + 4);
  });

  it("does not start a second recording when the first answer got lost", async () => {
    const storage = tab();
    const startedAt = Date.now();
    const first = await recorded(storage, startedAt);

    const again = await recorded(storage, startedAt);

    expect(again.id).toBe(first.id);
    await expect(storage.list()).resolves.toHaveLength(1);
  });

  it("opens again after the browser refused to", async () => {
    const storage = tab();
    vi.spyOn(indexedDB, "open").mockImplementationOnce(() => {
      throw new DOMException("Not in a private window", "SecurityError");
    });

    await expect(recorded(storage)).rejects.toThrow("private window");
    const session = await recorded(storage);

    expect(session.id).not.toBe("");
  });
});

describe("pictures in the browser", () => {
  it("gives back the picture it was given", async () => {
    const storage = tab();
    const { id } = await recorded(storage);
    await picture(storage, id, "shot1");

    const image = await storage.readShot({ session: id, shot: "shot1" });

    expect(image.type).toBe("image/jpeg");
    expect(image.size).toBe("jpeg bytes".length);
  });

  it("lists the newest first, without loading a picture", async () => {
    const storage = tab();
    const older = await recorded(storage, Date.now() - 1000);
    const newer = await recorded(storage);
    await picture(storage, older.id, "shot1");
    const opened = vi.spyOn(IDBTransaction.prototype, "objectStore");

    const sessions = await storage.list();

    expect(sessions.map(({ id }) => id)).toStrictEqual([newer.id, older.id]);
    expect(opened.mock.calls.flat()).not.toContain("shots");
  });

  it("removes a recording with its pictures, and no other", async () => {
    const storage = tab();
    const first = await recorded(storage, Date.now() - 1000);
    const second = await recorded(storage);
    await picture(storage, first.id, "shot1");
    await picture(storage, second.id, "shot2");

    await storage.remove(first.id);

    await expect(storage.read(first.id)).resolves.toBeNull();
    await expect(
      storage.readShot({ session: first.id, shot: "shot1" })
    ).rejects.toThrow("ArrayBuffer");
    const kept = await storage.readShot({ session: second.id, shot: "shot2" });
    expect(kept.size).toBeGreaterThan(0);
  });
});

describe("recordings older than a week", () => {
  it("leave with their pictures when the page opens", async () => {
    const before = tab();
    const old = await recorded(before);
    await picture(before, old.id, "shot1");
    vi.setSystemTime(Date.now() + 8 * DAY_MS);
    const recent = await recorded(before);

    const after = tab();

    const sessions = await after.list();
    expect(sessions.map(({ id }) => id)).toStrictEqual([recent.id]);
    await expect(
      after.readShot({ session: old.id, shot: "shot1" })
    ).rejects.toThrow("ArrayBuffer");
  });

  it("stay while they are open", async () => {
    const { id } = await recorded(tab());
    vi.setSystemTime(Date.now() + 8 * DAY_MS);

    const session = await tab(id).read(id);

    expect(session?.id).toBe(id);
  });
});

describe("a full disk", () => {
  it("loses the write and nothing else, and takes it once there is room", async () => {
    const storage = tab();
    const { id } = await recorded(storage);
    const full = vi
      .spyOn(IDBObjectStore.prototype, "put")
      .mockImplementation(function addAndAbort(this: IDBObjectStore) {
        const request = this.add({ id: "half written" });
        this.transaction.abort();
        return request;
      });

    await expect(say(storage, id, "p1")).rejects.toBeDefined();
    full.mockRestore();
    const before = await storage.list();
    const after = await say(storage, id, "p1");

    expect(before).toMatchObject([{ id, passages: [] }]);
    expect(after.passages).toHaveLength(1);
  });
});
