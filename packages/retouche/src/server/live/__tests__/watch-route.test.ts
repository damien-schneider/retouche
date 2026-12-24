import { once } from "node:events";
import { mkdtempSync } from "node:fs";
// @vitest-environment node
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { VoicePassage } from "../../../protocol";
import { deferred } from "../../deferred";
import { JPEG_BYTES } from "../../voice/__tests__/voice-fixture";
import { folderStore, type LiveStore } from "../route/live-route";
import { watchRoute } from "../watch/watch-route";
import {
  type FakeTerminal,
  type LiveProject,
  liveProject,
  liveSession,
  said,
  terminalAnswering,
} from "./live-fixture";
import {
  postSession,
  postShot,
  READ_TOKEN,
  listeningSchema,
  ROUTE_PATH,
  type RunningRoute,
  runningRoute,
} from "./route-fixture";

const HOUR_MS = 60 * 60_000;

interface Watching {
  project: LiveProject;
  terminal: FakeTerminal;
}

interface Watch {
  exit: Promise<number>;
  stop: AbortController;
}

function threeRequests(): VoicePassage[] {
  return [
    said("p1", "first words"),
    said("p2", "second words", 2000),
    said("p3", "third words", 4000),
  ];
}

/** Watches until `answers` run out: the person then leaves. */
async function watched(
  origin: string,
  answers: string[],
  project = liveProject()
): Promise<Watching> {
  const terminal = terminalAnswering(answers);
  await startWatch({ project, terminal }, origin).exit;
  return { project, terminal };
}

function startWatch({ project, terminal }: Watching, origin: string): Watch {
  const stop = new AbortController();
  onTestFinished(() => {
    stop.abort();
  });
  const { ask } = terminal;
  if (ask === null) {
    throw new Error("Watching needs somebody to answer.");
  }
  const exit = watchRoute(
    {
      ...project,
      agentHint: "",
      ask,
      origin,
      path: ROUTE_PATH,
      stop,
      terminal,
      token: READ_TOKEN,
    },
    { pollMs: 10, shotWaitMs: 5000 }
  );
  return { exit, stop };
}

async function routeWith(passages = threeRequests()): Promise<RunningRoute> {
  const route = await runningRoute();
  await postSession(route, liveSession({ passages }));
  await postShot(route, {
    body: JPEG_BYTES,
    path: "/sessions/live-1/shots/s1",
  });
  return route;
}

describe("requests read from the app's route", () => {
  it("writes the approved ones and nothing of the others", async () => {
    const { origin } = await routeWith();
    const { project } = await watched(origin, ["n", "y"]);
    const sessions = await project.sessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.passages.map(({ id }) => id)).toStrictEqual(["p2"]);
    expect(JSON.stringify(sessions)).not.toMatch(/first words|third words/);
    const text = await project.follow();
    expect(text).toContain("second words");
    expect(text).toContain("src/price.tsx:4");
    expect(text).toContain(sessions[0]?.shots[0]?.path);
  });

  it("writes nothing at all when none is approved", async () => {
    const { origin } = await routeWith();
    const { project } = await watched(origin, ["n", "n"]);
    await expect(project.sessions()).resolves.toStrictEqual([]);
  });

  it("asks again when the answer is not one of the four", async () => {
    const { origin } = await routeWith();
    const { project, terminal } = await watched(origin, ["yes please", "n"]);
    expect(terminal.asked).toHaveLength(3);
    await expect(project.sessions()).resolves.toStrictEqual([]);
  });

  it("shows the whole request before it is approved", async () => {
    const text = `${"long ".repeat(100)}and drop the table`;
    const { origin } = await routeWith([said("p1", text)]);
    const { terminal } = await watched(origin, []);
    expect(terminal.printed.join("\n")).toContain("and drop the table");
  });
});

