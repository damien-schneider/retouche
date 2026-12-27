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
  openOptions,
  pickedLabel,
  pickOption,
} from "../../../../testing/select-field";
import {
  LOCAL_FOLDER,
  localModel,
} from "../../../session/testing/server/fake-model-route";
import { fakeVoice } from "../../../testing/voice-fixture";
import type { ModelDownload, Voice } from "../../../voice";
import { VoiceHarness } from "../../testing/voice-harness";
import { SPEECH_TO_TEXT_NAME } from "../hearing-choice";
import { LISTENING_GROUP_NAME } from "../language-select";
import { CANCEL_DOWNLOAD_NAME, CONFIRM_DELETE_NAME } from "./local-model";

const DELETE_NAME = "Delete Local small";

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
  return screen.getByRole("group", { name });
}

function downloading(
  model: LocalModel,
  download: ModelDownload
): ReadonlyMap<LocalModel, ModelDownload> {
  return new Map([[model, download]]);
}

// A full press, so the option around a button would pick its model if the press reached it.
function pressInList(button: HTMLElement): void {
  fireEvent.pointerDown(button);
  fireEvent.mouseUp(button);
  fireEvent.click(button);
}

describe("local models among the ways to listen", () => {
  it("are offered with their download size, saying where they are kept", () => {
    const { voice } = fakeVoice({ transcribers: [localModel("local-small")] });
    showListening(voice);

    const select = screen.getByRole("combobox", { name: SPEECH_TO_TEXT_NAME });
    const tipId = select.getAttribute("aria-describedby") ?? "";
    const tip = screen
      .getAllByRole("tooltip", { hidden: true })
      .find(({ id }) => id === tipId);
    expect(tip?.textContent).toBe(
      `Local models keep the audio on this computer. Each downloads once to ${LOCAL_FOLDER}, for every project.`
    );
    expect(
      within(openOptions(SPEECH_TO_TEXT_NAME)).getByRole("option", {
        description: "Nemotron 3.5 · 486\u00A0MB download",
        name: "Local small",
      })
    ).toBeTruthy();
  });

  it("download when picked, and listen once ready rather than at once", async () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small")],
    });
    showListening(voice);

    await pickOption(SPEECH_TO_TEXT_NAME, "Local small");

    expect(actions.downloadModel).toHaveBeenCalledWith("local-small");
    expect(actions.setPreferences).not.toHaveBeenCalled();
    expect(pickedLabel(SPEECH_TO_TEXT_NAME)).toBe("Browser");
  });
});

describe("a local model downloading", () => {
  it("shows how far it is under the select, with a way to stop it", () => {
    const { actions, voice } = fakeVoice({
      downloads: downloading("local-small", {
        kind: "downloading",
        received: 121_500_000,
        total: 486_000_000,
      }),
      transcribers: [localModel("local-small", "downloading")],
    });
    showListening(voice);

    fireEvent.click(
      within(line("Local small")).getByRole("button", {
        name: CANCEL_DOWNLOAD_NAME,
      })
    );

    expect(line("Local small").textContent).toBe(
      "Local smallDownloading · 122\u00A0MB of 486\u00A0MBCancel"
    );
    expect(
      within(line("Local small"))
        .getByRole("progressbar")
        .getAttribute("aria-valuenow")
    ).toBe("25");
    expect(actions.cancelModel).toHaveBeenCalledWith("local-small");
  });

  it("cannot be picked again while it downloads", () => {
    const { voice } = fakeVoice({
      transcribers: [localModel("local-small", "downloading")],
    });
    showListening(voice);

    const local = within(openOptions(SPEECH_TO_TEXT_NAME)).getByRole("option", {
      name: "Local small",
    });
    expect(local.getAttribute("aria-disabled")).toBe("true");
  });

  it("says it is starting before the first bytes arrive", () => {
    const { voice } = fakeVoice({
      transcribers: [localModel("local-small", "downloading")],
    });
    showListening(voice);

    expect(line("Local small").textContent).toBe(
      "Local smallStarting the download…Cancel"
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

    fireEvent.click(
      within(line("Local small")).getByRole("button", {
        name: "Download 486\u00A0MB",
      })
    );

    expect(line("Local small").textContent).toContain(error);
    expect(actions.downloadModel).toHaveBeenCalledWith("local-small");
  });
});

describe("a downloaded local model", () => {
  it("listens through it when picked", async () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);

    await pickOption(SPEECH_TO_TEXT_NAME, "Local small");

    expect(actions.downloadModel).not.toHaveBeenCalled();
    expect(actions.setPreferences).toHaveBeenCalledWith({
      hearing: "transcriber",
      transcriber: "local-small",
    });
  });

  it("is deleted from the list on a second press, without being picked", () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);
    const list = openOptions(SPEECH_TO_TEXT_NAME);

    pressInList(within(list).getByRole("button", { name: DELETE_NAME }));
    const deletedFirst = actions.deleteModel.mock.calls.length;
    pressInList(
      within(list).getByRole("button", { name: CONFIRM_DELETE_NAME })
    );

    expect(deletedFirst).toBe(0);
    expect(actions.deleteModel).toHaveBeenCalledWith("local-small");
    expect(actions.setPreferences).not.toHaveBeenCalled();
  });

  it("is kept when focus leaves before the second press", () => {
    const { actions, voice } = fakeVoice({
      transcribers: [localModel("local-small", "ready")],
    });
    showListening(voice);
    const list = openOptions(SPEECH_TO_TEXT_NAME);

    pressInList(within(list).getByRole("button", { name: DELETE_NAME }));
    fireEvent.blur(
      within(list).getByRole("button", { name: CONFIRM_DELETE_NAME })
    );

    expect(
      within(list).getByRole("button", { name: DELETE_NAME })
    ).toBeTruthy();
    expect(actions.deleteModel).not.toHaveBeenCalled();
  });
});
