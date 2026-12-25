import { afterEach, describe, expect, it, vi } from "vitest";

import { LIVE_MAX_SHOTS } from "../../../live/live-protocol";
import type { VoiceMoment, VoiceSession } from "../../../protocol";
import { planFigure } from "../../voice/feedback/figure/figure-geometry";
import { stubFigureCanvas } from "../../voice/testing/figure-canvas";
import {
  voiceMoment,
  voicePassage,
  voiceSession,
  voiceShot,
} from "../../voice/testing/voice-fixture";
import { markedSource } from "./marked-source";

const SHOT = voiceShot("shot1");

const SAVE = voiceMoment("save", { atMs: 1000, shotId: "shot1" });
const LOGO = voiceMoment("logo", {
  atMs: 3000,
  rect: { height: 60, width: 60, x: 900, y: 500 },
  shotId: "shot1",
});
const PASSED = voiceMoment("passed", { atMs: 9000, shotId: "shot2" });

const SAID = voiceSession({
  moments: [SAVE, LOGO, PASSED],
  passages: [
    voicePassage("p1", {
      endMs: 4000,
      momentIds: ["save", "logo"],
      startMs: 1000,
      text: "move this there",
      wordMs: [1100, 1300, 3200],
    }),
  ],
  shots: [SHOT, voiceShot("shot2")],
});

function sourceOf(session: VoiceSession) {
  return markedSource({
    read: async (id) =>
      await Promise.resolve(id === session.id ? session : null),
    readShot: async ({ shot }) =>
      await Promise.resolve(new Blob([shot], { type: "image/jpeg" })),
  });
}

function outlineOf(moment: VoiceMoment): string {
  return planFigure({ moment, seed: moment.id, shot: SHOT }).path;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the pictures that leave the page", () => {
  it("gives each element its own picture, though both were on one screenshot", async () => {
    stubFigureCanvas();
    const source = sourceOf(SAID);

    const sent = await source.read("s1");
    const images = await Promise.all(
      ["save", "logo"].map(
        async (shot) => await source.readShot({ session: "s1", shot })
      )
    );

    expect(sent?.moments.map(({ shotId }) => shotId).slice(0, 2)).toStrictEqual(
      ["save", "logo"]
    );
    expect(images.map(({ type }) => type)).toStrictEqual([
      "image/jpeg",
      "image/jpeg",
    ]);
    await expect(
      Promise.all(images.map(async (image) => await image.text()))
    ).resolves.toStrictEqual([outlineOf(SAVE), outlineOf(LOGO)]);
  });

  it("leaves out the screenshots nothing was said about", async () => {
    const sent = await sourceOf(SAID).read("s1");

    expect(sent?.shots.map(({ id }) => id)).toStrictEqual(["save", "logo"]);
    expect(sent?.moments[2]?.shotId).toBeNull();
  });

  it("sends the plain screenshot from a browser that can't draw", async () => {
    const image = await sourceOf(SAID).readShot({
      session: "s1",
      shot: "logo",
    });

    await expect(image.text()).resolves.toBe("shot1");
  });
});

describe("the pictures of a long recording", () => {
  it("keeps a picture for every element of a recording too long to draw each", async () => {
    const moments = Array.from({ length: LIVE_MAX_SHOTS * 2 }, (_, index) =>
      voiceMoment(`m${index}`, {
        atMs: index * 1000,
        durationMs: 500,
        shotId: `shot${1 + Math.floor(index / 10)}`,
      })
    );
    const long = voiceSession({
      moments,
      passages: moments.map(({ atMs, id }) =>
        voicePassage(`said-${id}`, {
          endMs: atMs + 500,
          momentIds: [id],
          startMs: atMs,
          text: "this",
        })
      ),
      shots: Array.from({ length: LIVE_MAX_SHOTS / 5 }, (_, index) =>
        voiceShot(`shot${index + 1}`)
      ),
    });

    const sent = await sourceOf(long).read("s1");

    const ids = new Set(sent?.shots.map(({ id }) => id));
    expect(ids.size).toBeLessThanOrEqual(LIVE_MAX_SHOTS);
    expect(ids).toContain("m0");
    expect(sent?.shots).toHaveLength(ids.size);
    expect(
      sent?.moments.filter(({ shotId }) => shotId === null || !ids.has(shotId))
    ).toStrictEqual([]);
  });
});
