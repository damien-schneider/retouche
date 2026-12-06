import "../../../instrument";
import { describe, expect, it } from "vitest";

import {
  ENDPOINTS,
  VOICE_MAX_IMAGES,
  type VoiceAnalysisPreview,
} from "../../../protocol";
import { listening } from "./testing/voice-browser";
import {
  press,
  recordSaying,
  setUpVoicePage,
  showVoicePage,
  stopAndSave,
  voice,
  wait,
} from "./testing/voice-page";

const route = setUpVoicePage();

const record = recordSaying;

async function stop(): Promise<void> {
  await stopAndSave(route.server);
}

function analysisBodies(): unknown[] {
  return route
    .server()
    .calls.filter(
      ({ method, path }) =>
        method === "POST" && path === ENDPOINTS.voiceAnalysis
    )
    .map(({ body }) => body);
}

describe("the screenshots an analysis run asks for", () => {
  it("attaches as many screenshots as the setting allows", async () => {
    showVoicePage();
    await press(() => {
      voice().actions.setPreferences({ images: 2 });
    });
    await press(() => {
      voice().actions.start();
    });
    listening().conclude("the price is too small");
    await wait(1500);
    await stop();

    expect(analysisBodies()).toStrictEqual([
      expect.objectContaining({ images: 2 }),
    ]);
  });

  it("attaches the most screenshots a run can take until told otherwise", async () => {
    await record("the price is too small");
    await stop();

    expect(analysisBodies()).toStrictEqual([
      expect.objectContaining({ images: VOICE_MAX_IMAGES }),
    ]);
  });
});

describe("the next analysis run", () => {
  it("previews the next run from the dev route, without running it", async () => {
    await record("the price is too small");
    await stop();
    let preview: VoiceAnalysisPreview | null = null;
    await press(() => {
      void voice()
        .actions.preview(3)
        .then((answer) => {
          preview = answer;
        });
    });

    const asked = route.server().calls.at(-1);
    expect(asked?.method).toBe("GET");
    expect(Object.fromEntries(asked?.search ?? [])).toStrictEqual({
      images: "3",
      session: "session-1",
    });
    expect(preview).toMatchObject({ passages: 1 });
    expect(analysisBodies()).toHaveLength(1);
  });
});
