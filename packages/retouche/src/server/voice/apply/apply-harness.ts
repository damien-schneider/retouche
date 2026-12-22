import { mkdir } from "node:fs/promises";

import {
  type ActiveSession,
  type ClientConnection,
  type McpServerStdio,
  methods,
} from "@agentclientprotocol/sdk";

import type { AgentChoices, VoiceSession } from "../../../protocol";
import type { ApplyEnding } from "../../../voice/apply/apply-wire";
import { deferred } from "../../deferred";
import type { RouteEnv } from "../../options";
import { acpFailure } from "../agents/acp/acp-backend";
import {
  type AcpLaunch,
  type AgentProcess,
  exitMessage,
  type startAgentProcess,
} from "../agents/acp/acp-process";
import {
  prepareSession,
  type ReadySession,
  rechoose,
  type SessionSetup,
  unknownMode,
} from "../agents/acp/acp-session-config";
import { openSession } from "../agents/acp/acp-turn";
import type { FollowEvent } from "../follow/follow-feed";
import { BEAT_MS, openEndedFeed, removeFollower } from "../follow/follow-files";
import {
  beat,
  IDLE_LIMIT_MS,
  isRested,
  waitForEvent,
} from "../follow/follow-next";
import { type Approvals, createApprovals } from "./apply-approvals";
import {
  type ApplyLock,
  type ApplyLog,
  beatLock,
  clearControls,
  isStopAsked,
  openLog,
  readRun,
  releaseLock,
  type RunFile,
  takeLock,
  watchControls,
} from "./apply-files";
import { editSetup } from "./apply-session";
import { cardOf, closeCard, takeEditTurn } from "./apply-turn";

const CANCEL_GRACE_MS = 2000;

const STOPPED: ApplyEnding = { end: "stopped", reason: "Stopped." };

export const ALREADY_RUNNING = "Edit mode already runs for this project.";

export interface HarnessRun {
  env: RouteEnv;
  folder: string;
  now: () => number;
  pid: number;
  report: McpServerStdio;
  run: RunFile;
  /** Aborts when the process is told to stop, as Stop from the page does. */
  signal: AbortSignal;
  /** Starts the agent; tests hand in one that runs in-process. */
  start: typeof startAgentProcess;
}

export type HarnessEnd = { kind: "busy" } | (ApplyEnding & { kind: "ended" });

interface Running {
  approvals: Approvals;
  connection: ClientConnection;
  harness: HarnessRun;
  launch: AcpLaunch;
  log: ApplyLog;
  sessionId: string | null;
  /** Aborts on halt, so a wait for the next event ends at once. */
  halted: AbortController;
  stopped: ApplyEnding | null;
}

type TurnEvent = Exclude<FollowEvent, { kind: "ended" }>;

type Next =
  | { event: TurnEvent; kind: "event"; session: VoiceSession }
  | { kind: "none" }
  | { kind: "rested" };

interface Turning {
  handed: { event: TurnEvent; session: VoiceSession };
  imagesInline: boolean;
  isFirst: boolean;
  ready: ReadySession;
  session: ActiveSession;
}

function launchOf({ agent }: RunFile): AcpLaunch {
  const { args, command, env, name, signInCommand } = agent;
  const launch: AcpLaunch = { args, command, env, kind: "acp", name };
  if (signInCommand !== null) {
    launch.signInCommand = signInCommand;
  }
  return launch;
}

async function choicesNow(harness: HarnessRun): Promise<AgentChoices> {
  const run = (await readRun(harness.folder)) ?? harness.run;
  return { ...run.defaults, ...run.choices };
}

async function cancelTurn(
  connection: ClientConnection,
  sessionId: string
): Promise<void> {
  try {
    await connection.agent.notify(methods.agent.session.cancel, { sessionId });
  } catch {
    // The agent already left; the exit ends the run anyway.
  }
}

