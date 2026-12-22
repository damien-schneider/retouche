import "../../../instrument";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { ENDPOINTS, ROUTE_BASE } from "../../../protocol";
import { network } from "../../testing/network";
import {
  press,
  recordSaying,
  setUpVoicePage,
  stopAndSave,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();
const SESSION_URL = `*${ROUTE_BASE}${ENDPOINTS.voiceSession}`;

function holdLoadOf(id: string): () => void {
  const gate = Promise.withResolvers<null>();
  network.use(
    http.get(SESSION_URL, async ({ request }) => {
      const asked = new URL(request.url).searchParams.get("id") ?? "";
      if (asked === id) {
        await gate.promise;
      }
      return HttpResponse.json(route.server().sessions.get(asked));
    })
  );
  return () => {
    gate.resolve(null);
  };
}

async function loadShot(): Promise<void> {
  await press(() => {
    void voice().actions.loadShot("shot-1");
  });
}

async function open(id: string): Promise<void> {
  await press(() => {
    void voice().actions.openSession(id);
  });
}

describe("opening one past session, then another", () => {
  it("shows the last one asked for, even when the first loads later", async () => {
    await recordSaying("the avatar is stretched");
    await stopAndSave(route.server);
    const first = route.server().sessions.get("session-1");
    if (first) {
      route.server().sessions.set("session-2", { ...first, id: "session-2" });
      route.server().sessions.set("session-3", { ...first, id: "session-3" });
    }
    const release = holdLoadOf("session-2");
    await open("session-2");
    await open("session-3");
    release();
    await wait(100);

    expect(voice().session?.id).toBe("session-3");
  });
});

describe("a screenshot that did not load", () => {
  it("loads when asked for again", async () => {
    await recordSaying("the chart legend overlaps");
    await stopAndSave(route.server);
    await open("session-1");
    network.use(
      http.get(
        `*${ROUTE_BASE}${ENDPOINTS.voiceShot}`,
        () => HttpResponse.error(),
        { once: true }
      )
    );
    await loadShot();
    const afterFailure = voice().shotUrls.get("shot-1");
    await loadShot();

    expect(afterFailure).toBeUndefined();
    expect(voice().shotUrls.get("shot-1")).toStrictEqual(expect.any(String));
  });
});
