import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { VoiceRect } from "../../../../protocol";
import { EDITOR_NAME } from "../../../code/code-panel";
import {
  fakeVoice,
  voiceFeedback,
  voiceMoment,
  voicePassage,
  voiceSession,
  voiceShot,
} from "../../testing/voice-fixture";
import { RETRY_NAME } from "../../view/problem/problem-reason";
import { VoiceView } from "../../view/spots/voice-view";
import { FULL_SCREEN_NAME, SHOT_LOST_TEXT } from "./feedback-figure";

afterEach(cleanup);

const SAVE_BUTTON = { height: 40, width: 120, x: 460, y: 290 };

function pointedAt(rect: VoiceRect) {
  return voiceSession({
    feedback: [voiceFeedback("f1", { momentId: "m1", passageIds: ["p1"] })],
    moments: [voiceMoment("m1", { rect, shotId: "h1" })],
    passages: [voicePassage("p1")],
    shots: [voiceShot("h1")],
  });
}

describe("a card's screenshot", () => {
  it("says when it can't be loaded, still names the element, and loads again on Try again", async () => {
    const { actions, voice } = fakeVoice({ session: pointedAt(SAVE_BUTTON) });
    render(<VoiceView editor="vscode" voice={voice} />);

    const retry = await screen.findByRole("button", { name: RETRY_NAME });
    expect(screen.getByText(SHOT_LOST_TEXT)).toBeTruthy();
    expect(screen.getByRole("link", { name: /SaveButton/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: FULL_SCREEN_NAME })).toBeNull();

    actions.loadShot.mockClear();
    actions.loadShot.mockReturnValue(
      Promise.withResolvers<string | null>().promise
    );
    fireEvent.click(retry);

    expect(actions.loadShot).toHaveBeenCalledWith("h1");
    expect(screen.queryByText(SHOT_LOST_TEXT)).toBeNull();
  });

  it("still opens full screen when the element fills it, naming the element below", () => {
    const { voice } = fakeVoice({
      session: pointedAt({ height: 6000, width: 1280, x: 0, y: -300 }),
      shotUrls: new Map([["h1", "blob:shot"]]),
    });
    render(<VoiceView editor="vscode" voice={voice} />);

    expect(screen.queryByRole("link", { name: EDITOR_NAME })).toBeNull();
    expect(screen.getByRole("link", { name: /SaveButton/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: FULL_SCREEN_NAME })).toBeTruthy();
  });
});
