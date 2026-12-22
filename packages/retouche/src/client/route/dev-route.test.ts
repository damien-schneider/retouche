import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { ENDPOINTS, REQUEST_HEADER, ROUTE_BASE } from "../../protocol";
import { network } from "../testing/network";

const PAIR_PORT = 41_234;
const PAIR_URL = `http://127.0.0.1:${PAIR_PORT}/`;

interface FakeServer {
  isPairingBlocked: boolean;
  pairings: number;
  refused: number;
  token: string;
}

function startServer(): FakeServer {
  const server: FakeServer = {
    isPairingBlocked: false,
    pairings: 0,
    refused: 0,
    token: "first-token",
  };
  network.use(
    http.get(PAIR_URL, () => {
      server.pairings += 1;
      return server.isPairingBlocked
        ? HttpResponse.error()
        : Response.json({ token: server.token });
    }),
    http.all(`${ROUTE_BASE}/*`, ({ request }) => {
      const unpaired = { error: "Unpaired.", pair: PAIR_PORT };
      if (request.headers.get(REQUEST_HEADER) === server.token) {
        return Response.json({ isServed: true });
      }
      if (request.url.includes(ENDPOINTS.status)) {
        return Response.json(unpaired);
      }
      server.refused += 1;
      return Response.json(unpaired, { status: 401 });
    })
  );
  return server;
}

// The pairing lasts as long as the page, so every test loads the page anew.
async function loadPage() {
  vi.resetModules();
  const { callDevRoute } = await import("./dev-route");
  return async (options: { endpoint?: string; signal?: AbortSignal } = {}) =>
    await callDevRoute({
      endpoint: ENDPOINTS.source,
      schema: z.object({ isServed: z.boolean() }),
      ...options,
    });
}

const SERVED = { isServed: true };

describe("requests sent before the page has paired", () => {
  it("share one pairing, and none is refused", async () => {
    const server = startServer();
    const ask = await loadPage();

    await expect(
      Promise.all([ask(), ask({ endpoint: ENDPOINTS.status }), ask()])
    ).resolves.toStrictEqual([SERVED, SERVED, SERVED]);
    expect(server).toMatchObject({ pairings: 1, refused: 0 });
  });

  it("go on when one of them is aborted", async () => {
    startServer();
    const ask = await loadPage();
    const aborter = new AbortController();
    const aborted = ask({ signal: aborter.signal });
    const other = ask();
    aborter.abort();

    await expect(aborted).rejects.toThrow(/abort/i);
    await expect(other).resolves.toStrictEqual(SERVED);
  });

  it("pair anew after a pairing the browser blocked", async () => {
    const server = startServer();
    server.isPairingBlocked = true;
    const ask = await loadPage();
    await expect(Promise.all([ask(), ask()])).rejects.toThrow(
      String(PAIR_PORT)
    );

    server.isPairingBlocked = false;
    await expect(ask()).resolves.toStrictEqual(SERVED);
  });
});

describe("a dev server that restarts with another token", () => {
  it("is paired with once, however many requests it refuses", async () => {
    const server = startServer();
    const ask = await loadPage();
    await ask();
    server.token = "second-token";

    await expect(Promise.all([ask(), ask(), ask()])).resolves.toStrictEqual([
      SERVED,
      SERVED,
      SERVED,
    ]);
    expect(server.pairings).toBe(2);
  });
});