function halt(running: Running, ending: ApplyEnding): void {
  if (running.stopped !== null) {
    return;
  }
  running.stopped = ending;
  running.halted.abort();
  running.approvals.cancelAll();
  const { connection, sessionId } = running;
  if (sessionId !== null && !connection.signal.aborted) {
    void cancelTurn(connection, sessionId);
  }
}

function failed(reason: string): ApplyEnding {
  return { end: "failed", reason };
}

async function exitEnding(
  launch: AcpLaunch,
  agentProcess: AgentProcess
): Promise<ApplyEnding> {
  return failed(exitMessage(launch.name, await agentProcess.exit));
}

async function nextEvent(running: Running): Promise<Next> {
  const { folder, now, run } = running.harness;
  const at = now();
  if (isRested(await beat(folder, at), at)) {
    return { kind: "rested" };
  }
  const waited = await waitForEvent({
    deadline: at + BEAT_MS,
    folder,
    heardAt: at,
    now,
    stop: running.halted.signal,
    workspace: run.workspace,
  });
  return waited.kind === "event" && waited.event.kind !== "ended"
    ? { event: waited.event, kind: "event", session: waited.session }
    : { kind: "none" };
}

async function editTurn(
  { connection, harness, log }: Running,
  turning: Turning
): Promise<ReadySession> {
  const { session } = turning;
  const ready = await rechoose(
    {
      agent: connection.agent,
      choices: await choicesNow(harness),
      session,
    },
    turning.ready
  );
  if (ready.model !== null) {
    log.write({ kind: "step", step: { kind: "model", model: ready.model } });
  }
  const { folder, now, run } = harness;
  await takeEditTurn(
    {
      folder,
      imagesInline: turning.imagesInline,
      isFirst: turning.isFirst,
      log,
      now,
      session,
      workspace: run.workspace,
    },
    turning.handed
  );
  return ready;
}

/** Handing a card out marks it "working", so every way out of here closes it. */
async function turnOn(
  running: Running,
  turning: Turning
): Promise<ReadySession> {
  const { event, session } = turning.handed;
  const card = cardOf(event);
  try {
    return running.stopped === null
      ? await editTurn(running, turning)
      : turning.ready;
  } finally {
    if (card !== null) {
      await closeCard(running.harness, { card, session });
    }
  }
}

async function serve(
  running: Running,
  setup: SessionSetup<"edits">
): Promise<ApplyEnding> {
  const { agent } = running.connection;
  const { imagesInline, session } = await openSession(agent, setup);
  running.sessionId = session.sessionId;
  const prepared = await prepareSession({
    agent,
    choices: await choicesNow(running.harness),
    job: setup.job,
    mode: undefined,
    session,
  });
  if (prepared.kind === "unknown-mode") {
    return failed(
      unknownMode(running.launch.name, undefined, prepared.available)
    );
  }
  let ready = prepared;
  let isFirst = true;
  while (running.stopped === null) {
    const next = await nextEvent(running);
    if (next.kind === "rested") {
      return {
        end: "rested",
        reason: `No voice session for ${IDLE_LIMIT_MS / 60_000} minutes.`,
      };
    }
    if (next.kind === "event") {
      const handed = { event: next.event, session: next.session };
      ready = await turnOn(running, {
        handed,
        imagesInline,
        isFirst,
        ready,
        session,
      });
      isFirst = false;
    }
  }
  return running.stopped;
}

async function checkControls(
  running: Running,
  onStop: (ending: ApplyEnding) => void
): Promise<void> {
  if (await isStopAsked(running.harness.folder)) {
    onStop(STOPPED);
  }
  await running.approvals.check();
}

function watchStop(
  running: Running,
  onStop: (ending: ApplyEnding) => void
): () => void {
  const { folder, signal } = running.harness;
  const onAbort = (): void => {
    onStop(STOPPED);
  };
  signal.addEventListener("abort", onAbort, { once: true });
  if (signal.aborted) {
    onAbort();
  }
  const unwatch = watchControls(folder, () => {
    void checkControls(running, onStop);
  });
  return () => {
    signal.removeEventListener("abort", onAbort);
    unwatch();
  };
}

