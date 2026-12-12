import { spawn } from "node:child_process";

import {
  type ApplyLine,
  type ApplyRequest,
  applyCursorSchema,
  applyRequestSchema,
  type ApplyStatus,
} from "../../../voice/apply/apply-wire";
import { deferred } from "../../deferred";
import {
  errorResponse,
  failure,
  jsonResponse,
  linesResponse,
  outcomeResponse,
  type RouteOutcome,
} from "../../json-response";
import type { RouteEnv } from "../../options";
import { readJson } from "../../request-body";
import type { AgentRegistry } from "../agents/agent-registry";
import { retoucheCli } from "../follow/follow-route";
import { NO_FOLDER } from "../session-store";
import { projectFolder, projectId } from "../user-folders";
import type { EndpointRoutes } from "../voice-routes";
import {
  askStop,
  isApprovalId,
  isLive,
  readLock,
  readLog,
  readRun,
  watchLog,
  writeAnswer,
  writeRun,
} from "./apply-files";

export interface ApplyContext {
  agents: AgentRegistry;
  env: RouteEnv;
  isEnabled: boolean;
  root: string;
  spawnEnv: RouteEnv;
}

type ApplyControl = Exclude<ApplyRequest, { kind: "start" }>;

const DISABLED =
  "Edit mode is off. Set `voice: { apply: true }` in the Retouche options to let the page start it.";

const NOT_RUNNING = "Edit mode is not running.";

// The harness takes its lock and starts its log well within this, unless it failed.
const START_WAIT_MS = 10_000;

const NOT_STARTED = `Edit mode did not start within ${START_WAIT_MS / 1000} seconds.`;

async function applyStatus(
  context: ApplyContext,
  folder: string
): Promise<ApplyStatus> {
  const lock = await readLock(folder);
  const run =
    lock !== null && isLive(lock, Date.now())
      ? { agent: lock.agent, startedAt: lock.startedAt }
      : null;
  return { isEnabled: context.isEnabled, run };
}

function spawnHarness(context: ApplyContext, cli: string): void {
  const { root } = context;
  const child = spawn(
    process.execPath,
    [cli, "apply", "--project", projectId(root)],
    { cwd: root, detached: true, env: context.spawnEnv, stdio: "ignore" }
  );
  // The harness reports through apply.jsonl; a failed spawn just never starts one.
  child.on("error", () => {});
  child.unref();
}

async function hasStartedSince(
  folder: string,
  since: number
): Promise<boolean> {
  const lock = await readLock(folder);
  if (lock === null || lock.startedAt < since || !isLive(lock, Date.now())) {
    return false;
  }
  const [first] = await readLog(folder);
  return first?.kind === "started" && first.at === lock.startedAt;
}

// Answers once the new run's log starts, so the page streams that run from line 0.
async function awaitStart(folder: string, since: number): Promise<boolean> {
  const { promise, resolve } = deferred<boolean>();
  const check = async (): Promise<void> => {
    if (await hasStartedSince(folder, since)) {
      resolve(true);
    }
  };
  const unwatch = watchLog(folder, () => {
    void check();
  });
  const timer = setTimeout(resolve, START_WAIT_MS, false);
  await check();
  const hasStarted = await promise;
  clearTimeout(timer);
  unwatch();
  return hasStarted;
}

async function startApply(
  context: ApplyContext,
  folder: string,
  start: Extract<ApplyRequest, { kind: "start" }>
): Promise<RouteOutcome<null>> {
  const lock = await readLock(folder);
  if (lock !== null && isLive(lock, Date.now())) {
    return failure("Edit mode already runs for this project.", 409);
  }
  const available = await context.agents.available();
  const found = available.find(({ agent }) => agent.id === start.agent);
  if (found === undefined) {
    return failure(`No coding agent "${start.agent}" runs here.`, 404);
  }
  if (found.acp === null) {
    return failure(
      `${found.agent.name} cannot run edit mode: it has no ACP adapter.`,
      400
    );
  }
  const cli = retoucheCli(context.root);
  if (cli === null) {
    return failure(
      "Edit mode needs the retouche-dev CLI: install the package.",
      500
    );
  }
  const { args, command, defaults, env, name, signInCommand } = found.acp;
  await writeRun(folder, {
    agent: {
      args,
      command,
      env: env ?? {},
      name,
      signInCommand: signInCommand ?? null,
    },
    choices: start.settings,
    defaults: defaults ?? {},
    session: start.session,
    workspace: context.root,
  });
  const askedAt = Date.now();
  spawnHarness(context, cli);
  return (await awaitStart(folder, askedAt))
    ? { ok: true, value: null }
    : failure(NOT_STARTED, 500);
}

