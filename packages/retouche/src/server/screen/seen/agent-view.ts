import { recordedIn, type ScreenRecording } from "../recording/recorded";
import type { Selected } from "../recording/recording-events";
import { recordingStory } from "../recording/recording-story";
import { lookCommand, lookText } from "./look-text";
import { type Look, type Seen, seenIn } from "./seen";

// The Mac app shows a recording with the code that answers an agent, so that
// its window can't say something else. `apps/mac/scripts/build-look.ts` makes
// one script of this file, and
// apps/mac/Sources/RetoucheKit/Reading/AgentView.swift reads what it returns.

export type Answer = Pick<Seen, "moments" | "now" | "sentences"> & {
  selections: Selected[];
  /** Word for word what the agent reads. */
  text: string;
};

export interface AgentView {
  answers: Answer[];
  /** The id of the first recording of its conversation. Null for the first one. */
  continues: string | null;
  isLive: boolean;
  lengthMs: number;
}

/** `view` is null until the first line of the recording is written. */
type Reading = { error: string } | { view: AgentView | null };

interface Reader {
  folder: string;
  id: string;
  isAlive: (pid: number) => boolean;
  /** What the agent runs. */
  script: string;
}

/** Every answer an agent gets when it reads the whole recording. */
function answers(look: Look, command: string): Answer[] {
  const { moments, next, now, selections, sentences } = seenIn(look);
  const answer = {
    moments,
    now,
    selections: selections.map(({ selected }) => selected),
    sentences,
    text: lookText(look, command),
  };
  return next.line < look.recording.events.length
    ? [
        answer,
        ...answers({ ...look, from: next.line, isFirst: false }, command),
      ]
    : [answer];
}

function agentView(recording: ScreenRecording, command: string): AgentView {
  const story = recordingStory(recording);
  return {
    answers: answers({ from: 0, isFirst: true, recording, story }, command),
    continues: recording.continues,
    isLive: recording.isLive,
    lengthMs: story.lastMs,
  };
}

/** What an agent sees of the recording whose `events.jsonl` holds `text`. */
export function readAsAgent(
  text: string,
  { script, ...source }: Reader
): Reading {
  const recorded = recordedIn(text, source);
  if (!recorded.ok) {
    return { error: recorded.error };
  }
  return {
    view:
      recorded.value === null
        ? null
        : agentView(recorded.value, lookCommand(script)),
  };
}

// Swift calls it by this name, and takes JSON.
Object.assign(globalThis, {
  readRecording: (text: string, reader: Reader) =>
    JSON.stringify(readAsAgent(text, reader)),
});
