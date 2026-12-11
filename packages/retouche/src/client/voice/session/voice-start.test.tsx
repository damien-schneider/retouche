import "../../../instrument";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ListedAgent } from "../../../protocol";
import { ProblemReason } from "../view/voice-problem";
import {
  holdMicrophone,
  offerOnDevice,
  plugMicrophones,
  setMicPermission,
} from "./testing/voice-browser";
import { chooseHearing, clickStart } from "./testing/voice-listening";
import {
  press,
  readyRoute,
  setUpVoicePage,
  showVoicePage,
  startRecording,
  voice,
  wait,
} from "./testing/voice-page";

setUpVoicePage();

describe("before recording", () => {
  it("explains that this browser cannot transcribe and refuses to start", async () => {
    vi.stubGlobal("SpeechRecognition", null);
    await startRecording();

    expect(voice()).toMatchObject({ phase: "idle", problem: "unsupported" });
  });

  it("explains that nothing can be saved without the dev route", async () => {
    showVoicePage({ kind: "missing" });
    await press(() => {
      voice().actions.start();
    });

    expect(voice()).toMatchObject({ phase: "idle", problem: "route-missing" });
  });

  it("refuses to start against a dev server still running another version of Retouche", async () => {
    showVoicePage({ kind: "outdated" });
    await press(() => {
      voice().actions.start();
    });

    expect(voice()).toMatchObject({ phase: "idle", problem: "route-outdated" });
  });

  it("refuses to start against a dev server that turns this page away, giving its reason", async () => {
    const reason = "Retouche only answers this machine.";
    showVoicePage({ kind: "refused", message: reason });
    await press(() => {
      voice().actions.start();
    });
    render(<ProblemReason id="reason" voice={voice()} />);

    expect(voice()).toMatchObject({ phase: "idle", problem: "route-refused" });
    expect(screen.getByText(reason)).toBeTruthy();
    expect(screen.queryByText(/allowedHosts/)).toBeNull();
  });
});

describe("what the browser already tells before recording", () => {
  it("refuses to start while the browser blocks the microphone", async () => {
    setMicPermission("denied");
    showVoicePage();
    await wait(0);
    await clickStart();

    expect(voice()).toMatchObject({ phase: "idle", problem: "mic-denied" });
  });

  it("starts as soon as the microphone is allowed again", async () => {
    plugMicrophones(["MacBook Pro Microphone"], { isAllowed: true });
    setMicPermission("denied");
    showVoicePage();
    await wait(0);
    await press(() => {
      setMicPermission("granted");
    });
    await clickStart();

    expect(voice()).toMatchObject({ phase: "recording", problem: null });
  });

  it("refuses to start when the microphone is allowed but none is plugged in", async () => {
    setMicPermission("granted");
    showVoicePage();
    await wait(0);
    await clickStart();

    expect(voice()).toMatchObject({ phase: "idle", problem: "mic-missing" });
  });

  it("refuses to listen on this device in a language it can't recognize", async () => {
    offerOnDevice({ "en-US": "unavailable" });
    await chooseHearing("device");
    holdMicrophone();
    await clickStart();

    expect(voice()).toMatchObject({ phase: "idle", problem: "speech-pack" });
  });
});

describe("the agents on offer", () => {
  it("only offers the agents the dev server found", async () => {
    const codex: ListedAgent = {
      id: "codex",
      hasSettings: false,
      kind: "command",
      name: "Codex",
      state: "ready",
    };
    showVoicePage(readyRoute([codex]));
    await wait(0);

    expect(voice().agents).toStrictEqual([codex]);
    expect(voice().preferences.agent).toBe("codex");
  });

  it("picks a signed-in agent until you choose one", async () => {
    showVoicePage(
      readyRoute([
        {
          id: "claude",
          hasSettings: false,
          kind: "command",
          name: "Claude Code",
          state: "signed-out",
        },
        {
          id: "codex",
          hasSettings: false,
          kind: "command",
          name: "Codex",
          state: "ready",
        },
      ])
    );
    await wait(0);

    expect(voice().preferences.agent).toBe("codex");
  });
});
