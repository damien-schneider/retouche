import { setTimeout as delay } from "node:timers/promises";

import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import {
  type ListedTranscriber,
  REQUEST_HEADER,
  RETOUCHE_VERSION,
  STATUS_MARKER,
} from "../../protocol";
import { network } from "../testing/network";
import { type DevRouteState, useDevRoute } from "./use-dev-route";

function serverAnswers(answer: () => Response): void {
  network.use(http.all("*", answer));
}

async function routeFound(): Promise<DevRouteState> {
  const { result } = renderHook(() => useDevRoute(false));
  await waitFor(() => {
    expect(result.current[0].kind).not.toBe("checking");
  });
  return result.current[0];
}

describe("finding the dev route", () => {
  it("uses a dev route from this version of Retouche", async () => {
    serverAnswers(() =>
      Response.json({
        agents: [
          {
            id: "claude",
            kind: "command",
            name: "Claude Code",
            state: "ready",
          },
        ],
        editor: "vscode",
        marker: STATUS_MARKER,
        transcribers: [],
        version: RETOUCHE_VERSION,
      })
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "ready" });
  });

  it("finds no route where the app answers with its own page", async () => {
    serverAnswers(
      () =>
        new Response("<!doctype html><title>App</title>", {
          headers: { "content-type": "text/html" },
        })
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "missing" });
  });

  it("finds no route where nothing answers", async () => {
    serverAnswers(() =>
      Response.json({ error: "Not found." }, { status: 404 })
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "missing" });
  });
});

describe("a dev server still running another release", () => {
  it("tells a dev server still running another version of Retouche from one without it", async () => {
    serverAnswers(() =>
      Response.json({
        agents: ["claude", "codex"],
        editor: "vscode",
        marker: STATUS_MARKER,
      })
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "outdated" });
  });

  it("tells a dev server still running another release with the same answers", async () => {
    serverAnswers(() =>
      Response.json({
        editor: "vscode",
        marker: STATUS_MARKER,
        version: `${RETOUCHE_VERSION}-previous`,
      })
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "outdated" });
  });
});

describe("a dev route that cannot serve the page", () => {
  it.each([
    "Retouche does not answer on app.test. Add it to RETOUCHE_HOSTS or allowedHosts.",
    "Retouche only answers this machine.",
  ])(
    "passes on the route's reason for turning the page away: %s",
    async (reason) => {
      serverAnswers(() => Response.json({ error: reason }, { status: 403 }));

      await expect(routeFound()).resolves.toStrictEqual({
        kind: "refused",
        message: reason,
      });
    }
  );

  it("passes on the route's reason for failing on invalid options", async () => {
    const reason = 'Retouche editor "vim" is not one of cursor, vscode.';
    serverAnswers(() => Response.json({ error: reason }, { status: 500 }));

    await expect(routeFound()).resolves.toStrictEqual({
      kind: "refused",
      message: reason,
    });
  });

  it("finds no route where the app fails with its own error page", async () => {
    serverAnswers(
      () =>
        new Response("<!doctype html><title>Error</title>", {
          headers: { "content-type": "text/html" },
          status: 500,
        })
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "missing" });
  });
});

const PAIR_URL = "http://127.0.0.1:41234/";

interface PairingServer {
  token: string;
  transcribers: string[];
}

function pairingServer(server: PairingServer) {
  network.use(
    http.get(PAIR_URL, () => Response.json({ token: server.token })),
    http.all("*", ({ request }) =>
      request.headers.get(REQUEST_HEADER) === server.token
        ? Response.json({
            agents: [],
            editor: "vscode",
            marker: STATUS_MARKER,
            transcribers: server.transcribers.map((id) => ({
              id,
              name: id,
              source: "saved",
            })),
            version: RETOUCHE_VERSION,
          })
        : Response.json({ error: "Unpaired.", pair: 41_234 })
    )
  );
}

describe("pairing with the machine running the dev server", () => {
  it("gets the token from the dev server's own machine, then uses the route", async () => {
    pairingServer({ token: "first-token", transcribers: [] });

    await expect(routeFound()).resolves.toMatchObject({ kind: "ready" });
  });

  it("says the page cannot pair where it cannot reach the dev server's loopback", async () => {
    network.use(
      http.get(PAIR_URL, () => HttpResponse.error()),
      http.all("*", () =>
        Response.json({ error: "Unpaired.", pair: 41_234 }, { status: 401 })
      )
    );

    await expect(routeFound()).resolves.toMatchObject({ kind: "unpaired" });
  });

  it("pairs again when the dev server restarts with a new token", async () => {
    const server: PairingServer = {
      token: "before-restart",
      transcribers: [],
    };
    pairingServer(server);
    const { result } = renderHook(() => useDevRoute(true));
    await waitFor(() => {
      expect(result.current[0].kind).toBe("ready");
    });

    server.token = "after-restart";
    server.transcribers = ["groq"];
    await act(async () => {
      await result.current[1]();
    });

    expect(result.current[0]).toMatchObject({
      status: { transcribers: [{ id: "groq" }] },
    });
  });
});

