import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { LocalModel } from "../../../../../protocol";
import {
  LOCAL_FOLDER,
  localModel,
} from "../../../session/testing/server/fake-model-route";
import type { ModelDownload, Voice } from "../../../voice";
import { VoiceHarness } from "../../testing/voice-harness";
import { fakeVoice } from "../../voice-fixture";
import { LISTENING_GROUP_NAME } from "../hearing-choice";
import { LOCAL_MODELS_NAME } from "./local-model";

afterEach(cleanup);

function showListening(voice: Voice): void {
  render(<VoiceHarness voice={voice} />);
  fireEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`^${LISTENING_GROUP_NAME}`, "u"),
    })
  );
}

function line(name: string): HTMLElement {
  return within(
    screen.getByRole("group", { name: LOCAL_MODELS_NAME })
  ).getByRole("group", { name });
}

function row(name: string): HTMLElement {
  return within(line(name)).getByRole("button", {
    name: new RegExp(`^${name}`, "u"),
  });
}

function action(model: string, name: string): HTMLElement {
  return within(line(model)).getByRole("button", { name });
}

function downloading(
  model: LocalModel,
  download: ModelDownload
): ReadonlyMap<LocalModel, ModelDownload> {
  return new Map([[model, download]]);
}

describe("local models in the Listening picker", () => {
  it("sit apart from the other ways to listen, saying where they are kept", () => {
    const { voice } = fakeVoice({ transcribers: [localModel("local-small")] });
    showListening(voice);

    expect(
      within(
        screen.getByRole("group", { name: LISTENING_GROUP_NAME })
      ).queryByRole("button", { name: /^Local small/u })
    ).toBeNull();
    expect(screen.getByText(/^Audio stays on this computer/u).textContent).toBe(
      `Audio stays on this computer. Each model downloads once to ${LOCAL_FOLDER}, for every project.`
    );
  });

  it("downloads only from its Download button, never by being picked", () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small")],
    });
    showListening(voice);

    fireEvent.click(row("Local small"));
    const pickedFirst = actions.downloadModel.mock.calls.length;
    fireEvent.click(action("Local small", "Download 486 MB"));

    expect(row("Local small").hasAttribute("disabled")).toBeTruthy();
    expect(pickedFirst).toBe(0);
    expect(actions.downloadModel).toHaveBeenCalledWith("local-small");
    expect(actions.setPreferences).not.toHaveBeenCalled();
  });
});

describe("a local model downloading in the Listening picker", () => {
  it("shows how far it is on its row, with a way to stop it", () => {
    const { actions, voice } = fakeVoice({
      downloads: downloading("local-small", {
        kind: "downloading",
        received: 121_500_000,
        total: 486_000_000,
      }),
      transcribers: [localModel("local-small", "downloading")],
    });
    showListening(voice);

    fireEvent.click(action("Local small", "Cancel"));

    expect(row("Local small").textContent).toBe(
      "Local smallDownloading · 122 MB of 486 MB"
    );
    expect(
      within(row("Local small"))
        .getByRole("progressbar")
        .getAttribute("aria-valuenow")
    ).toBe("25");
    expect(
      within(line("Local small")).queryByRole("button", { name: /^Download/u })
    ).toBeNull();
    expect(actions.cancelModel).toHaveBeenCalledWith("local-small");
  });

  it("says it is starting before the first bytes arrive", () => {
    const { voice } = fakeVoice({
      transcribers: [localModel("local-small", "downloading")],
    });
    showListening(voice);

    expect(row("Local small").textContent).toBe(
      "Local smallStarting the download…"
    );
  });
});

describe("a local model whose download failed", () => {
  it("says why, and downloads again from its button", () => {
    const error = "Local small came back damaged: try again.";
    const { actions, voice } = fakeVoice({
      downloads: downloading("local-small", { error, kind: "failed" }),
      transcribers: [localModel("local-small")],
    });
    showListening(voice);

    fireEvent.click(action("Local small", "Download 486 MB"));

    expect(row("Local small").textContent).toBe(`Local small${error}`);
    expect(actions.downloadModel).toHaveBeenCalledWith("local-small");
  });
});

describe("a downloaded local model", () => {
  it("listens through it when picked", () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);
    const hint = row("Local small").textContent;

    fireEvent.click(row("Local small"));

    expect(hint).toBe("Local smallNemotron 3.5");
    expect(actions.setPreferences).toHaveBeenCalledWith({
      hearing: "transcriber",
      transcriber: "local-small",
    });
  });

  it("deletes it on a second press, chosen or not", () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);

    fireEvent.click(action("Local small", "Delete Local small"));
    const deletedFirst = actions.deleteModel.mock.calls.length;
    fireEvent.click(action("Local small", "Confirm delete"));

    expect(deletedFirst).toBe(0);
    expect(actions.deleteModel).toHaveBeenCalledWith("local-small");
  });

  it("keeps it when focus leaves before the second press", () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);

    fireEvent.click(action("Local small", "Delete Local small"));
    fireEvent.blur(action("Local small", "Confirm delete"));

    expect(action("Local small", "Delete Local small")).toBeTruthy();
    expect(actions.deleteModel).not.toHaveBeenCalled();
  });
});