async function within(work: Promise<unknown>, ms: number): Promise<void> {
  const { promise, resolve } = deferred<null>();
  const timer = setTimeout(resolve, ms, null);
  await Promise.race([work, promise]);
  clearTimeout(timer);
}

async function servedEnding(
  running: Running,
  agentProcess: AgentProcess,
  setup: SessionSetup<"edits">
): Promise<ApplyEnding> {
  try {
    return await serve(running, setup);
  } catch (error) {
    return failed(
      running.connection.signal.aborted
        ? exitMessage(running.launch.name, await agentProcess.exit)
        : acpFailure(running.launch, error).message
    );
  }
}

async function runAgent(
  harness: HarnessRun,
  running: Omit<Running, "connection">
): Promise<ApplyEnding> {
  const { run } = harness;
  const agentProcess = harness.start(running.launch, {
    env: harness.env,
    workdir: run.workspace,
  });
  const setup = editSetup({
    approvals: running.approvals,
    report: harness.report,
    workspace: run.workspace,
  });
  const started = {
    ...running,
    connection: setup.connect(agentProcess.stream),
  };
  const stop = deferred<ApplyEnding>();
  const unwatch = watchStop(started, stop.resolve);
  try {
    const served = servedEnding(started, agentProcess, setup);
    const ending = await Promise.race([
      served,
      stop.promise,
      exitEnding(running.launch, agentProcess),
    ]);
    halt(started, ending);
    await within(served, CANCEL_GRACE_MS);
    started.connection.close();
    await agentProcess.stop();
    await served;
    return ending;
  } finally {
    unwatch();
  }
}

async function keepLock(
  folder: string,
  lock: ApplyLock,
  lost: AbortController
): Promise<void> {
  try {
    if (!(await beatLock(folder, lock))) {
      lost.abort();
    }
  } catch {
    // One missed beat leaves the lock live; the next one renews it.
  }
}

async function runLocked(
  harness: HarnessRun,
  lock: ApplyLock
): Promise<ApplyEnding> {
  const { folder, run } = harness;
  const lost = new AbortController();
  await clearControls(folder);
  if (run.session !== null) {
    await openEndedFeed(folder, run.session);
  }
  const log = await openLog(
    folder,
    { agent: run.agent.name, at: lock.startedAt, kind: "started" },
    lost.signal
  );
  const beating = setInterval(() => {
    void keepLock(folder, { ...lock, beatAt: harness.now() }, lost);
  }, BEAT_MS);
  const holding = {
    ...harness,
    signal: AbortSignal.any([harness.signal, lost.signal]),
  };
  try {
    const ending = await runAgent(holding, {
      approvals: createApprovals({ folder, log, runId: lock.startedAt }),
      harness: holding,
      launch: launchOf(run),
      log,
      halted: new AbortController(),
      sessionId: null,
      stopped: null,
    });
    log.write({ ...ending, at: harness.now(), kind: "exited" });
    return ending;
  } finally {
    clearInterval(beating);
    await log.flushed();
    if (!lost.signal.aborted) {
      await removeFollower(folder);
    }
  }
}

/**
 * Runs edit mode for one project until Stop, the agent exits, or no voice
 * session comes for `IDLE_LIMIT_MS`. Only one runs per project.
 */
export async function runHarness(harness: HarnessRun): Promise<HarnessEnd> {
  const { folder, pid } = harness;
  const startedAt = harness.now();
  const lock = {
    agent: harness.run.agent.name,
    beatAt: startedAt,
    pid,
    startedAt,
  };
  await mkdir(folder, { mode: 0o700, recursive: true });
  if (!(await takeLock(folder, lock))) {
    return { kind: "busy" };
  }
  try {
    return { ...(await runLocked(harness, lock)), kind: "ended" };
  } finally {
    await releaseLock(folder, pid);
  }
}
