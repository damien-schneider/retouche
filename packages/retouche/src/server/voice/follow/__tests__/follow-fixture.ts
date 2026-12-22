import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type {
  VoiceFeedback,
  VoiceMoment,
  VoicePassage,
  VoiceSession,
} from "../../../../protocol";

export const SESSION_ID = "20261127-101500-abcd";

export function card(
  id: string,
  title: string,
  passageId: string
): VoiceFeedback {
  return {
    detail: `${title} in the pricing card.`,
    figure: null,
    id,
    momentId: null,
    passageIds: [passageId],
    quote: "this should be bigger",
    title,
  };
}

export function passage(id: string, startMs: number): VoicePassage {
  return {
    endMs: startMs + 500,
    id,
    momentIds: [],
    page: "/",
    startMs,
    text: "bigger",
  };
}

export function pointing(
  id: string,
  atMs: number,
  component: string | null = null
): VoiceMoment {
  return {
    atMs,
    durationMs: 1000,
    element: {
      ariaLabel: null,
      callSite: null,
      component,
      componentSite: null,
      placeholder: null,
      role: null,
      tag: "div",
      textContent: "",
    },
    id,
    kind: "point",
    page: "/",
    rect: { height: 1, width: 1, x: 0, y: 0 },
    shotId: null,
  };
}

export function writeSession(
  dataHome: string,
  project: string,
  fields: Partial<VoiceSession>
): VoiceSession {
  const id = fields.id ?? SESSION_ID;
  const folder = join(dataHome, "retouche", project, id);
  const session: VoiceSession = {
    analysis: { agent: null, at: null, error: null, passageCount: 0, runs: [] },
    dismissed: [],
    endedAt: null,
    feedback: [],
    folder,
    id,
    language: "en",
    moments: [],
    origin: "http://localhost:5173",
    passages: [],
    revision: 0,
    shots: [],
    startedAt: Date.now(),
    undoAsked: [],
    ...fields,
  };
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "session.json"), JSON.stringify(session));
  return session;
}