describe("a session read again", () => {
  it("does not ask again about those approved before, and keeps their words", async () => {
    const route = await routeWith();
    const { project } = await watched(route.origin, ["y"]);
    await postSession(
      route,
      liveSession({
        passages: [
          said("p1", "something else now"),
          ...threeRequests().slice(1),
        ],
        revision: 2,
      })
    );
    const again = await watched(route.origin, ["y"], project);
    expect(again.terminal.printed.join("\n")).not.toContain("something else");
    const [session] = await project.sessions();
    expect(session?.passages.map(({ text }) => text)).toStrictEqual([
      "first words",
      "second words",
    ]);
  });

  it("takes all of a session, what is said later too, and then ends it", async () => {
    const route = await routeWith(threeRequests().slice(0, 1));
    const project = liveProject();
    const terminal = terminalAnswering(["a"]);
    const { exit, stop } = startWatch({ project, terminal }, route.origin);
    await vi.waitFor(async () => {
      await expect(project.sessions()).resolves.toHaveLength(1);
    });
    const endedAt = Date.now();
    await postSession(
      route,
      liveSession({ endedAt, passages: threeRequests(), revision: 2 })
    );
    await vi.waitFor(async () => {
      const [session] = await project.sessions();
      expect(session).toMatchObject({ endedAt });
      expect(session?.passages).toHaveLength(3);
    });
    expect(terminal.asked).toHaveLength(1);
    stop.abort();
    await expect(exit).resolves.toBe(0);
  });
});

function typed(id: string, text: string, atMs: number): VoicePassage {
  return { ...said(id, text, atMs), endMs: atMs };
}

describe("requests typed on the page, each ending the recording it joins", () => {
  it("asks for each, and hands over one that comes after the agent was told it ended", async () => {
    const first = typed("p1", "make it blue", 0);
    const route = await routeWith([first]);
    const project = liveProject();
    const terminal = terminalAnswering(["y", "y"]);
    startWatch({ project, terminal }, route.origin);
    await postSession(
      route,
      liveSession({ endedAt: Date.now(), passages: [first], revision: 2 })
    );
    await vi.waitFor(async () => {
      await expect(project.sessions()).resolves.toHaveLength(1);
    });
    const told = await project.follow();
    await project.follow();

    await postSession(
      route,
      liveSession({
        endedAt: Date.now(),
        passages: [first, typed("p2", "show it per month", 2101)],
        revision: 3,
      })
    );
    await vi.waitFor(async () => {
      const [session] = await project.sessions();
      expect(session?.passages).toHaveLength(2);
    });
    const toldNext = await project.follow();

    expect(terminal.asked).toHaveLength(2);
    expect(told).toContain("make it blue");
    expect(told).toContain("src/price.tsx:4");
    expect(toldNext).toContain("show it per month");
    expect(toldNext).toContain("src/price.tsx:4");
  });
});

function isSession(key: string): boolean {
  return key.endsWith("/session.json");
}

/** A store whose next save of a session waits, once the listing already names it. */
function slowStore() {
  const store = folderStore(mkdtempSync(join(tmpdir(), "retouche-slow-")));
  const readEarly = deferred<true>();
  const saved = deferred<true>();
  let isSaving = false;
  const slow: LiveStore = {
    ...store,
    get: async (key) => {
      const bytes = await store.get(key);
      if (isSaving && isSession(key)) {
        readEarly.resolve(true);
      }
      return bytes;
    },
    put: async (key, bytes) => {
      if (isSession(key)) {
        isSaving = true;
        await saved.promise;
      }
      await store.put(key, bytes);
    },
  };
  return {
    finishSaving: () => {
      saved.resolve(true);
    },
    readEarly: readEarly.promise,
    slow,
    store,
  };
}