async function controlApply(
  folder: string,
  request: ApplyControl
): Promise<RouteOutcome<null>> {
  if (request.kind === "stop") {
    await askStop(folder, Date.now());
    return { ok: true, value: null };
  }
  if (request.kind === "answer") {
    if (!isApprovalId(request.id)) {
      return failure(`No approval ${request.id}.`, 400);
    }
    await writeAnswer(folder, request);
    return { ok: true, value: null };
  }
  const run = await readRun(folder);
  if (run === null) {
    return failure(NOT_RUNNING, 409);
  }
  await writeRun(folder, { ...run, choices: request.settings });
  return { ok: true, value: null };
}

/** Starts, steers and stops edit mode. Writes only to the project's data folder, never the repo. */
export async function postApply(
  context: ApplyContext,
  request: Request
): Promise<RouteOutcome<ApplyStatus>> {
  if (!context.isEnabled) {
    return failure(DISABLED, 403);
  }
  const body = await readJson(request, applyRequestSchema);
  if (!body.ok) {
    return body;
  }
  const folder = projectFolder(context.env, projectId(context.root));
  if (folder === null) {
    return failure(NO_FOLDER, 500);
  }
  const outcome =
    body.value.kind === "start"
      ? await startApply(context, folder, body.value)
      : await controlApply(folder, body.value);
  return outcome.ok
    ? { ok: true, value: await applyStatus(context, folder) }
    : outcome;
}

function isExit(line: ApplyLine): boolean {
  return line.kind === "exited";
}

/**
 * Streams `apply.jsonl` from line `cursor` as it grows, until the run exits.
 * A cursor past the end belongs to an earlier run, so the stream restarts at 0.
 */
function logStream(
  folder: string,
  cursor: number,
  signal: AbortSignal
): Response {
  const encoder = new TextEncoder();
  let sent = cursor;
  let isOpen = true;
  let unwatch: (() => void) | null = null;
  const body = new ReadableStream<Uint8Array>({
    cancel: () => {
      isOpen = false;
      unwatch?.();
    },
    start: (controller) => {
      const close = (): void => {
        if (isOpen) {
          isOpen = false;
          unwatch?.();
          controller.close();
        }
      };
      const pump = async (): Promise<void> => {
        const lines = await readLog(folder);
        const fresh = lines.slice(sent > lines.length ? 0 : sent);
        sent = lines.length;
        for (const line of isOpen ? fresh : []) {
          controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
        }
        if (fresh.some(isExit)) {
          close();
        }
      };
      const pumpAfter = async (previous: Promise<void>): Promise<void> => {
        await previous;
        await pump();
      };
      let reading = pump();
      unwatch = watchLog(folder, () => {
        reading = pumpAfter(reading);
      });
      signal.addEventListener("abort", close, { once: true });
    },
  });
  return linesResponse(body);
}

export async function getApply(
  context: ApplyContext,
  request: Request
): Promise<Response> {
  const folder = projectFolder(context.env, projectId(context.root));
  if (folder === null) {
    return errorResponse(NO_FOLDER, 500);
  }
  const query = new URL(request.url).searchParams;
  if (!query.has("cursor")) {
    return jsonResponse(await applyStatus(context, folder));
  }
  if (!context.isEnabled) {
    return errorResponse(DISABLED, 403);
  }
  const parsed = applyCursorSchema.safeParse({ cursor: query.get("cursor") });
  return parsed.success
    ? logStream(folder, parsed.data.cursor, request.signal)
    : errorResponse("The cursor is a line number, from 0.", 400);
}

export function applyRoutes(context: () => ApplyContext): EndpointRoutes {
  return {
    GET: async (request) => await getApply(context(), request),
    POST: async (request) =>
      outcomeResponse(await postApply(context(), request)),
  };
}
