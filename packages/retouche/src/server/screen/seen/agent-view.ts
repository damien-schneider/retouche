import { recordedIn, type ScreenRecording } from "../recording/recorded";
import type { Selected } from "../recording/recording-events";
import { recordingStory } from "../recording/recording-story";
import { type Asked, lookCommand, lookText } from "./look-text";
import { type Look, type Seen, seenIn } from "./seen";

// The desktop app shows a recording with the code that answers an agent, so that
// its transcript can't say something else.

export type Answer = Pick<Seen, "moments" | "now" | "sentences"> & {
  selections: Selected[];
  /** Word for word what the agent reads. */
  text: string;
};

export interface AgentView {
  answers: Answer[];
  conversationId: string;
  isLive: boolean;
  lengthMs: number;
}

/** `view` is null until the first line of the recording is written. */
type Reading = { error: string } | { view: AgentView | null };

interface Reader {
  folder: string;
  id: string;
  isAlive: (pid: number) => boolean;
  now: number;
  /** What the agent runs. */
  script: string;
}

/** Every answer an agent gets when it reads the whole recording. */
function answers(look: Look, asked: Asked): Answer[] {
  const { moments, next, now, selections, sentences } = seenIn(look);
  const answer = {
    moments,
    now,
    selections: selections.map(({ selected }) => selected),
    sentences,
    text: lookText(look, asked),
  };
  return next.line < look.recording.events.length
    ? [answer, ...answers({ ...look, from: next.line }, asked)]
    : [answer];
}

function agentView(recording: ScreenRecording, asked: Asked): AgentView {
  const story = recordingStory(recording);
  return {
    answers: answers({ from: 0, joinedAt: null, recording, story }, asked),
    conversationId: recording.conversationId,
    isLive: recording.isLive,
    lengthMs: story.lastMs,
  };
}

/** What an agent sees of the recording whose `events.jsonl` holds `text`. */
export function readAsAgent(
  text: string,
  { now, script, ...source }: Reader
): Reading {
  const recorded = recordedIn(text, source);
  if (!recorded.ok) {
    return { error: recorded.error };
  }
  return {
    view:
      recorded.value === null
        ? null
        : agentView(recorded.value, { command: lookCommand(script), now }),
  };
}
