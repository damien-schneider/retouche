import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { type Readable, Writable } from "node:stream";

import { ndJsonStream, type Stream } from "@agentclientprotocol/sdk";

import type { AgentChoices } from "../../../../protocol";
import { deferred } from "../../../deferred";
import type { AcpAgentConfig } from "../../voice-options";
import type { BackendCall } from "../agent-backend";
import { agentEnv, KILL_GRACE_MS, STDERR_TAIL_BYTES } from "../agent-process";
import { failureReason } from "../launch/failure-reason";
import { killAgent, spawnAgent } from "../launch/spawn-agent";

const STDIO_DRAIN_MS = 1000;

export type AcpLaunch = AcpAgentConfig & {
  /** What the agent runs on for each setting the developer left alone. */
  defaults?: AgentChoices;
  env?: Readonly<Record<string, string>>;
  signInCommand?: string;
};

export type AgentExit =
  | { kind: "exited"; lastLine: string }
  | { kind: "unstarted"; reason: string };

export interface AgentProcess {
  exit: Promise<AgentExit>;
  stop: () => Promise<void>;
  stream: Stream;
}

export function exitMessage(name: string, exit: AgentExit): string {
  if (exit.kind === "unstarted") {
    return `${name} could not start: ${exit.reason}`;
  }
  return exit.lastLine === ""
    ? `${name} stopped before answering.`
    : `${name} stopped: ${exit.lastLine}`;
}

function webReadable(output: Readable): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    cancel: () => {
      output.destroy();
    },
    start: (controller) => {
      output.on("data", (chunk: Buffer) => {
        controller.enqueue(chunk);
      });
      output.once("end", () => {
        controller.close();
      });
      output.once("error", (error) => {
        controller.error(error);
      });
    },
  });
}

function releaseStdio(child: ChildProcessWithoutNullStreams): void {
  child.stdin.destroy();
  child.stdout.destroy();
  child.stderr.destroy();
}

interface ExitWatch {
  ended: Promise<null>;
  exit: Promise<AgentExit>;
}

function watchExit(child: ChildProcessWithoutNullStreams): ExitWatch {
  let stderr = "";
  child.stderr.setEncoding("utf-8").on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-STDERR_TAIL_BYTES);
  });
  const exit = deferred<AgentExit>();
  const ended = deferred<null>();
  child.once("exit", () => {
    ended.resolve(null);
    const drain = setTimeout(() => {
      releaseStdio(child);
    }, STDIO_DRAIN_MS);
    child.once("close", () => {
      clearTimeout(drain);
    });
  });
  child.once("close", () => {
    exit.resolve({ kind: "exited", lastLine: failureReason(stderr) });
  });
  return { ended: ended.promise, exit: exit.promise };
}

function unstartedProcess(reason: Promise<string>): AgentProcess {
  const exit = async (): Promise<AgentExit> => ({
    kind: "unstarted",
    reason: await reason,
  });
  return {
    exit: exit(),
    stop: async () => {
      await reason;
    },
    stream: {
      readable: new ReadableStream({
        start: (controller) => {
          controller.close();
        },
      }),
      writable: new WritableStream(),
    },
  };
}

export function startAgentProcess(
  launch: AcpLaunch,
  call: Pick<BackendCall, "env" | "workdir">
): AgentProcess {
  const spawned = spawnAgent({
    args: launch.args,
    command: launch.command,
    cwd: call.workdir,
    env: { ...agentEnv(call.env), ...launch.env },
  });
  if (spawned.kind === "unstarted") {
    return unstartedProcess(spawned.reason);
  }
  const { child } = spawned;
  const { ended, exit } = watchExit(child);
  return {
    exit,
    stop: async () => {
      killAgent(child, "SIGTERM");
      const timer = setTimeout(() => {
        killAgent(child, "SIGKILL");
      }, KILL_GRACE_MS);
      await ended;
      clearTimeout(timer);
      releaseStdio(child);
    },
    stream: ndJsonStream(
      Writable.toWeb(child.stdin),
      webReadable(child.stdout)
    ),
  };
}
