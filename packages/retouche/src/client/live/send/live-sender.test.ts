import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { VoiceSession } from "../../../protocol";
import {
  voiceMoment,
  voicePassage,
  voiceSession,
  voiceShot,
} from "../../voice/testing/voice-fixture";
import type { LiveUpload } from "../live";
import { LiveSender } from "./live-sender";
import { routeReceiver } from "./receiver";
import { pass, serveReceiver } from "./testing/fake-receiver";

const ROUTE = "/api/retouche-live";

const POINTED = voiceMoment("m1", { shotId: "shot1" });

const SAID = voiceSession({
  id: "s1",
  moments: [{ ...POINTED, element: { ...POINTED.element, stamps: [] } }],
  passages: [voicePassage("p1", { momentIds: ["m1"], text: "make it blue" })],
  revision: 3,
  shots: [voiceShot("shot1"), voiceShot("shot2")],
});

const senders: LiveSender[] = [];

function sendingFrom(...sessions: VoiceSession[]) {
  const stored = new Map(sessions.map((session) => [session.id, session]));
  const shown: LiveUpload[] = [];
  const sender = new LiveSender(
    routeReceiver(ROUTE),
    {
      read: async (id) => await Promise.resolve(stored.get(id) ?? null),
      readShot: async ({ shot }) =>
        await Promise.resolve(new Blob([shot], { type: "image/jpeg" })),
    },
    {
      onFailed: () => {},
      onReceipt: () => {},
      onUpload: (upload) => {
        shown.push(upload);
      },
    }
  );
  senders.push(sender);
  return { sender, shown, stored };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const sender of senders.splice(0)) {
    sender.close();
  }
  vi.useRealTimers();
});

describe("keeping a receiver up to date", () => {
  it("delivers the recording and each of its screenshots", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    const { sender, shown } = sendingFrom(SAID);

    sender.send("s1");
    await vi.waitFor(() => {
      expect(shown.at(-1)).toBe("sent");
    });

    expect(route.sessions.get("s1")?.passages[0]?.text).toBe("make it blue");
    expect([...route.shots.keys()]).toStrictEqual(["shot1", "shot2"]);
  });

  it("sends the newest state once more when it moved on during a request", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    const { sender, shown, stored } = sendingFrom(SAID);

    sender.send("s1");
    for (const revision of [4, 5, 6]) {
      stored.set("s1", { ...SAID, revision });
      sender.send("s1");
    }
    await vi.waitFor(() => {
      expect(shown.at(-1)).toBe("sent");
    });

    expect(route.sessions.get("s1")?.revision).toBe(6);
    expect(
      route.requests.filter((kind) => kind === "session").length
    ).toBeLessThanOrEqual(2);
  });
});

describe("healing", () => {
  it("sends the recording again by itself after a lost request", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.next.session = ["lost"];
    const { sender, shown } = sendingFrom(SAID);

    sender.send("s1");
    await vi.waitFor(() => {
      expect(shown.at(-1)).toBe("failed");
    });
    await pass(2100);
    await vi.waitFor(() => {
      expect(shown.at(-1)).toBe("sent");
    });

    expect(route.sessions.has("s1")).toBeTruthy();
  });

  it("sends again only the screenshot that got lost", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    const { sender, shown } = sendingFrom(SAID);
    route.next.shot = [500];

    sender.send("s1");
    await vi.waitFor(() => {
      expect(shown.at(-1)).toBe("failed");
    });
    expect([...route.shots.keys()]).toStrictEqual(["shot2"]);
    await pass(2100);
    await vi.waitFor(() => {
      expect(shown.at(-1)).toBe("sent");
    });

    expect(route.shots.has("shot1")).toBeTruthy();
    expect(route.requests.filter((kind) => kind === "shot")).toHaveLength(3);
  });
});

describe("while the receiver does not answer", () => {
  it.each([404, 401])(
    "waits longer each time while refused with %i, and gets through once let in",
    async (status) => {
      const route = serveReceiver(location.origin + ROUTE);
      route.outage = status;
      const { sender, shown } = sendingFrom(SAID);

      sender.send("s1");
      await pass(60_000);
      const attempts = route.requests.length;
      expect(shown.at(-1)).toBe("failed");
      // At 0, 2, 6, 14 and 30 seconds, then every 30.
      expect(attempts).toBeGreaterThanOrEqual(5);
      expect(attempts).toBeLessThanOrEqual(6);

      route.outage = null;
      await pass(31_000);

      expect(shown.at(-1)).toBe("sent");
      expect(route.sessions.has("s1")).toBeTruthy();
    }
  );

  it("does not wait once the browser is online again", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.outage = "lost";
    const { sender, shown } = sendingFrom(SAID);
    sender.send("s1");
    await pass(20_000);
    route.outage = null;

    window.dispatchEvent(new Event("online"));
    await pass(200);

    expect(shown.at(-1)).toBe("sent");
    expect(route.sessions.has("s1")).toBeTruthy();
  });

  it("tries at once when asked to", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.outage = "lost";
    const { sender, shown } = sendingFrom(SAID);
    sender.send("s1");
    await pass(20_000);
    route.outage = null;

    sender.retry();
    expect(shown.at(-1)).toBe("sending");
    await pass(200);

    expect(shown.at(-1)).toBe("sent");
  });
});

describe("a closed sender", () => {
  it("asks nothing more", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.outage = 404;
    const { sender } = sendingFrom(SAID);
    sender.send("s1");
    await pass(100);
    const attempts = route.requests.length;

    sender.close();
    await pass(120_000);
    window.dispatchEvent(new Event("online"));
    await pass(1000);

    expect(route.requests).toHaveLength(attempts);
  });
});

describe("the address of the route", () => {
  it("refuses another site, which would get the recording", () => {
    expect(() => routeReceiver("https://elsewhere.example/live")).toThrow(
      /only sends recordings to the app itself/
    );
  });
});