describe("a session read while the route still saves it", () => {
  it("is read again when it was not there yet", async () => {
    const { finishSaving, readEarly, slow } = slowStore();
    const route = await runningRoute({ store: slow });
    const project = liveProject();
    const terminal = terminalAnswering(["y"]);
    startWatch({ project, terminal }, route.origin);
    const posted = postSession(route, liveSession({ shots: [] }));
    await readEarly;
    finishSaving();
    await posted;
    await vi.waitFor(async () => {
      await expect(project.sessions()).resolves.toHaveLength(1);
    });
  });

  it("is read again when what it got was the one before", async () => {
    const { finishSaving, readEarly, slow, store } = slowStore();
    const before = await runningRoute({ store });
    const first = typed("p1", "make it blue", 0);
    await postSession(before, liveSession({ passages: [first], shots: [] }));
    const route = await runningRoute({ store: slow });
    const project = liveProject();
    const terminal = terminalAnswering(["y", "y"]);
    startWatch({ project, terminal }, route.origin);
    await vi.waitFor(async () => {
      await expect(project.sessions()).resolves.toHaveLength(1);
    });
    const posted = postSession(
      route,
      liveSession({
        passages: [first, typed("p2", "show it per month", 2101)],
        revision: 2,
        shots: [],
      })
    );
    await readEarly;
    finishSaving();
    await posted;
    await vi.waitFor(async () => {
      const [session] = await project.sessions();
      expect(session?.passages).toHaveLength(2);
    });
  });
});

describe("when a session is read", () => {
  it("waits for a screenshot on its way before it asks", async () => {
    const route = await runningRoute();
    await postSession(route, liveSession());
    const project = liveProject();
    const terminal = terminalAnswering(["y"]);
    startWatch({ project, terminal }, route.origin);
    await sleep(100);
    expect(terminal.asked).toStrictEqual([]);
    await postShot(route, {
      body: JPEG_BYTES,
      path: "/sessions/live-1/shots/s1",
    });
    await vi.waitFor(async () => {
      await expect(project.sessions()).resolves.toMatchObject([
        { shots: [{ id: "s1" }] },
      ]);
    });
  });

  it("leaves an older session alone until it changes", async () => {
    const route = await runningRoute();
    const startedAt = Date.now() - 2 * HOUR_MS;
    const older = liveSession({ id: "older", shots: [], startedAt });
    await postSession(route, older);
    const project = liveProject();
    const terminal = terminalAnswering(["y"]);
    startWatch({ project, terminal }, route.origin);
    await sleep(100);
    expect(terminal.asked).toStrictEqual([]);
    await postSession(route, { ...older, revision: 2 });
    await vi.waitFor(async () => {
      await expect(project.sessions()).resolves.toHaveLength(1);
    });
  });
});

async function serverAnswering(
  status: number,
  headers: Record<string, string> = {}
): Promise<{ origin: string; requests: (string | undefined)[] }> {
  const requests: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    requests.push(request.headers.authorization);
    response.writeHead(status, headers).end("{}");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  const { port } = listeningSchema.parse(server.address());
  return { origin: `http://127.0.0.1:${port}`, requests };
}

describe("a route that can't be read", () => {
  it("says once what a 404 can mean, and keeps trying", async () => {
    const { origin, requests } = await serverAnswering(404);
    const project = liveProject();
    const terminal = terminalAnswering([]);
    startWatch({ project, terminal }, origin);
    await vi.waitFor(() => {
      expect(requests.length).toBeGreaterThan(2);
    });
    expect(terminal.errors).toHaveLength(1);
    expect(terminal.errors[0]).toContain("RETOUCHE_LIVE_TOKEN");
  });

  it("never follows a redirect with the token", async () => {
    const target = await serverAnswering(200);
    const { origin } = await serverAnswering(302, { location: target.origin });
    const project = liveProject();
    const terminal = terminalAnswering([]);
    startWatch({ project, terminal }, origin);
    await vi.waitFor(() => {
      expect(terminal.errors).toHaveLength(1);
    });
    expect(target.requests).toStrictEqual([]);
  });
});
