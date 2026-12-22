import { type Dispatch, type SetStateAction, useEffect, useState } from "react";

import { type AgentChoices, ENDPOINTS } from "../../../protocol";
import {
  applyLineSchema,
  type ApplyEnding,
  type ApplyRequest,
  type ApplyStatus,
  applyStatusSchema,
} from "../../../voice/apply/apply-wire";
import { callDevRoute, streamDevRoute } from "../../route/dev-route";
import { type EditLog, withLine } from "./edit-log";

// Notices a run started from another tab, or a harness that died without a word.
const STATUS_EVERY_MS = 3000;
const RETRY_MS = 1000;

const LOST: ApplyEnding = {
  end: "failed",
  reason:
    "Edit mode stopped without saying why. Its log is apply.jsonl in the project's Retouche folder.",
};

export type EditRun =
  | { ending: ApplyEnding | null; kind: "idle" }
  | { isStopping: boolean; kind: "live"; log: EditLog }
  | { kind: "off" }
  | { kind: "starting" };

export interface Edits {
  // Resolves false when the route refused, so the options can be picked again.
  answer: (id: string, optionId: string | null) => Promise<boolean>;
  // What the route refused last, while the run it was about is still current.
  refusal: string | null;
  run: EditRun;
  start: (agent: string, settings: AgentChoices) => void;
  steer: (settings: AgentChoices) => void;
  stop: () => void;
}

// `run` is the one a refusal or a stop is about: neither says anything of the next run.
type Asked =
  | { kind: "refused"; message: string; run: number | null }
  | { kind: "starting" }
  | { kind: "stopping"; run: number | null }
  | null;

interface EditState {
  asked: Asked;
  log: EditLog | null;
  status: ApplyStatus | null;
}

async function pause(ms: number, signal: AbortSignal): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<null>();
  const timer = setTimeout(resolve, ms, null);
  signal.addEventListener(
    "abort",
    () => {
      clearTimeout(timer);
      resolve(null);
    },
    { once: true }
  );
  await promise;
}

// An older run's exit is a log the new run has not replaced yet, so the stream reads on.
function hasEnded(log: EditLog | null, startedAt: number): boolean {
  return log !== null && log.ending !== null && log.startedAt >= startedAt;
}

// The stream's line callback and the retry loop share what was folded so far.
interface Folding {
  log: EditLog | null;
}

// Streams the run's log until it exits, picking up where a dropped stream left off.
async function followLog(
  startedAt: number,
  onLog: (log: EditLog | null) => void,
  signal: AbortSignal
): Promise<void> {
  const seen: Folding = { log: null };
  while (!signal.aborted && !hasEnded(seen.log, startedAt)) {
    const { log } = seen;
    const cursor = log?.startedAt === startedAt ? log.lines : 0;
    try {
      await streamDevRoute({
        endpoint: ENDPOINTS.voiceApply,
        onLine: (line) => {
          seen.log = withLine(seen.log, line);
          onLog(seen.log);
        },
        schema: applyLineSchema,
        search: new URLSearchParams({ cursor: String(cursor) }),
        signal,
      });
    } catch {
      // A dev server restart or a dropped stream: the loop reads on from the cursor.
    }
    if (!hasEnded(seen.log, startedAt)) {
      await pause(RETRY_MS, signal);
    }
  }
}

async function postApply(request: ApplyRequest): Promise<ApplyStatus> {
  return await callDevRoute({
    body: request,
    endpoint: ENDPOINTS.voiceApply,
    schema: applyStatusSchema,
  });
}

async function readStatus(signal: AbortSignal): Promise<ApplyStatus | null> {
  try {
    return await callDevRoute({
      endpoint: ENDPOINTS.voiceApply,
      schema: applyStatusSchema,
      signal,
    });
  } catch {
    // An older dev server has no edit mode; a failed poll keeps the last answer.
    return null;
  }
}

function runAtOf({ status }: EditState): number | null {
  return status?.run?.startedAt ?? null;
}

