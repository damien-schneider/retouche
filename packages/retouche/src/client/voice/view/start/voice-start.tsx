import { type ReactNode, useId } from "react";

import type { VoiceSessionSummary } from "../../../../protocol";
import {
  ChevronRightIcon,
  MicIcon,
  PickIcon,
  ShotIcon,
} from "../../../shell/icons";
import type { Voice } from "../../voice";
import { timeAgo, useNow } from "../history/time-ago";
import { useSessionHistory } from "../history/use-session-history";
import { InfoTip } from "../settings/info-tip";

export const START_TITLE = "Talk through the page";
export const KEEPS_NAME = "What the session keeps";
export const CONTINUE_NAME = "Continue last session";

function shotsLine(images: number): string {
  return images === 0
    ? "No screenshots"
    : `Screenshots, up to ${images} per run`;
}

function SessionKeeps({ images }: { images: number }) {
  const tipId = useId();
  return (
    <div className="dt-voice-keeps">
      <ul aria-describedby={tipId} aria-label={KEEPS_NAME}>
        <li>
          <MicIcon />
          What you say
        </li>
        <li>
          <PickIcon />
          What you point at and click
        </li>
        <li>
          <ShotIcon />
          {shotsLine(images)}
        </li>
      </ul>
      <InfoTip about="where the session is kept" id={tipId} side="end">
        Kept on this computer, outside your project, until you delete it from
        History.
      </InfoTip>
    </div>
  );
}

function lastWithItems(
  sessions: VoiceSessionSummary[]
): VoiceSessionSummary | null {
  const kept = sessions.filter(({ itemCount }) => itemCount > 0);
  kept.sort((a, b) => b.startedAt - a.startedAt);
  return kept[0] ?? null;
}

function ContinueLast({ voice }: { voice: Voice }) {
  const history = useSessionHistory();
  const now = useNow();
  const { state } = history;
  const last = state.kind === "ready" ? lastWithItems(state.sessions) : null;
  if (last === null) {
    return null;
  }
  const reopen = async () => {
    if ((await voice.actions.openSession(last.id)) !== "found") {
      await history.reload();
    }
  };
  const items = `${last.itemCount} ${last.itemCount === 1 ? "item" : "items"}`;
  return (
    <button
      className="dt-voice-continue"
      onClick={() => {
        void reopen();
      }}
      type="button"
    >
      <span className="dt-voice-continue-name">{CONTINUE_NAME}</span>
      <span className="dt-voice-continue-meta">
        {items} · {timeAgo(last.startedAt, now)}
      </span>
      <ChevronRightIcon />
    </button>
  );
}

export function VoiceStart({
  children,
  voice,
}: {
  children: ReactNode;
  voice: Voice;
}) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="dt-voice-start">
      <div className="dt-voice-start-hero">
        <h3 id={titleId}>{START_TITLE}</h3>
        <p>
          Say what feels off while you point and click. Each remark becomes a
          feedback card for your agent.
        </p>
      </div>
      <SessionKeeps images={voice.preferences.images} />
      <ContinueLast voice={voice} />
      {children}
    </section>
  );
}
