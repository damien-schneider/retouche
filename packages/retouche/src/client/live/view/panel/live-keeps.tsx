import type { ReactNode } from "react";

import { LIVE_KEEP_DAYS } from "../../../../live/live-protocol";
import type { Keeps } from "../../../voice/view/start/voice-start";
import type { Live } from "../../live";
import { WHERE_NAME } from "./agent/agent-section";

/** The ways left to ask for a change. */
export interface Ways {
  canRecord: boolean;
  canWrite: boolean;
}

const SHOTS_KEPT = "Screenshots, without what’s typed in fields";

function whatIsKept({ canRecord, canWrite }: Ways): string[] {
  if (canWrite && !canRecord) {
    return ["What you write", "What you pick on the page", SHOTS_KEPT];
  }
  return [
    canWrite ? "What you say or write" : "What you say",
    "What you point at and click",
    SHOTS_KEPT,
  ];
}

export function liveKeeps(ways: Ways, isSentToSite: boolean): Keeps {
  const items = whatIsKept(ways);
  return isSentToSite
    ? {
        detail: `It leaves as you go, and a copy stays in this browser for ${LIVE_KEEP_DAYS} days.`,
        items,
        place: "Goes to this site’s team",
      }
    : {
        detail: `Nobody gets it until you connect your coding agent or download the file, under ${WHERE_NAME}.`,
        items,
        place: `Kept in this browser for ${LIVE_KEEP_DAYS} days`,
      };
}

function nothingHeard(language: string | null): string {
  return language === null
    ? "Nothing was heard. Check that the right microphone is on, then record again."
    : "Nothing was heard. Check that the right microphone is on and that the language under Listening is the one you speak, then record again.";
}

/** What to do next, where the pictures alone would mislead. */
export function StartNote({
  live: { language, problem, session },
  ways: { canRecord, canWrite },
}: {
  live: Live;
  ways: Ways;
}): ReactNode {
  if (canWrite && !canRecord) {
    return (
      <p className="dt-live-start-note">
        You can still write: press the pick button above, click something on
        this page, and type what to change.
      </p>
    );
  }
  return session === null || problem !== null ? null : (
    <p className="dt-live-start-note" role="status">
      {nothingHeard(language)}
    </p>
  );
}
