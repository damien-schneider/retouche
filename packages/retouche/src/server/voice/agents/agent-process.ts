import type { ChildProcessWithoutNullStreams } from "node:child_process";

import { deferred } from "../../deferred";
import type { RouteEnv } from "../../options";
import { AGENT_TIMEOUT_MS } from "./agent-backend";
import { killAgent, spawnAgent } from "./launch/spawn-agent";

export const STDERR_TAIL_BYTES = 4096;

export const KILL_GRACE_MS = 3000;

// Far past any answer: an agent that prints this much is looping, and a longer
// string would take the dev server down.
const STDOUT_MAX_CHARS = 64 * 1024 * 1024;

const CLAUDE_SESSION = /^CLAUDE(?:CODE$|_CODE_)/;

// What signs Claude Code in and lets it start, against the variables that tell
// it it runs inside another session.
const CLAUDE_ACCOUNT =
  /^CLAUDE_CODE_(?:CLIENT_\w+|GIT_BASH_PATH|OAUTH_TOKEN|SKIP_\w+_AUTH|USE_\w+)$/;

interface ProcessCall {
  args: string[];
  command: string;
  cwd: string;
  env: RouteEnv;
  onLine?: (line: string) => void;
  signal: AbortSignal;
  stdin: string;
}

export type ProcessEnding = "aborted" | "exited" | "flooded" | "timeout";

export interface ProcessResult {
  code: number | null;
  ending: ProcessEnding;
  startError: string | null;
  stderr: string;
  stdout: string;
}

export function agentEnv(env: RouteEnv): RouteEnv {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => !CLAUDE_SESSION.test(name) || CLAUDE_ACCOUNT.test(name)
    )
  );
}

interface ProcessStopper {
  clear: () => void;
  ending: () => ProcessEnding;
  stop: (reason: ProcessEnding) => void;
}

function createStopper(child: ChildProcessWithoutNullStreams): ProcessStopper {
  let ending: ProcessEnding = "exited";
  let killTimer: NodeJS.Timeout | undefined;
  const release = (): void => {
    child.stdout.destroy();
    child.stderr.destroy();
  };
  child.once("exit", () => {
    if (ending !== "exited") {
      release();
    }
  });
  return {
    clear: () => {
      clearTimeout(killTimer);
    },
    ending: () => ending,
    stop: (reason) => {
      if (ending !== "exited") {
        return;
      }
      ending = reason;
      if (child.exitCode !== null || child.signalCode !== null) {
        release();
        return;
      }
      killAgent(child, "SIGTERM");
      killTimer = setTimeout(() => {
        killAgent(child, "SIGKILL");
      }, KILL_GRACE_MS);
    },
  };
}

interface LineSplitter {
  flush: () => void;
  push: (chunk: string) => void;
}

function splitLines(onLine: (line: string) => void): LineSplitter {
  let partial = "";
  return {
    flush: () => {
      if (partial !== "") {
        onLine(partial);
      }
      partial = "";
    },
    push: (chunk) => {
      const lines = (partial + chunk).split("\n");
      partial = lines.pop() ?? "";
      for (const line of lines) {
        onLine(line);
      }
    },
  };
}

async function finished(
  child: ChildProcessWithoutNullStreams,
  call: ProcessCall
): Promise<ProcessResult> {
  const { promise, resolve } = deferred<ProcessResult>();
  let stdout = "";
  let stderr = "";
  const stopper = createStopper(child);
  const lines = splitLines(call.onLine ?? (() => {}));
  const timer = setTimeout(() => {
    stopper.stop("timeout");
  }, AGENT_TIMEOUT_MS);
  const onAbort = (): void => {
    stopper.stop("aborted");
  };
  call.signal.addEventListener("abort", onAbort, { once: true });
  child.stdout.setEncoding("utf-8").on("data", (chunk: string) => {
    if (stdout.length + chunk.length > STDOUT_MAX_CHARS) {
      stopper.stop("flooded");
      return;
    }
    stdout += chunk;
    lines.push(chunk);
  });
  child.stderr.setEncoding("utf-8").on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-STDERR_TAIL_BYTES);
  });
  child.stdin.on("error", () => {});
  child.stdin.end(call.stdin);
  child.once("close", (code) => {
    lines.flush();
    clearTimeout(timer);
    stopper.clear();
    call.signal.removeEventListener("abort", onAbort);
    const ending = stopper.ending();
    resolve({
      code,
      ending,
      startError: null,
      stderr,
      stdout: ending === "flooded" ? "" : stdout,
    });
  });
  if (call.signal.aborted) {
    stopper.stop("aborted");
  }
  return await promise;
}

export async function runProcess(call: ProcessCall): Promise<ProcessResult> {
  const { args, command, cwd, env, signal } = call;
  const spawned = spawnAgent({ args, command, cwd, env: agentEnv(env) });
  if (spawned.kind === "started") {
    return await finished(spawned.child, call);
  }
  return {
    code: null,
    ending: signal.aborted ? "aborted" : "exited",
    startError: await spawned.reason,
    stderr: "",
    stdout: "",
  };
}
