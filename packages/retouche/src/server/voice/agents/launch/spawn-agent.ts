import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { readFileSync } from "node:fs";

import { deferred } from "../../../deferred";
import type { RouteEnv } from "../../../options";
import { batchCommandLine, type CommandLine, isBatchFile } from "./shims";

interface AgentCommand {
  args: string[];
  command: string;
  cwd: string;
  env: RouteEnv;
}

type SpawnedAgent =
  | { child: ChildProcessWithoutNullStreams; kind: "started" }
  | { kind: "unstarted"; reason: Promise<string> };

const isWindows = process.platform === "win32";

const running = new Set<ChildProcessWithoutNullStreams>();

// Ctrl+C reaches the agents through the terminal. A dev server that exits any
// other way would leave them running, and spending, on their own.
function stopRunning(): void {
  for (const child of running) {
    child.kill();
  }
}

function keepUntilExit(child: ChildProcessWithoutNullStreams): void {
  if (running.size === 0) {
    process.once("exit", stopRunning);
  }
  running.add(child);
  child.once("exit", () => {
    running.delete(child);
    if (running.size === 0) {
      process.off("exit", stopRunning);
    }
  });
}

function commandLine({ args, command }: AgentCommand): CommandLine {
  return isWindows && isBatchFile(command)
    ? batchCommandLine({ args, command }, readFileSync(command, "utf-8"))
    : { args, command, isVerbatim: false };
}

async function startFailure(
  child: ChildProcessWithoutNullStreams
): Promise<string> {
  const reason = deferred<string>();
  child.once("error", ({ message }) => {
    reason.resolve(message);
  });
  return await reason.promise;
}

/** Node throws some start failures (a binary for another chip, a script without `#!`) and emits others: both come back as `unstarted`. */
export function spawnAgent(agent: AgentCommand): SpawnedAgent {
  try {
    const line = commandLine(agent);
    const child = spawn(line.command, line.args, {
      cwd: agent.cwd,
      env: agent.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsVerbatimArguments: line.isVerbatim,
    });
    if (child.pid === undefined) {
      return { kind: "unstarted", reason: startFailure(child) };
    }
    keepUntilExit(child);
    return { child, kind: "started" };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { kind: "unstarted", reason: Promise.resolve(reason) };
  }
}

/** Windows stops only the process it is told to, and an agent is often started by another: there, the whole tree goes at once. */
export function killAgent(
  child: ChildProcessWithoutNullStreams,
  signal: "SIGKILL" | "SIGTERM"
): void {
  if (!isWindows || child.pid === undefined) {
    child.kill(signal);
    return;
  }
  // Windows may have given the id of an agent that is gone to another process.
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
    stdio: "ignore",
  }).once("error", () => {
    child.kill(signal);
  });
}
