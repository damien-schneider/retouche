// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";

import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import {
  LIVE_MAX_SHOT_BYTES,
  type LiveReceipt,
  liveReceiptSchema,
} from "../../../live/live-protocol";
import { JPEG_BYTES, PNG_BYTES } from "../../voice/__tests__/voice-fixture";
import {
  SESSION_ID,
  writeSession,
} from "../../voice/follow/__tests__/follow-fixture";
import { readFollowMode } from "../../voice/follow/follow-files";
import { listenToPage } from "../listen/listen-page";
import {
  listening,
  type Page,
  pair,
  pairedPage,
  serverOnFreePort,
  shownCode,
} from "./listen-fixture";
import {
  liveProject,
  liveSession,
  said,
  SITE,
  terminalWithNobody,
  statusOf,
} from "./live-fixture";

async function sendSession(
  page: Page,
  session = liveSession()
): Promise<LiveReceipt> {
  const answer = await page({
    body: JSON.stringify(session),
    path: `/sessions/${session.id}`,
  });
  return liveReceiptSchema.parse(JSON.parse(answer.text));
}

async function sendShot(page: Page, body: Uint8Array): Promise<number> {
  const { status } = await page({
    body,
    headers: { "content-type": "image/jpeg" },
    path: "/sessions/live-1/shots/s1",
  });
  return status;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("what the listener refuses", () => {
  it.each([
    ["another site", { origin: "https://evil.example" }],
    ["a page without an origin", { origin: undefined }],
    ["a name pointed at this computer", { host: "evil.example:4747" }],
  ])("answers %s with no CORS header", async (_name, headers) => {
    const listener = await listening();
    const answer = await listener.post({
      body: JSON.stringify({ code: shownCode(listener) }),
      headers,
      path: "/pair",
    });
    expect(answer.status).toBe(403);
    expect(answer.headers).not.toHaveProperty("access-control-allow-origin");
  });

  it("needs the header a cross-site form can't send", async () => {
    const listener = await listening();
    const answer = await listener.post({
      body: JSON.stringify({ code: shownCode(listener) }),
      headers: { "x-retouche-live": undefined },
      path: "/pair",
    });
    expect(answer.status).toBe(403);
  });

  it("takes nothing from a page that did not pair", async () => {
    const listener = await listening();
    const answer = await listener.post({
      body: JSON.stringify(liveSession()),
      headers: { authorization: "Bearer guess" },
      path: "/sessions/live-1",
    });
    expect(answer.status).toBe(401);
    await expect(listener.project.sessions()).resolves.toStrictEqual([]);
  });
});

describe("the code a page pairs with", () => {
  it("works once, and another is shown for the next tab", async () => {
    const listener = await listening();
    const code = shownCode(listener);
    await expect(statusOf(pair(listener, code))).resolves.toBe(200);
    await expect(statusOf(pair(listener, code))).resolves.toBe(401);
    expect(shownCode(listener)).not.toBe(code);
    await expect(statusOf(pair(listener, shownCode(listener)))).resolves.toBe(
      200
    );
  });

  it("pairs with the code typed in lower case, without its dash", async () => {
    const listener = await listening();
    const code = shownCode(listener).replace("-", "").toLowerCase();
    await expect(statusOf(pair(listener, code))).resolves.toBe(200);
  });

  it("stops after five wrong codes", async () => {
    const listener = await listening();
    const statuses: number[] = [];
    for (let tries = 0; tries < 5; tries += 1) {
      statuses.push(await statusOf(pair(listener, "AAAA-AAAA")));
    }
    expect(statuses).toStrictEqual([401, 401, 401, 401, 401]);
    await expect(listener.exit).resolves.toBe(1);
    expect(listener.terminal.errors.join("\n")).toContain("wrong codes");
  });
});

describe("what a paired page can't do", () => {
  it("answers a session past the size limit, and still works after", async () => {
    const page = await pairedPage(await listening());
    const session = liveSession();
    const answer = await page({
      body: JSON.stringify({ ...session, padding: "x".repeat(3_000_000) }),
      path: "/sessions/live-1",
    });
    expect(answer.status).toBe(413);
    await expect(sendSession(page)).resolves.toMatchObject({ revision: 1 });
  });

  it("cuts a body with no announced size at the limit", async () => {
    const page = await pairedPage(await listening());
    await sendSession(page);
    const answer = await page({
      body: Buffer.alloc(LIVE_MAX_SHOT_BYTES + 1, 0xff),
      headers: {
        "content-type": "image/jpeg",
        "transfer-encoding": "chunked",
      },
      path: "/sessions/live-1/shots/s1",
    });
    expect(answer.status).toBe(413);
  });

  it("keeps no screenshot that is not a JPEG", async () => {
    const page = await pairedPage(await listening());
    await sendSession(page);
    await expect(sendShot(page, PNG_BYTES)).resolves.toBe(415);
    await expect(sendSession(page)).resolves.toMatchObject({
      missingShots: ["s1"],
    });
  });
});

describe("paths a page can name", () => {
  it.each([
    ["/sessions/..%2f..%2fescape", 404],
    ["/sessions/other", 400],
  ])(
    "refuses an id that is not the session's own: %s",
    async (path, status) => {
      const listener = await listening();
      const page = await pairedPage(listener);
      const body = JSON.stringify(liveSession());
      await expect(statusOf(page({ body, path }))).resolves.toBe(status);
      await expect(listener.project.sessions()).resolves.toStrictEqual([]);
    }
  );

  it("gives nothing to read", async () => {
    const page = await pairedPage(await listening());
    await sendSession(page);
    const paths = ["/sessions", "/sessions/live-1"];
    for (const path of paths) {
      await expect(statusOf(page({ method: "GET", path }))).resolves.toBe(404);
    }
  });
});

describe("a page on the site listened to", () => {
  it("passes the browser's checks for reaching this computer", async () => {
    const listener = await listening();
    const { headers, status } = await listener.post({
      headers: {
        "access-control-request-private-network": "true",
        "x-retouche-live": undefined,
      },
      method: "OPTIONS",
      path: "/pair",
    });
    expect(status).toBe(204);
    expect(headers).toMatchObject({
      "access-control-allow-origin": SITE,
      "access-control-allow-private-network": "true",
      "cache-control": "no-store",
      vary: "Origin",
    });
    expect(headers["access-control-allow-headers"]).toContain(
      "x-retouche-live"
    );
  });
});

describe("requests on their way to the agent", () => {
  it("hands what was said to the agent, with the source line and the screenshot", async () => {
    const listener = await listening();
    const page = await pairedPage(listener);
    await expect(sendSession(page)).resolves.toStrictEqual({
      hasAgent: false,
      missingShots: ["s1"],
      revision: 1,
    });
    await expect(listener.project.follow()).resolves.toContain(
      "Nothing new yet"
    );
    await expect(sendShot(page, JPEG_BYTES)).resolves.toBe(204);

    const [session] = await listener.project.sessions();
    const shot = session?.shots[0]?.path ?? "";
    expect(readFileSync(shot)).toStrictEqual(JPEG_BYTES);
    const text = await listener.project.follow();
    expect(text).toContain("make this price bigger");
    expect(text).toContain("src/price.tsx:4");
    expect(text).toContain(shot);
    expect(listener.terminal.printed.at(-1)).toContain("src/price.tsx:4");
    await expect(
      sendSession(page, liveSession({ revision: 2 }))
    ).resolves.toStrictEqual({ hasAgent: true, missingShots: [], revision: 2 });
  });
});

describe("a session sent again", () => {
  it("hands a request once, however often the session is sent", async () => {
    const listener = await listening();
    const page = await pairedPage(listener);
    await sendSession(page);
    await sendShot(page, JPEG_BYTES);
    await listener.project.follow();
    await sendSession(page);
    await sendSession(page, liveSession({ revision: 2 }));
    await expect(listener.project.follow()).resolves.toContain(
      "Nothing new yet"
    );
    await sendSession(
      page,
      liveSession({
        passages: [
          said("p1", "make this price bigger"),
          said("p2", "and bold", 2000),
        ],
        revision: 3,
      })
    );
    const text = await listener.project.follow();
    expect(text).toContain("and bold");
    expect(text).not.toContain("make this price bigger");
    await expect(listener.project.sessions()).resolves.toHaveLength(1);
  });
});

describe("sessions across interruptions", () => {
  it("keeps the newer version when an older one arrives late", async () => {
    const listener = await listening();
    const page = await pairedPage(listener);
    await sendSession(page, liveSession({ language: "fr", revision: 5 }));
    await expect(sendSession(page)).resolves.toMatchObject({ revision: 5 });
    await expect(listener.project.sessions()).resolves.toMatchObject([
      { language: "fr" },
    ]);
  });
});

describe("a screenshot that does not come", () => {
  it("holds its request only for a while", async () => {
    const listener = await listening(liveProject(), 30);
    await sendSession(await pairedPage(listener));
    await vi.waitFor(async () => {
      await expect(listener.project.follow()).resolves.toContain(
        "make this price bigger"
      );
    });
  });

  it("saves what still waits for a screenshot when it is stopped", async () => {
    const listener = await listening();
    await sendSession(await pairedPage(listener));
    await expect(listener.stop()).resolves.toBe(0);
    await expect(listener.project.follow()).resolves.toContain(
      "make this price bigger"
    );
  });

  it("finds the same session again after a restart", async () => {
    const first = await listening();
    const page = await pairedPage(first);
    await sendSession(page);
    await sendShot(page, JPEG_BYTES);
    await first.project.follow();
    await first.stop();
    const second = await listening(first.project);
    const receipt = await sendSession(
      await pairedPage(second),
      liveSession({ revision: 2 })
    );
    expect(receipt.missingShots).toStrictEqual([]);
    await expect(second.project.sessions()).resolves.toHaveLength(1);
    await expect(second.project.follow()).resolves.toContain("Nothing new yet");
  });
});

describe("the project's own data", () => {
  it("can't touch a session recorded in development under the same id", async () => {
    const project = liveProject();
    const own = writeSession(project.dataHome, project.project, {
      endedAt: 1,
      startedAt: 0,
    });
    const listener = await listening(project);
    const page = await pairedPage(listener);
    await sendSession(page, liveSession({ id: SESSION_ID }));
    const sessions = await project.sessions();
    expect(sessions).toHaveLength(2);
    expect(sessions.find(({ id }) => id === own.id)).toStrictEqual(own);
  });

  it("leaves the project's Fast setting as it was", async () => {
    const listener = await listening();
    const page = await pairedPage(listener);
    await sendSession(page);
    await sendShot(page, JPEG_BYTES);
    await listener.project.follow();
    await expect(readFollowMode(listener.project.folder)).resolves.toBeFalsy();
  });
});

it("says so when the port is taken", async () => {
  const { port, server } = await serverOnFreePort();
  onTestFinished(() => {
    server.close();
  });
  const project = liveProject();
  const terminal = terminalWithNobody();
  const stop = new AbortController();
  await expect(
    listenToPage(
      { ...project, agentHint: "", origin: SITE, stop, terminal },
      { port, shotWaitMs: 0 }
    )
  ).resolves.toBe(1);
  expect(terminal.errors.join("\n")).toContain(`Port ${port} is taken`);
  expect(existsSync(project.folder)).toBeFalsy();
});
