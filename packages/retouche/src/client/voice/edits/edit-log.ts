import type {
  ApplyEnding,
  ApplyLine,
  ApprovalOption,
} from "../../../voice/apply/apply-wire";
import { NO_STEPS, type RunSteps, stepped } from "../session/sync/analysis-run";

export interface EditApproval {
  id: string;
  options: ApprovalOption[];
  title: string;
}

export interface EditTurn {
  // Null when the agent works on what was said, before any card holds it.
  card: string | null;
  isUndo: boolean;
  steps: RunSteps;
}

/** One edit run as the page saw it, folded from its `apply.jsonl` lines. */
export interface EditLog {
  agent: string;
  approvals: EditApproval[];
  ending: ApplyEnding | null;
  // The lines folded so far: where a dropped stream picks up again.
  lines: number;
  startedAt: number;
  turn: EditTurn | null;
}

type RunLine = Exclude<ApplyLine, { kind: "started" }>;

function steppedTurn(log: EditLog, line: Extract<RunLine, { kind: "step" }>) {
  const { turn } = log;
  return turn === null
    ? log
    : { ...log, turn: { ...turn, steps: stepped(turn.steps, line.step) } };
}

function folded(log: EditLog, line: RunLine): EditLog {
  if (line.kind === "turn") {
    const isUndo = line.event === "undo";
    return { ...log, turn: { card: line.card, isUndo, steps: NO_STEPS } };
  }
  if (line.kind === "step") {
    return steppedTurn(log, line);
  }
  if (line.kind === "approval") {
    const { id, options, title } = line;
    return { ...log, approvals: [...log.approvals, { id, options, title }] };
  }
  if (line.kind === "answered") {
    const approvals = log.approvals.filter(({ id }) => id !== line.id);
    return { ...log, approvals };
  }
  if (line.kind === "turn-end") {
    return { ...log, approvals: [], turn: null };
  }
  const ending = { end: line.end, reason: line.reason };
  return { ...log, approvals: [], ending, turn: null };
}

// A `started` line opens a run, so a stream that restarted at line 0 folds it afresh.
export function withLine(log: EditLog | null, line: ApplyLine): EditLog | null {
  if (line.kind === "started") {
    const { agent, at } = line;
    return {
      agent,
      approvals: [],
      ending: null,
      lines: 1,
      startedAt: at,
      turn: null,
    };
  }
  return log && { ...folded(log, line), lines: log.lines + 1 };
}
