import "../../../instrument";
import { describe, expect, it, vi } from "vitest";

import type { ListedTranscriber } from "../../../protocol";
import {
  localModel,
  type ModelServer,
  serveModelRoute,
} from "./testing/server/fake-model-route";
import {
  press,
  readyRoute,
  setUpVoicePage,
  showSession,
  showVoicePage,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();

async function showWithModels(
  transcribers: ListedTranscriber[]
): Promise<ModelServer> {
  route.server().transcribers = transcribers;
  const model = serveModelRoute(route.server());
  showVoicePage(readyRoute(undefined, transcribers));
  await wait(0);
  return model;
}

function warmed(model: ModelServer) {
  return model.received.filter(({ action }) => action === "warm");
}

describe("a local model not downloaded yet", () => {
  it("is never listened through on its own", async () => {
    vi.stubGlobal("SpeechRecognition", null);
    await showWithModels([localModel("local-small")]);

    expect(voice().preferences.hearing).not.toBe("transcriber");
    expect(voice().problem).toBe("unsupported");
  });

  it("shows how far the download is, then listens through it", async () => {
    const model = await showWithModels([localModel("local-small")]);
    await press(() => {
      voice().actions.downloadModel("local-small");
    });
    model.say({ kind: "progress", received: 120, total: 480 });
    await wait(20);
    const during = voice().downloads.get("local-small");
    const chosenDuring = voice().preferences.hearing;
    model.say({ kind: "done" });
    await wait(20);

    expect(during).toStrictEqual({
      kind: "downloading",
      received: 120,
      total: 480,
    });
    expect(chosenDuring).toBe("browser");
    expect(voice().downloads.size).toBe(0);
    expect(voice().transcribers).toStrictEqual([
      localModel("local-small", "ready"),
    ]);
    expect(voice().preferences).toMatchObject({
      hearing: "transcriber",
      transcriber: "local-small",
    });
  });
});

describe("a local model that fails to download", () => {
  it("says why and keeps listening as before", async () => {
    const model = await showWithModels([localModel("local-small")]);
    await press(() => {
      voice().actions.downloadModel("local-small");
    });
    model.say({
      error: "Local small came back damaged: try again.",
      kind: "failed",
    });
    await wait(20);

    expect(voice().downloads.get("local-small")).toStrictEqual({
      error: "Local small came back damaged: try again.",
      kind: "failed",
    });
    expect(voice().preferences.hearing).toBe("browser");
  });

  it("says the download stopped when the dev server goes away halfway", async () => {
    const model = await showWithModels([localModel("local-small")]);
    await press(() => {
      voice().actions.downloadModel("local-small");
    });
    model.say({ kind: "progress", received: 120, total: 480 });
    await wait(20);
    model.hangUp();
    await wait(20);

    expect(voice().downloads.get("local-small")).toStrictEqual({
      error: "The download stopped before the end: try again.",
      kind: "failed",
    });
    expect(voice().preferences.hearing).toBe("browser");
  });

  it("says why the dev server refused to download it", async () => {
    const model = await showWithModels([localModel("local-small")]);
    model.refuseWith("Another model is downloading: wait for it to finish.");
    await press(() => {
      voice().actions.downloadModel("local-small");
    });

    expect(voice().downloads.get("local-small")).toStrictEqual({
      error: "Another model is downloading: wait for it to finish.",
      kind: "failed",
    });
  });
});

describe("a local model downloading", () => {
  it("stops when cancelled, choosing nothing", async () => {
    const model = await showWithModels([localModel("local-small")]);
    await press(() => {
      voice().actions.downloadModel("local-small");
    });
    await press(() => {
      void voice().actions.cancelModel("local-small");
    });

    expect(model.received.map(({ action }) => action)).toStrictEqual([
      "download",
      "cancel",
    ]);
    expect(voice().downloads.size).toBe(0);
    expect(voice().transcribers).toStrictEqual([localModel("local-small")]);
    expect(voice().preferences.hearing).toBe("browser");
  });

  it("keeps showing a download started before the page reloaded", async () => {
    const model = await showWithModels([
      localModel("local-small", "downloading"),
    ]);
    model.say({ kind: "progress", received: 300, total: 480 });
    await wait(20);

    expect(model.received).toStrictEqual([
      { action: "download", model: "local-small" },
    ]);
    expect(voice().downloads.get("local-small")).toStrictEqual({
      kind: "downloading",
      received: 300,
      total: 480,
    });
  });
});

describe("a downloaded local model", () => {
  it("listens through what still works once deleted", async () => {
    await showWithModels([localModel("local-small", "ready")]);
    await press(() => {
      voice().actions.setPreferences({
        hearing: "transcriber",
        transcriber: "local-small",
      });
    });
    const chosen = voice().preferences.hearing;
    await press(() => {
      void voice().actions.deleteModel("local-small");
    });

    expect(chosen).toBe("transcriber");
    expect(voice().transcribers).toStrictEqual([localModel("local-small")]);
    expect(voice().preferences.hearing).toBe("browser");
  });
});

describe("loading a downloaded local model ahead of speech", () => {
  it("starts loading while Session is shown, ahead of the first word", async () => {
    vi.stubGlobal("SpeechRecognition", null);
    const model = await showWithModels([localModel("local-small", "ready")]);

    expect(warmed(model)).toStrictEqual([
      { action: "warm", model: "local-small" },
    ]);
  });

  it("loads again when Session comes back, never while hidden", async () => {
    vi.stubGlobal("SpeechRecognition", null);
    const model = await showWithModels([localModel("local-small", "ready")]);
    await showSession(false);
    model.received.length = 0;
    await wait(20);
    const whileHidden = warmed(model).length;
    await showSession(true);

    expect(whileHidden).toBe(0);
    expect(warmed(model)).toStrictEqual([
      { action: "warm", model: "local-small" },
    ]);
  });

  it("loads as soon as its download makes it the way to listen", async () => {
    const model = await showWithModels([localModel("local-small")]);
    await press(() => {
      voice().actions.downloadModel("local-small");
    });
    model.say({ kind: "done" });
    await wait(20);

    expect(warmed(model)).toStrictEqual([
      { action: "warm", model: "local-small" },
    ]);
  });
});
