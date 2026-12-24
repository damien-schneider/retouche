import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LISTEN_ORIGIN } from "../../../live/live-protocol";
import { voicePassage, voiceSession } from "../../voice/testing/voice-fixture";
import type { LiveListener } from "../live";
import { ListenerLink } from "./listener-link";
import {
  type FakeReceiver,
  pass,
  serveReceiver,
} from "./testing/fake-receiver";

const CODE = "ABCD-2345";

const SAID = voiceSession({
  id: "s1",
  passages: [voicePassage("p1", { text: "make it blue" })],
});

const links: ListenerLink[] = [];

function pageWith(openId: string | null) {
  const shown: LiveListener[] = [];
  const link = new ListenerLink({
    onChange: (listener) => {
      shown.push(listener);
    },
    openId: () => openId,
    source: {
      read: async () => await Promise.resolve(SAID),
      readShot: async () => await Promise.reject(new Error("No screenshot")),
    },
  });
  links.push(link);
  return { link, shown };
}

function serveListener(): FakeReceiver {
  const listener = serveReceiver(LISTEN_ORIGIN);
  listener.code = CODE;
  listener.hasAgent = false;
  return listener;
}

async function connect(link: ListenerLink, code: string): Promise<void> {
  const connecting = link.connect(code);
  await pass(100);
  await connecting;
  await pass(100);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const link of links.splice(0)) {
    link.close();
  }
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("connecting to retouche listen", () => {
  it("asks this computer nothing before the person connects", async () => {
    const listener = serveListener();
    const { link } = pageWith("s1");

    link.resume();
    link.send("s1");
    link.retry();
    await pass(30_000);

    expect(listener.requests).toStrictEqual([]);
  });

  it("hands over the open recording as soon as it is connected", async () => {
    const listener = serveListener();
    const { link, shown } = pageWith("s1");

    await connect(link, CODE);

    expect(shown.at(-1)).toStrictEqual({ hasAgent: false, kind: "connected" });
    expect(listener.sessions.get("s1")?.passages).toHaveLength(1);
  });

  it("says the code is wrong", async () => {
    serveListener();
    const { link, shown } = pageWith("s1");

    await connect(link, "WRONG");

    expect(shown.at(-1)).toStrictEqual({ kind: "off", problem: "wrong-code" });
  });

  it.each(["lost", 404] as const)(
    "says nothing of Retouche answers (%s)",
    async (answer) => {
      serveListener().outage = answer;
      const { link, shown } = pageWith("s1");

      await connect(link, CODE);

      expect(shown.at(-1)).toStrictEqual({
        kind: "off",
        problem: "unreachable",
      });
    }
  );
});

describe("while connected", () => {
  it("notices the agent that starts to listen, without a word said", async () => {
    const listener = serveListener();
    const { link, shown } = pageWith("s1");
    await connect(link, CODE);

    listener.hasAgent = true;
    await pass(4000);

    expect(shown.at(-1)).toStrictEqual({ hasAgent: true, kind: "connected" });
  });

  it("leaves this computer alone while the tab is hidden", async () => {
    const listener = serveListener();
    const { link } = pageWith("s1");
    await connect(link, CODE);
    const asked = listener.requests.length;

    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await pass(30_000);

    expect(listener.requests).toHaveLength(asked);
  });

  it("stays connected through one lost request", async () => {
    const listener = serveListener();
    const { link, shown } = pageWith("s1");
    await connect(link, CODE);

    listener.next.session = ["lost"];
    await pass(10_000);

    expect(shown.at(-1)?.kind).toBe("connected");
  });

  it.each(["lost", 401] as const)(
    "says the listener is gone once it stops or starts again (%s)",
    async (outage) => {
      const listener = serveListener();
      const { link, shown } = pageWith("s1");
      await connect(link, CODE);
      await pass(100);

      listener.outage = outage;
      await pass(10_000);
      expect(shown.at(-1)).toStrictEqual({ kind: "off", problem: "gone" });
      const asked = listener.requests.length;
      await pass(60_000);

      expect(listener.requests).toHaveLength(asked);
    }
  );
});

describe("the next page of the tab", () => {
  it("goes on without a new code", async () => {
    const listener = serveListener();
    const before = pageWith("s1");
    await connect(before.link, CODE);
    before.link.close();
    listener.sessions.clear();

    const after = pageWith("s1");
    after.link.resume();
    await pass(100);

    expect(after.shown.at(-1)?.kind).toBe("connected");
    expect(listener.sessions.has("s1")).toBeTruthy();
  });

  it("stays disconnected once the person disconnected", async () => {
    const listener = serveListener();
    const before = pageWith("s1");
    await connect(before.link, CODE);
    before.link.disconnect();
    const asked = listener.requests.length;

    pageWith("s1").link.resume();
    await pass(10_000);

    expect(listener.requests).toHaveLength(asked);
  });
});
