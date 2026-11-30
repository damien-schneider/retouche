import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { captureClipboard } from "../../../testing/layer-page";
import { VoiceView } from "../../voice-view";
import {
  fakeVoice,
  voicePassage,
  voicePreview,
  voiceSession,
} from "../voice-fixture";
import { RETRY_NAME } from "../voice-problem";
import { COPY_INSTRUCTIONS_NAME, NEXT_RUN_NAME } from "./next-run";

afterEach(cleanup);

const spoken = voiceSession({
  passages: [voicePassage("p1", { text: "Make the save button blue" })],
});

const sent = voicePreview({
  images: ["h1", "h2"],
  material: "Make the save button blue\n<SaveButton> button",
  moments: 1,
  passages: 1,
  system: "Rewrite what was said into feedback cards.",
  textTokens: 1234,
});

function toggle(): HTMLElement {
  return screen.getByRole("button", { name: NEXT_RUN_NAME });
}

function nextRun(): HTMLElement {
  return screen.getByRole("region", { name: NEXT_RUN_NAME });
}

async function open(): Promise<void> {
  await act(async () => {
    fireEvent.click(toggle());
  });
}

describe("what the next analysis run sends", () => {
  it("stays folded until asked", () => {
    const { actions, voice } = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={voice} />);

    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("region", { name: NEXT_RUN_NAME })).toBeNull();
    expect(actions.preview).not.toHaveBeenCalled();
  });

  it("shows exactly the text, counts and screenshots the run sends", async () => {
    const fake = fakeVoice({
      preferences: { ...fakeVoice().voice.preferences, images: 2 },
      session: spoken,
      shotUrls: new Map([["h1", "blob:h1"]]),
    });
    fake.actions.preview.mockResolvedValue(sent);
    render(<VoiceView editor={null} voice={fake.voice} />);

    await open();

    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(fake.actions.preview).toHaveBeenCalledWith(2);
    const shown = within(nextRun());
    const text = shown
      .getAllByRole("figure")
      .map((figure) => figure.textContent)
      .join("\n");
    expect(text).toContain(sent.system);
    expect(text).toContain(sent.material);
    expect(nextRun().textContent).toContain(
      new Intl.NumberFormat().format(sent.textTokens)
    );
    expect(shown.getAllByRole("img")).toHaveLength(1);
    expect(fake.actions.loadShot).toHaveBeenCalledWith("h2");
  });

  it("says it is loading until the dev route answers", async () => {
    const fake = fakeVoice({ session: spoken });
    const answer = Promise.withResolvers<typeof sent>();
    fake.actions.preview.mockReturnValue(answer.promise);
    render(<VoiceView editor={null} voice={fake.voice} />);

    await open();

    expect(nextRun().getAttribute("aria-busy")).toBe("true");
    await act(async () => {
      answer.resolve(sent);
      await answer.promise;
    });
    expect(nextRun().getAttribute("aria-busy")).toBe("false");
  });
});

describe("copying what the next run sends", () => {
  it("copies the instructions exactly as the run sends them", async () => {
    const writeText = captureClipboard();
    const fake = fakeVoice({ session: spoken });
    fake.actions.preview.mockResolvedValue(sent);
    render(<VoiceView editor={null} voice={fake.voice} />);

    await open();
    fireEvent.click(
      within(nextRun()).getByRole("button", { name: COPY_INSTRUCTIONS_NAME })
    );

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(sent.system);
    });
  });
});

describe("when the next run cannot be shown", () => {
  it("offers to try again when it cannot be loaded", async () => {
    const fake = fakeVoice({ session: spoken });
    fake.actions.preview.mockRejectedValueOnce(new Error("Down."));
    fake.actions.preview.mockResolvedValue(sent);
    render(<VoiceView editor={null} voice={fake.voice} />);

    await open();
    expect(within(nextRun()).queryAllByRole("figure")).toStrictEqual([]);
    await act(async () => {
      fireEvent.click(
        within(nextRun()).getByRole("button", { name: RETRY_NAME })
      );
    });

    expect(fake.actions.preview).toHaveBeenCalledTimes(2);
    expect(within(nextRun()).queryAllByRole("figure")).not.toStrictEqual([]);
  });

  it("says when there is nothing to send", async () => {
    const fake = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={fake.voice} />);

    await open();

    expect(within(nextRun()).queryAllByRole("figure")).toStrictEqual([]);
    expect(within(nextRun()).queryByRole("button")).toBeNull();
    expect(nextRun().textContent).not.toBe("");
  });
});

describe("the next run while it is open", () => {
  it("follows new sentences and the screenshots setting while open", async () => {
    const fake = fakeVoice({ session: spoken });
    fake.actions.preview.mockResolvedValue(sent);
    const { rerender } = render(<VoiceView editor={null} voice={fake.voice} />);
    await open();

    await act(async () => {
      rerender(
        <VoiceView
          editor={null}
          voice={{
            ...fake.voice,
            session: {
              ...spoken,
              passages: [...spoken.passages, voicePassage("p2")],
            },
          }}
        />
      );
    });
    await act(async () => {
      rerender(
        <VoiceView
          editor={null}
          voice={{
            ...fake.voice,
            preferences: { ...fake.voice.preferences, images: 0 },
          }}
        />
      );
    });

    expect(fake.actions.preview).toHaveBeenCalledTimes(3);
    expect(fake.actions.preview).toHaveBeenLastCalledWith(0);
  });
});

describe("putting the next run away", () => {
  it("folds back up", async () => {
    const fake = fakeVoice({ session: spoken });
    render(<VoiceView editor={null} voice={fake.voice} />);
    await open();

    fireEvent.click(toggle());

    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("region", { name: NEXT_RUN_NAME })).toBeNull();
  });

  it("is not offered while the agent writes", () => {
    const { voice } = fakeVoice({
      analysis: {
        agent: { id: "claude", name: "Claude Code" },
        kind: "running",
      },
      session: spoken,
    });
    render(<VoiceView editor={null} voice={voice} />);

    expect(screen.queryByRole("button", { name: NEXT_RUN_NAME })).toBeNull();
  });
});
