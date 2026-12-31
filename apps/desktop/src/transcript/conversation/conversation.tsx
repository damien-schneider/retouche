import { Fragment, useState } from "react";

import { Message } from "../message";
import { Viewer, type Viewed } from "../pictures/viewer";
import { type TimelineRow, timelineOf } from "../reading/timeline";
import { isLive as isRecording, type Transcript } from "../reading/transcripts";
import { Timeline } from "../timeline/timeline";
import { NowPill } from "./now-pill";
import { ResumedLine } from "./resumed-line";
import { stayAtTheEnd } from "./stay-at-the-end";

interface ConversationProps {
  /** In the order they were made. */
  recordings: Transcript[];
}

export function Conversation({ recordings }: ConversationProps) {
  const [viewed, setViewed] = useState<Viewed | null>(null);
  const isLive = recordings.some(isRecording);
  const now = nowIn(recordings.at(-1));
  const parts = recordings.flatMap(partsToTell);

  if (parts.length === 0) {
    return <NothingToTell isLive={isLive} />;
  }
  return (
    <>
      <div
        className="hazy grow overflow-y-auto"
        ref={isLive ? stayAtTheEnd : undefined}
      >
        {/* Taken by what it leaves empty, the window moves. */}
        <div className="min-h-full px-8 pt-15 pb-28" data-tauri-drag-region>
          <div className="mx-auto max-w-168">
            {parts.map((part, index) => (
              <Fragment key={part.id}>
                {index > 0 && <ResumedLine at={part.startedAt} />}
                <ToldPart isLive={isLive} onView={setViewed} part={part} />
              </Fragment>
            ))}
            {now && (
              <div className="row mt-6 pl-31">
                <NowPill now={now} />
              </div>
            )}
          </div>
        </div>
      </div>
      {viewed && (
        <Viewer
          onClose={() => {
            setViewed(null);
          }}
          viewed={viewed}
        />
      )}
    </>
  );
}

function NothingToTell({ isLive }: { isLive: boolean }) {
  return isLive ? (
    <Message text="Point at something and talk." title="Nothing yet" />
  ) : (
    <Message title="Nothing said or pointed at" />
  );
}

interface ToldPartProps {
  isLive: boolean;
  onView: (viewed: Viewed) => void;
  part: Part;
}

function ToldPart({ isLive, onView, part }: ToldPartProps) {
  const { id, told } = part;
  return told.kind === "rows" ? (
    <Timeline isLive={isLive} onView={onView} recording={id} rows={told.rows} />
  ) : (
    <p className="text-soft text-center text-pretty select-text">
      {`This part can't be read. ${told.reason}`}
    </p>
  );
}

type Told =
  | { kind: "rows"; rows: TimelineRow[] }
  | { kind: "unreadable"; reason: string };

interface Part {
  id: string;
  startedAt: number;
  told: Told;
}

/** None for one with nothing to show. */
function partsToTell(transcript: Transcript): Part[] {
  const { content, id, startedAt } = transcript;
  if (content.kind === "unreadable") {
    return [{ id, startedAt, told: content }];
  }
  const rows = timelineOf(content.view);
  return rows.length > 0 || nowIn(transcript) !== null
    ? [{ id, startedAt, told: { kind: "rows", rows } }]
    : [];
}

/** What the agent is told is on screen, while it lasts. */
function nowIn(transcript: Transcript | undefined) {
  return transcript?.content.kind === "seen"
    ? (transcript.content.view.answers.at(-1)?.now ?? null)
    : null;
}
