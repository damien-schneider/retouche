import "../../../instrument";
import { act, cleanup, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ENDPOINTS } from "../../../protocol";
import type { SessionLoad } from "./sync/session-sync";
import {
  denyMicrophone,
  holdMicrophone,
  isAnyoneListening,
  isMicrophoneOpen,
  listening,
} from "./testing/voice-browser";
import {
  press,
  recordSaying,
  setUpVoicePage,
  showVoicePage,
  startRecording,
  stopAndSave,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();

const record = recordSaying;

async function stop(): Promise<void> {
  await stopAndSave(route.server);
}

async function reload(): Promise<void> {
  cleanup();
  showVoicePage();
  await wait(100);
}

function analysisRuns(): number {
  return route
    .server()
    .calls.filter(({ path }) => path === ENDPOINTS.voiceAnalysis).length;
}

describe("finishing a review", () => {
  it("ends the session and asks the agent once for feedback", async () => {
    await record("the hero text is hard to read");
    await stop();

    expect(voice().phase).toBe("idle");
    expect(route.server().sessions.get("session-1")?.endedAt).toStrictEqual(
      expect.any(Number)
    );
    expect(analysisRuns()).toBe(1);
    expect(voice().analysis).toStrictEqual({ kind: "idle" });
    expect(voice().session?.feedback).toHaveLength(1);
  });

  it("settles the recording before feedback can be asked for", async () => {
    await record("the hero text is hard to read");
    act(() => {
      voice().actions.stop();
    });

    expect(voice().phase).toBe("idle");
    expect(voice().isSettling).toBeTruthy();

    await stop();

    expect(voice().isSettling).toBeFalsy();
    expect(analysisRuns()).toBe(1);
  });

  it("waits for the end when live feedback is off", async () => {
    showVoicePage();
    await press(() => {
      voice().actions.setPreferences({ isLive: false });
    });
    await press(() => {
      voice().actions.start();
    });
    listening().conclude("spacing is off in the nav");
    await wait(5000);

    expect(analysisRuns()).toBe(0);

    await stop();

    expect(analysisRuns()).toBe(1);
  });

  it("reports which agent failed", async () => {
    route.server().failAnalysisWith("The agent is not signed in.");
    await record("the card shadow is too strong");
    await stop();

    expect(voice().analysis).toMatchObject({
      agent: { id: "claude" },
      kind: "failed",
    });
  });
});

describe("live feedback", () => {
  it("runs while recording and catches up on words said during a run", async () => {
    const release = route.server().holdAnalysis();
    await record("the logo is blurry");
    await wait(1600);

    expect(voice().analysis).toMatchObject({
      agent: { id: "claude", name: "Claude Code" },
      kind: "running",
    });

    listening().conclude("and the menu jumps");
    await wait(3200);
    release();
    await wait(100);

    expect(analysisRuns()).toBe(2);
    expect(voice().session?.feedback).toHaveLength(2);
    expect(voice().analysis).toStrictEqual({ kind: "idle" });
  });

  it("asks no agent again at the end for words a run already has", async () => {
    const release = route.server().holdAnalysis();
    await record("the logo is blurry");
    await wait(1600);
    await stop();
    release();
    await wait(100);

    expect(analysisRuns()).toBe(1);
    expect(voice().analysis).toStrictEqual({ kind: "idle" });
  });

  it("stops asking after a failed run until you try again", async () => {
    route.server().failAnalysisWith("The agent is not signed in.");
    await record("the logo is blurry");
    await wait(1600);
    listening().conclude("and the menu jumps");
    await wait(3200);

    expect(analysisRuns()).toBe(1);

    await press(() => {
      voice().actions.analyze();
    });
    await wait(100);

    expect(analysisRuns()).toBe(2);
  });
});

describe("a run as it streams", () => {
  it("follows a run as the agent streams it, and lets go once it ends", async () => {
    route.server().analysisSteps = [
      { kind: "model", model: "claude-sonnet-5-5" },
      { kind: "thinking", text: "The logo " },
      { kind: "thinking", text: "looks soft." },
      {
        act: "read",
        id: "t1",
        kind: "tool",
        state: "running",
        title: "Read logo.svg",
      },
      { act: "read", id: "t1", kind: "tool", state: "done", title: "" },
      { kind: "answer", text: '{"items":[{"title":"Sharpen' },
    ];
    const release = route.server().holdAnalysis();
    await record("the logo is blurry");
    await wait(1600);

    expect(voice().run.read()).toMatchObject({
      agent: { id: "claude" },
      answer: '{"items":[{"title":"Sharpen',
      model: "claude-sonnet-5-5",
      thinking: "The logo looks soft.",
      tools: [{ act: "read", id: "t1", state: "done", title: "Read logo.svg" }],
    });

    release();
    await wait(100);

    expect(voice().run.read()).toBeNull();
    expect(voice().session?.feedback).toHaveLength(1);
  });
});

describe("closing the overlay mid-review", () => {
  it("asks no agent once the overlay is gone", async () => {
    await startRecording();
    listening().conclude("the card shadow is too strong");
    await wait(1300);
    cleanup();
    await wait(2000);

    expect(route.server().sessions.get("session-1")?.passages).toHaveLength(1);
    expect(analysisRuns()).toBe(0);
  });

  it("asks no agent once the overlay is gone while paused", async () => {
    await startRecording();
    listening().say("the card shadow is too strong");
    await press(() => {
      voice().actions.pause();
    });
    cleanup();
    await wait(3000);

    expect(route.server().sessions.get("session-1")?.passages).toHaveLength(1);
    expect(analysisRuns()).toBe(0);
  });
});

describe("dismissed cards", () => {
  it("drops a dismissed card right away and remembers it", async () => {
    await record("the button label is vague");
    await stop();
    const [card] = voice().session?.feedback ?? [];
    await press(() => {
      voice().actions.dismiss(card?.id ?? "");
    });

    expect(voice().session?.feedback).toStrictEqual([]);
    expect(voice().session?.dismissed).toStrictEqual([card]);
    expect(route.server().sessions.get("session-1")?.dismissed).toHaveLength(1);
  });

  it("brings a dismissed card back, even before its dismissal is saved", async () => {
    await record("the button label is vague");
    await stop();
    const [card] = voice().session?.feedback ?? [];
    const id = card?.id ?? "";
    await press(() => {
      voice().actions.dismiss(id);
      voice().actions.restore(id);
    });
    await wait(50);

    expect(voice().session?.feedback).toStrictEqual([card]);
    expect(voice().session?.dismissed).toStrictEqual([]);
    const saved = route.server().sessions.get("session-1");
    expect(saved?.feedback.map((item) => item.id)).toStrictEqual([id]);
    expect(saved?.dismissed).toStrictEqual([]);
  });

  it("keeps a card dismissed when a run lands after it", async () => {
    await record("the button label is vague");
    await stop();
    const [card] = voice().session?.feedback ?? [];
    const release = route.server().holdAnalysis();
    await press(() => {
      voice().actions.analyze();
    });
    await press(() => {
      voice().actions.dismiss(card?.id ?? "");
    });
    release();
    await wait(100);

    expect(analysisRuns()).toBe(2);
    expect(voice().session?.feedback).toStrictEqual([]);
    expect(voice().session?.dismissed).toStrictEqual([card]);
  });
});

describe("feedback cards", () => {
  it("stores an annotated figure for a card", async () => {
    await record("the price is misaligned");
    await stop();
    const [card] = voice().session?.feedback ?? [];
    const figure = await voice().actions.uploadFigure({
      feedback: card?.id ?? "",
      image: "data:image/png;base64,AAAA",
      moment: "moment-1",
    });

    expect(figure).toStrictEqual(expect.any(String));
  });
});

describe("past sessions", () => {
  it("keeps the session on disk when a new one begins", async () => {
    await record("the avatar is stretched");
    await stop();
    await press(() => {
      voice().actions.newSession();
    });

    expect(voice()).toMatchObject({ phase: "idle", session: null });
    expect(route.server().sessions.has("session-1")).toBeTruthy();
    expect(
      route.server().calls.filter(({ method }) => method === "POST")
    ).not.toContainEqual(
      expect.objectContaining({ path: ENDPOINTS.voiceHistory })
    );

    await reload();

    expect(voice().session).toBeNull();
  });

  it("reopens a past session with its feedback, and keeps it open across a reload", async () => {
    await record("the avatar is stretched");
    await stop();
    await press(() => {
      voice().actions.newSession();
    });
    let opening: Promise<SessionLoad> | null = null;
    await press(() => {
      opening = voice().actions.openSession("session-1");
    });
    await wait(100);

    await expect(opening).resolves.toBe("found");
    expect(voice().phase).toBe("idle");
    expect(voice().session?.feedback).toHaveLength(1);
    expect(isAnyoneListening()).toBeFalsy();

    await reload();

    expect(voice().session?.id).toBe("session-1");
  });

  it("says when a past session's files are gone", async () => {
    showVoicePage();
    await wait(100);
    let opening: Promise<SessionLoad> | null = null;
    await press(() => {
      opening = voice().actions.openSession("session-404");
    });
    await wait(100);

    await expect(opening).resolves.toBe("missing");
    expect(voice().session).toBeNull();
  });
});

describe("opening a past session while the dev server is down", () => {
  it("stays on the session shown", async () => {
    await record("the avatar is stretched");
    await stop();
    route.server().goDown();
    let opening: Promise<SessionLoad> | null = null;
    await press(() => {
      opening = voice().actions.openSession("session-2");
    });
    await wait(100);

    await expect(opening).resolves.toBe("failed");
    expect(voice().session?.id).toBe("session-1");
    expect(voice().problem).toBeNull();

    route.server().comeBack();
    await reload();

    expect(voice().session?.id).toBe("session-1");
  });
});

describe("reloading the page", () => {
  it("picks the recording back up after a quick reload", async () => {
    await record("the hero image is cropped");
    await wait(2000);
    const elapsed = voice().feed.read().elapsedMs;
    await reload();

    expect(voice().phase).toBe("recording");
    expect(isAnyoneListening()).toBeTruthy();
    expect(voice().session?.passages).toHaveLength(1);
    expect(voice().feed.read().elapsedMs).toBeGreaterThanOrEqual(elapsed);
  });

  it("brings back a finished review without recording", async () => {
    await record("the footer links are tiny");
    await stop();
    await reload();

    expect(voice().phase).toBe("idle");
    expect(isAnyoneListening()).toBeFalsy();
    expect(voice().session?.feedback).toHaveLength(1);
  });

  it("shows saved screenshots on demand", async () => {
    await record("the chart legend overlaps");
    await stop();
    await reload();
    await press(() => {
      void voice().actions.loadShot("shot-1");
    });

    expect(voice().shotUrls.get("shot-1")).toStrictEqual(expect.any(String));
  });
});

describe("reloading while the dev server is down", () => {
  it.each([
    [
      "the window regains focus",
      () => {
        fireEvent.focus(window);
      },
    ],
    [
      "trying again",
      () => {
        voice().actions.retrySync();
      },
    ],
  ])(
    "says when the review cannot be brought back, then brings it back when %s",
    async (_, bringBack) => {
      await record("the footer links are tiny");
      await stop();
      route.server().goDown();
      await reload();
      const whileDown = voice();
      route.server().comeBack();
      await press(bringBack);
      await wait(100);

      expect(whileDown.problem).not.toBeNull();
      expect(whileDown.session).toBeNull();
      expect(voice().problem).toBeNull();
      expect(voice().session?.passages).toHaveLength(1);
      expect(route.server().sessions.size).toBe(1);
    }
  );
});

describe("a recording cut short", () => {
  it("is reported as interrupted when the page was gone too long", async () => {
    await record("the tabs wrap badly");
    cleanup();
    await wait(30_000);
    showVoicePage();
    await wait(100);

    expect(voice()).toMatchObject({ phase: "idle", problem: "interrupted" });
    expect(voice().session?.passages).toHaveLength(1);
  });

  it("is reported as interrupted when it cannot resume", async () => {
    await record("the modal is off center");
    denyMicrophone();
    await reload();

    expect(voice()).toMatchObject({ phase: "idle", problem: "interrupted" });
    expect(voice().session?.passages).toHaveLength(1);
  });
});

describe("waiting for the microphone", () => {
  it("can be stopped before the microphone answers, and never leaves it open", async () => {
    const answer = holdMicrophone();
    await startRecording();
    const waiting = voice().phase;
    await press(() => {
      voice().actions.stop();
    });
    answer();
    await wait(100);

    expect(waiting).toBe("starting");
    expect(voice()).toMatchObject({ phase: "idle", session: null });
    expect(isMicrophoneOpen()).toBeFalsy();
    expect(isAnyoneListening()).toBeFalsy();
  });
});
