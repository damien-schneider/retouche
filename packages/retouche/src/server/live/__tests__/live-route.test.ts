// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  LIVE_KEEP_MS,
  LIVE_MAX_SESSION_BYTES,
  LIVE_MAX_SHOT_BYTES,
  liveListingSchema,
} from "../../../live/live-protocol";
import { JPEG_BYTES, PNG_BYTES } from "../../voice/__tests__/voice-fixture";
import { createLiveRoute, type LiveStore } from "../route/live-route";
import { liveSession, statusOf } from "./live-fixture";
import {
  postSession,
  postShot,
  READ_TOKEN,
  readRoute,
  type RunningRoute,
  runningRoute,
} from "./route-fixture";

const SHOT = "/sessions/live-1/shots/s1";

function memoryStore(): LiveStore & { calls: string[] } {
  const values = new Map<string, Uint8Array>();
  const calls: string[] = [];
  return {
    calls,
    delete: async (key) => {
      values.delete(key);
      await Promise.resolve();
    },
    get: async (key) => await Promise.resolve(values.get(key) ?? null),
    list: async (prefix) => {
      calls.push(`list ${prefix}`);
      const keys = [...values.keys()].filter((key) => key.startsWith(prefix));
      return await Promise.resolve(keys);
    },
    put: async (key, bytes) => {
      calls.push(`put ${key}`);
      values.set(key, bytes);
      await Promise.resolve();
    },
  };
}

async function listed(route: RunningRoute) {
  const { text } = await readRoute(route, "/sessions");
  return liveListingSchema.parse(JSON.parse(text)).sessions;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("who may record", () => {
  it.each([
    ["nobody signed in", { cookie: undefined }],
    ["another site", { "sec-fetch-site": "cross-site" }],
    ["another subdomain", { "sec-fetch-site": "same-site" }],
    ["no sign of where it comes from", { "sec-fetch-site": undefined }],
    [
      "another origin, from a browser without Sec-Fetch-Site",
      { origin: "https://evil.example", "sec-fetch-site": undefined },
    ],
    ["a form, which can't set the header", { "x-retouche-live": undefined }],
  ])("answers 404 to %s", async (_name, headers) => {
    const route = await runningRoute();
    const answer = await postSession(route, liveSession(), headers);
    expect(answer.status).toBe(404);
    await expect(route.stored()).resolves.toStrictEqual([]);
  });

  it("takes a browser without Sec-Fetch-Site by its origin", async () => {
    const route = await runningRoute();
    const headers = { origin: route.origin, "sec-fetch-site": undefined };
    const answer = await postSession(route, liveSession(), headers);
    expect(answer.status).toBe(200);
  });

  it("refuses everyone while the app's check fails, and says so to the app", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    const failed = new Error("no database");
    const route = await runningRoute({
      access: () => {
        throw failed;
      },
    });
    await expect(statusOf(postSession(route, liveSession()))).resolves.toBe(
      404
    );
    expect(log).toHaveBeenCalledWith(expect.any(String), failed);
  });
});

describe("what one person sends", () => {
  it("asks for the missing screenshots until they came", async () => {
    const route = await runningRoute();
    const first = await postSession(route, liveSession());
    expect(JSON.parse(first.text)).toStrictEqual({
      hasAgent: null,
      missingShots: ["s1"],
      revision: 1,
    });
    const shot = await postShot(route, { body: JPEG_BYTES, path: SHOT });
    expect(shot.status).toBe(204);
    const second = await postSession(route, liveSession({ revision: 2 }));
    expect(JSON.parse(second.text)).toStrictEqual({
      hasAgent: null,
      missingShots: [],
      revision: 2,
    });
  });

  it("never goes back to an older version", async () => {
    const route = await runningRoute();
    await postSession(route, liveSession({ language: "fr", revision: 7 }));
    const late = await postSession(route, liveSession({ revision: 6 }));
    expect(JSON.parse(late.text)).toMatchObject({ revision: 7 });
    const [entry] = await listed(route);
    expect(entry?.revision).toBe(7);
    const { text } = await readRoute(route, `/sessions/${entry?.key}`);
    expect(JSON.parse(text)).toMatchObject({ language: "fr" });
  });

  it("can't reach another person's session", async () => {
    const route = await runningRoute();
    await postSession(route, liveSession());
    const bob = { cookie: "bob" };
    const shot = { body: JPEG_BYTES, path: SHOT };
    await expect(statusOf(postShot(route, shot, bob))).resolves.toBe(404);
    await postSession(route, liveSession({ language: "fr", revision: 9 }), bob);
    const sessions = await listed(route);
    expect(
      sessions.map(({ revision }) => revision).toSorted((a, b) => a - b)
    ).toStrictEqual([1, 9]);
  });
});