type SetEditState = Dispatch<SetStateAction<EditState>>;

function usePolledStatus(isOffered: boolean, setState: SetEditState): void {
  useEffect(() => {
    if (!isOffered) {
      return;
    }
    const aborter = new AbortController();
    const poll = async () => {
      const status = await readStatus(aborter.signal);
      if (status !== null && !aborter.signal.aborted) {
        setState((current) => ({ ...current, status }));
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, STATUS_EVERY_MS);
    return () => {
      aborter.abort();
      window.clearInterval(timer);
    };
  }, [isOffered, setState]);
}

function useFollowedLog(startedAt: number | null, setState: SetEditState) {
  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    const aborter = new AbortController();
    const onLog = (log: EditLog | null) => {
      setState((current) => ({ ...current, log }));
    };
    void followLog(startedAt, onLog, aborter.signal);
    return () => {
      aborter.abort();
    };
  }, [startedAt, setState]);
}

// Once the route took a request, only a stop still stands: the run takes a while to leave.
function sender(setState: SetEditState) {
  return async (request: ApplyRequest): Promise<boolean> => {
    try {
      const status = await postApply(request);
      setState((current) => {
        const asked = current.asked?.kind === "stopping" ? current.asked : null;
        return { ...current, asked, status };
      });
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The dev route didn’t answer.";
      setState((current) => ({
        ...current,
        asked: { kind: "refused", message, run: runAtOf(current) },
      }));
      return false;
    }
  };
}

function editActions(
  setState: SetEditState,
  session: string | null
): Omit<Edits, "refusal" | "run"> {
  const send = sender(setState);
  return {
    answer: async (id, optionId) =>
      await send({ id, kind: "answer", optionId }),
    start: (agent, settings) => {
      setState((current) => ({ ...current, asked: { kind: "starting" } }));
      void send({ agent, kind: "start", session, settings });
    },
    steer: (settings) => {
      void send({ kind: "settings", settings });
    },
    stop: () => {
      setState((current) => ({
        ...current,
        asked: { kind: "stopping", run: runAtOf(current) },
      }));
      void send({ kind: "stop" });
    },
  };
}

function refusalOf(state: EditState): string | null {
  const { asked } = state;
  return asked?.kind === "refused" && asked.run === runAtOf(state)
    ? asked.message
    : null;
}

/** Edit mode for this project: whether it runs, what its agent does, and the controls the page has over it. `session` is the one the page shows. */
export function useEdits(isOffered: boolean, session: string | null): Edits {
  const [state, setState] = useState<EditState>({
    asked: null,
    log: null,
    status: null,
  });
  // The run stays attached after it ends, so its exit line still arrives.
  const [attachedAt, setAttachedAt] = useState<number | null>(null);
  const runAt = runAtOf(state);
  if (runAt !== null && runAt !== attachedAt) {
    setAttachedAt(runAt);
  }
  usePolledStatus(isOffered, setState);
  useFollowedLog(isOffered ? attachedAt : null, setState);
  return {
    ...editActions(setState, session),
    refusal: refusalOf(state),
    run: editRun(state),
  };
}

function liveRun(
  state: EditState,
  run: NonNullable<ApplyStatus["run"]>
): EditRun {
  const { asked, log } = state;
  if (log === null || log.startedAt !== run.startedAt) {
    return { kind: "starting" };
  }
  if (log.ending !== null) {
    return { ending: log.ending, kind: "idle" };
  }
  const isStopping = asked?.kind === "stopping" && asked.run === run.startedAt;
  return { isStopping, kind: "live", log };
}

function editRun(state: EditState): EditRun {
  const { asked, log, status } = state;
  if (status === null || !status.isEnabled) {
    return { kind: "off" };
  }
  if (asked?.kind === "starting") {
    return { kind: "starting" };
  }
  if (status.run !== null) {
    return liveRun(state, status.run);
  }
  const ending = log?.ending === null ? LOST : (log?.ending ?? null);
  return { ending, kind: "idle" };
}
