import { setTimeout as sleep } from "node:timers/promises";

import type { LiveListing } from "../../../live/live-protocol";
import { LiveImports } from "../import/live-import";
import { SHOT_WAIT_MS } from "../import/passage-shots";
import type { StampResolver } from "../resolve/stamp-resolver";
import type { Terminal } from "../terminal/terminal";
import { terminalLine } from "../terminal/terminal-text";
import { Approvals, type Asking } from "./approvals";
import { RouteClient } from "./route-client";

const POLL_MS = 3000;

const MAX_POLL_MS = 60_000;

const RECENT_MS = 60 * 60_000;

export interface WatchOptions {
  /** How to start an agent on the project. */
  agentHint: string;
  ask: Asking;
  /** The project's voice data. */
  folder: string;
  origin: string;
  /** Path of the app's route, without a slash at the end. */
  path: string;
  resolver: StampResolver;
  stop: AbortController;
  terminal: Terminal;
  token: string;
}

interface WatchTiming {
  pollMs: number;
  shotWaitMs: number;
}

const TIMING: WatchTiming = { pollMs: POLL_MS, shotWaitMs: SHOT_WAIT_MS };

/** The sessions to read: what started within the hour, then whatever changes. */
class ChangedSessions {
  #isFirst = true;
  readonly #read = new Map<string, number>();

  in({ sessions }: LiveListing): LiveListing["sessions"] {
    if (this.#isFirst) {
      const since = Date.now() - RECENT_MS;
      for (const { key, revision, startedAt } of sessions) {
        if (startedAt < since) {
          this.#read.set(key, revision);
        }
      }
      this.#isFirst = false;
    }
    return sessions
      .filter(({ key, revision }) => this.#read.get(key) !== revision)
      .toSorted((first, second) => first.startedAt - second.startedAt);
  }

  markRead(key: string, revision: number): void {
    this.#read.set(key, revision);
  }
}

async function pause(ms: number, stop: AbortSignal): Promise<void> {
  try {
    await sleep(ms, undefined, { signal: stop });
  } catch (error) {
    if (!stop.aborted) {
      throw error;
    }
  }
}

interface Round {
  approvals: Approvals;
  changed: ChangedSessions;
  client: RouteClient;
  stop: AbortController;
}

async function readRound({
  approvals,
  changed,
  client,
  stop,
}: Round): Promise<void> {
  const listing = await client.listing();
  for (const { key } of changed.in(listing)) {
    // The route lists a session before it saves it, so this one can be missing
    // or older than listed. Only what was read counts as read.
    const session = await client.session(key);
    if (session === null) {
      continue;
    }
    const reviewed = await approvals.review(key, session);
    if (reviewed === "quit") {
      stop.abort();
      return;
    }
    if (reviewed === "done") {
      changed.markRead(key, session.revision);
    }
  }
}

/**
 * Reads what staff record on the deployed app from the app's own route, asking
 * about each request, until `stop` aborts. Resolves to the exit code.
 */
export async function watchRoute(
  options: WatchOptions,
  timing: WatchTiming = TIMING
): Promise<number> {
  const { ask, folder, origin, path, resolver, stop, terminal, token } =
    options;
  const base = `${origin}${path}`;
  const client = new RouteClient({ base, stop: stop.signal, token });
  const imports = new LiveImports(folder, resolver);
  const approvals = new Approvals({
    ask,
    client,
    imports,
    origin,
    shotWaitMs: timing.shotWaitMs,
    terminal,
  });
  const round = { approvals, changed: new ChangedSessions(), client, stop };
  terminal.print(
    `Reading ${base}: recordings started within the last hour, and older ones once they change.\nNothing reaches an agent before you say so.\n\n${options.agentHint}`
  );
  let failures = 0;
  const isRunning = (): boolean => !stop.signal.aborted;
  while (isRunning()) {
    try {
      await readRound(round);
      if (failures > 0) {
        terminal.print(`${origin} answers again.`);
      }
      failures = 0;
    } catch (error) {
      if (failures === 0 && isRunning()) {
        const reason = error instanceof Error ? error.message : String(error);
        terminal.printError(
          `Can't read ${base}. ${terminalLine(reason)} — trying again.`
        );
      }
      failures += 1;
    }
    await pause(
      Math.min(timing.pollMs * 2 ** failures, MAX_POLL_MS),
      stop.signal
    );
  }
  return 0;
}