describe("checking the dev route again", () => {
  it("checks on coming back to the page, so an agent signed in meanwhile shows as ready", async () => {
    let state = "signed-out";
    serverAnswers(() =>
      Response.json({
        agents: [{ id: "codex", kind: "command", name: "Codex", state }],
        editor: "vscode",
        marker: STATUS_MARKER,
        transcribers: [],
        version: RETOUCHE_VERSION,
      })
    );
    const { result } = renderHook(() => useDevRoute(true));
    await waitFor(() => {
      expect(result.current[0].kind).toBe("ready");
    });

    state = "ready";
    window.dispatchEvent(new Event("focus"));

    await waitFor(() => {
      expect(result.current[0]).toMatchObject({
        status: { agents: [{ state: "ready" }] },
      });
    });
  });

  it("checks when asked, so a key saved from the overlay is listed", async () => {
    let transcribers: ListedTranscriber[] = [];
    serverAnswers(() =>
      Response.json({
        agents: [],
        editor: "vscode",
        marker: STATUS_MARKER,
        transcribers,
        version: RETOUCHE_VERSION,
      })
    );
    const { result } = renderHook(() => useDevRoute(true));
    await waitFor(() => {
      expect(result.current[0].kind).toBe("ready");
    });

    transcribers = [{ id: "groq", name: "Groq", source: "saved" }];
    await act(async () => {
      await result.current[1]();
    });

    expect(result.current[0]).toMatchObject({ status: { transcribers } });
  });
});

describe("a list of agents sent before every agent answered", () => {
  it("is asked again until it is whole, without leaving the page", async () => {
    let requests = 0;
    serverAnswers(() => {
      requests++;
      const isListing = requests === 1;
      return Response.json({
        agents: isListing
          ? []
          : [{ id: "omp", kind: "acp", name: "Oh My Pi", state: "unchecked" }],
        editor: "vscode",
        isListing,
        marker: STATUS_MARKER,
        transcribers: [],
        version: RETOUCHE_VERSION,
      });
    });
    const { result } = renderHook(() => useDevRoute(true));

    await waitFor(
      () => {
        expect(result.current[0]).toMatchObject({
          status: { agents: [{ id: "omp" }] },
        });
      },
      { timeout: 4000 }
    );

    expect(requests).toBe(2);
  });
});

describe("a check that fails once the route was found", () => {
  it("keeps the route, so code already shown is not replaced by setup steps", async () => {
    let isFailing = false;
    serverAnswers(() =>
      isFailing
        ? Response.json({ error: "Retouche route failed." }, { status: 500 })
        : Response.json({
            agents: [],
            editor: "vscode",
            marker: STATUS_MARKER,
            transcribers: [],
            version: RETOUCHE_VERSION,
          })
    );
    const { result } = renderHook(() => useDevRoute(false));
    await waitFor(() => {
      expect(result.current[0].kind).toBe("ready");
    });

    isFailing = true;
    await act(async () => {
      await result.current[1]();
    });

    expect(result.current[0].kind).toBe("ready");
  });
});

function statusOf(editor: string): Response {
  return Response.json({
    agents: [],
    editor,
    marker: STATUS_MARKER,
    transcribers: [],
    version: RETOUCHE_VERSION,
  });
}

describe("two checks at once", () => {
  it("keeps the latest answer when an older check answers after it", async () => {
    const slow = Promise.withResolvers<null>();
    const requests: string[] = [];
    network.use(
      http.all("*", async () => {
        requests.push("status");
        if (requests.length > 1) {
          return statusOf("cursor");
        }
        await slow.promise;
        return statusOf("vscode");
      })
    );
    const { result } = renderHook(() => useDevRoute(false));
    await waitFor(() => {
      expect(requests).toHaveLength(1);
    });
    await act(async () => {
      await result.current[1]();
    });
    slow.resolve(null);
    await act(async () => {
      await delay(20);
    });

    expect(result.current[0]).toMatchObject({ status: { editor: "cursor" } });
  });
});
