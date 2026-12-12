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

type Asked =
  | { kind: "refused"; message: string; run: number | null }
  | { kind: "starting" }
  | { kind: "stopping" }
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

// `settled` stands once the route took the request; a refusal replaces it.
function sender(setState: SetEditState) {
  return async (request: ApplyRequest, settled: Asked): Promise<boolean> => {
    try {
      const status = await postApply(request);
      setState((current) => ({ ...current, asked: settled, status }));
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The dev route didn’t answer.";
      setState((current) => {
        const run = current.status?.run?.startedAt ?? null;
        return { ...current, asked: { kind: "refused", message, run } };
      });
      return false;
    }
  };
}

function editActions(
  setState: SetEditState,
  session: string | null
): Omit<Edits, "refusal" | "run"> {
  const send = sender(setState);
  const ask = (asked: Asked) => {
    setState((current) => ({ ...current, asked }));
  };
  return {
    answer: async (id, optionId) =>
      await send({ id, kind: "answer", optionId }, null),
    start: (agent, settings) => {
      ask({ kind: "starting" });
      void send({ agent, kind: "start", session, settings }, null);
    },
    steer: (settings) => {
      void send({ kind: "settings", settings }, null);
    },
    stop: () => {
      ask({ kind: "stopping" });
      void send({ kind: "stop" }, { kind: "stopping" });
    },
  };
}

function refusalOf({ asked, status }: EditState): string | null {
  const run = status?.run?.startedAt ?? null;
  return asked?.kind === "refused" && asked.run === run ? asked.message : null;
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
  const runAt = state.status?.run?.startedAt ?? null;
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
  return log.ending === null
    ? { isStopping: asked?.kind === "stopping", kind: "live", log }
    : { ending: log.ending, kind: "idle" };
}

export function editRun(state: EditState): EditRun {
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