describe("what the route does not take", () => {
  it.each([
    ["a screenshot no session lists", "/sessions/live-1/shots/s2", 404],
    ["a path in an id", "/sessions/live-1/shots/..%2f..%2fx", 404],
  ])("refuses %s", async (_name, path, status) => {
    const route = await runningRoute();
    await postSession(route, liveSession());
    const answer = await postShot(route, { body: JPEG_BYTES, path });
    expect(answer.status).toBe(status);
  });

  it("refuses what is too large or not what it says", async () => {
    const route = await runningRoute();
    const large = liveSession({
      passages: Array.from({ length: 40 }, (_, index) => ({
        endMs: 1,
        id: `p${index}`,
        momentIds: [],
        page: "/",
        startMs: 0,
        text: "x".repeat(LIVE_MAX_SESSION_BYTES / 40),
      })),
    });
    await expect(statusOf(postSession(route, large))).resolves.toBe(413);
    await postSession(route, liveSession());
    const statuses: number[] = [];
    for (const body of [PNG_BYTES, Buffer.alloc(LIVE_MAX_SHOT_BYTES + 1)]) {
      statuses.push(await statusOf(postShot(route, { body, path: SHOT })));
    }
    expect(statuses).toStrictEqual([415, 413]);
  });

  it.each([
    ["older than a week", { startedAt: Date.now() - LIVE_KEEP_MS - 1000 }],
    ["from the future", { startedAt: Date.now() + 86_400_000 }],
  ])("refuses a session %s", async (_name, fields) => {
    const route = await runningRoute();
    const answer = await postSession(route, liveSession(fields));
    expect(answer.status).toBe(400);
    await expect(route.stored()).resolves.toStrictEqual([]);
  });
});

describe("how much one person can store", () => {
  it("keeps no screenshot the newest version no longer has", async () => {
    const route = await runningRoute();
    await postSession(route, liveSession());
    await postShot(route, { body: JPEG_BYTES, path: SHOT });
    const [shot] = liveSession().shots.map((s1) => ({ ...s1, id: "s2" }));
    const shots = shot === undefined ? [] : [shot];
    await postSession(route, liveSession({ revision: 2, shots }));
    await postShot(route, {
      body: JPEG_BYTES,
      path: "/sessions/live-1/shots/s2",
    });
    await expect(
      statusOf(postSession(route, liveSession({ revision: 3, shots })))
    ).resolves.toBe(200);
    const stored = await route.stored();
    expect(stored.filter((key) => key.endsWith(".jpg"))).toStrictEqual([
      expect.stringMatching(/\/shots\/s2\.jpg$/),
    ]);
  });

  it("stops at 50 sessions, for that person alone", async () => {
    const route = await runningRoute({ store: memoryStore() });
    for (let index = 0; index < 50; index += 1) {
      await postSession(route, liveSession({ id: `s-${index}` }));
    }
    const more = liveSession({ id: "one-more" });
    await expect(statusOf(postSession(route, more))).resolves.toBe(429);
    const known = liveSession({ id: "s-0", revision: 2 });
    await expect(statusOf(postSession(route, known))).resolves.toBe(200);
    const other = await postSession(route, more, { cookie: "bob" });
    expect(other.status).toBe(200);
  });
});

describe("who may read", () => {
  it("gives the sessions to the read token alone, without naming the person", async () => {
    const route = await runningRoute();
    await postSession(route, liveSession(), { cookie: "anna@example.com" });
    await postShot(
      route,
      { body: JPEG_BYTES, path: SHOT },
      { cookie: "anna@example.com" }
    );
    const [entry] = await listed(route);
    const path = `/sessions/${entry?.key}`;
    expect(entry?.key).toMatch(/^[0-9a-f]{32}\.live-1$/);
    const keys = await route.stored();
    expect(keys.join("\n")).not.toContain("anna");
    const shot = await readRoute(route, `${path}/shots/s1`);
    expect(shot).toMatchObject({
      headers: { "content-type": "image/jpeg" },
      status: 200,
    });
    for (const read of ["/sessions", path, `${path}/shots/s1`]) {
      const answer = await readRoute(route, read, "x".repeat(40));
      expect(answer.status).toBe(404);
    }
  });

  it("gives nothing when the app set no read token", async () => {
    const route = await runningRoute({ readToken: undefined });
    await postSession(route, liveSession());
    for (const token of ["undefined", "", READ_TOKEN]) {
      await expect(
        statusOf(readRoute(route, "/sessions", token))
      ).resolves.toBe(404);
    }
  });

  it("refuses a read token someone could guess", () => {
    expect(() =>
      createLiveRoute({
        access: () => null,
        readToken: "short",
        store: memoryStore(),
      })
    ).toThrow("at least 32 characters");
  });
});

describe("the app's store", () => {
  it("is emptied of a session after its week", async () => {
    const route = await runningRoute();
    await postSession(route, liveSession());
    await postShot(route, { body: JPEG_BYTES, path: SHOT });
    const [entry] = await listed(route);
    vi.useFakeTimers({ now: Date.now() + LIVE_KEEP_MS, toFake: ["Date"] });
    const gone = await readRoute(route, `/sessions/${entry?.key}`);
    expect(gone.status).toBe(404);
    await expect(listed(route)).resolves.toStrictEqual([]);
    await expect(route.stored()).resolves.toStrictEqual([]);
  });

  it("is listed once a request at most, and not written when nothing changed", async () => {
    const store = memoryStore();
    const route = await runningRoute({ store });
    const listsOf = async (request: () => Promise<object>) => {
      store.calls.length = 0;
      await request();
      return store.calls.filter((call) => call.startsWith("list")).length;
    };
    const lists = [
      await listsOf(async () => await postSession(route, liveSession())),
      await listsOf(async () => await listed(route)),
      await listsOf(
        async () => await postShot(route, { body: JPEG_BYTES, path: SHOT })
      ),
      await listsOf(async () => await postSession(route, liveSession())),
    ];
    expect(Math.max(...lists)).toBe(1);
    expect(store.calls.filter((call) => call.startsWith("put"))).toStrictEqual(
      []
    );
  });
});
