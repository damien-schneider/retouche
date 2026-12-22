import { useId, useState } from "react";

import { ToolList } from "../view/run/run-activity";
import { Reason } from "../view/settings/agent/agent-settings";
import type { EditApproval, EditLog, EditTurn } from "./edit-log";
import type { EditRun, Edits } from "./use-edits";

export type LiveRun = Extract<EditRun, { kind: "live" }>;

export const STOP_EDITING_NAME = "Stop editing";

interface LiveTurn {
  run: LiveRun;
  turn: EditTurn;
}

/** The turn the edit agent works on now, when `isOn` claims its card. */
export function liveTurn(
  edits: Edits,
  isOn: (card: string | null) => boolean
): LiveTurn | null {
  const { run } = edits;
  if (run.kind !== "live" || run.log.turn === null) {
    return null;
  }
  const { turn } = run.log;
  return isOn(turn.card) ? { run, turn } : null;
}

/** The `.dt-copy` faces: both labels stack in one cell, so the busy one crossfades in without resizing the button. */
export function BusyFaces({
  busy,
  idle,
  isBusy,
}: {
  busy: string;
  idle: string;
  isBusy: boolean;
}) {
  return (
    <>
      <span aria-hidden={isBusy}>{idle}</span>
      <span aria-hidden={!isBusy}>{busy}</span>
    </>
  );
}

export function StopButton({ edits, run }: { edits: Edits; run: LiveRun }) {
  return (
    <button
      aria-busy={run.isStopping}
      className="dt-copy dt-voice-copy"
      onClick={() => {
        if (!run.isStopping) {
          edits.stop();
        }
      }}
      type="button"
    >
      <BusyFaces
        busy="Stopping…"
        idle={STOP_EDITING_NAME}
        isBusy={run.isStopping}
      />
    </button>
  );
}

function turnStatus(log: EditLog, turn: EditTurn): string {
  if (log.approvals.length > 0) {
    return "Waiting for your OK";
  }
  return turn.isUndo ? `${log.agent} undoing it` : `${log.agent} applying it`;
}

function ApprovalAsk({
  agent,
  approval,
  edits,
}: {
  agent: string;
  approval: EditApproval;
  edits: Edits;
}) {
  const titleId = useId();
  const [isSent, setIsSent] = useState(false);
  const answer = async (optionId: string) => {
    if (isSent) {
      return;
    }
    setIsSent(true);
    setIsSent(await edits.answer(approval.id, optionId));
  };
  return (
    <div aria-labelledby={titleId} className="dt-voice-edit-ask" role="group">
      {/* The agent waits for this answer, so it is said at once, wherever the focus is. */}
      <p id={titleId} role="alert">
        {agent} asks: {approval.title}
      </p>
      <div className="dt-voice-edit-options">
        {approval.options.map(({ id, kind, name }) => (
          <button
            aria-disabled={isSent}
            className="dt-copy dt-voice-copy"
            data-variant={kind === "allow_once" ? "primary" : undefined}
            key={id}
            onClick={() => {
              void answer(id);
            }}
            type="button"
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The agent's edit on a card: its tools, what it asks you, and Stop, where you are. */
export function EditTurnView({
  edits,
  run,
  turn,
}: {
  edits: Edits;
  run: LiveRun;
  turn: EditTurn;
}) {
  const { log } = run;
  const status = turnStatus(log, turn);
  const isWaiting = log.approvals.length > 0;
  return (
    <div className="dt-voice-run dt-voice-edit">
      <p className="dt-voice-run-head">
        <span className="dt-voice-run-status" key={status}>
          <span className={isWaiting ? undefined : "dt-voice-shimmer"}>
            {status}
          </span>
        </span>
        <StopButton edits={edits} run={run} />
      </p>
      {turn.steps.tools.length > 0 && <ToolList tools={turn.steps.tools} />}
      {log.approvals.map((approval) => (
        <ApprovalAsk
          agent={log.agent}
          approval={approval}
          edits={edits}
          key={approval.id}
        />
      ))}
      {edits.refusal !== null && <Reason text={edits.refusal} />}
    </div>
  );
}

// Work on what was said before a card held it, or on a card no longer shown.
export function StrayEdit({
  cards,
  edits,
}: {
  cards: readonly { id: string }[];
  edits: Edits;
}) {
  const stray = liveTurn(edits, (card) => !cards.some(({ id }) => id === card));
  return (
    stray && (
      <li>
        <EditTurnView edits={edits} run={stray.run} turn={stray.turn} />
      </li>
    )
  );
}
