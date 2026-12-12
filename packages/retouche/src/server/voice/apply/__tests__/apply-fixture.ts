import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  agent,
  type AgentApp,
  type AgentContext,
  type AnyMessage,
  type ClientCapabilities,
  type McpServerStdio,
  methods,
  PROTOCOL_VERSION,
  type SessionConfigOption,
} from "@agentclientprotocol/sdk";
import { expect, vi } from "vitest";

import type { ApplyLine } from "../../../../voice/apply/apply-wire";
import { deferred } from "../../../deferred";
import type { AgentExit, AgentProcess } from "../../agents/acp/acp-process";
import {
  card,
  passage,
  writeSession,
} from "../../follow/__tests__/follow-fixture";
import { readLog, type RunFile } from "../apply-files";
import { type HarnessEnd, type HarnessRun, runHarness } from "../apply-harness";

export const sandbox = mkdtempSync(join(tmpdir(), "retouche-apply-"));
export const dataHome = join(sandbox, "data");
const env = { XDG_DATA_HOME: dataHome };

export const PRICE = card("f-1", "Make the price bigger", "p-1");
export const CORNERS = card("f-2", "Round the corners", "p-1");
export const QUIET = {
  analysis: { agent: null, at: 0, error: null, passageCount: 1, runs: [] },
  passages: [passage("p-1", 0)],
};

export const REPORT: McpServerStdio = {
  args: ["cli.js", "report", "--project", "app"],
  command: "node",
  env: [],
  name: "retouche",
};

export const RUN: RunFile = {
  agent: {
    args: [],
    command: "fake-agent",
    env: {},
    name: "Fake Agent",
    signInCommand: null,
  },
  choices: {},
  defaults: {},
  session: null,
  workspace: sandbox,
};

interface TurnCall {
  cancelled: Promise<null>;
  /** What the client said it supports when it started the agent. */
  capabilities: ClientCapabilities;
  client: AgentContext;
  folder: string;
}

export type FakeTurn = (call: TurnCall) => Promise<"cancelled" | "end_turn">;

interface FakeAgent {
  app: AgentApp;
  /** Everything the agent was asked, in order: prompts and setting changes. */
  calls: string[];
  sessions: object[];
}

function modelOption(value: string): SessionConfigOption {
  return {
    category: "model",
    currentValue: value,
    id: "model",
    name: "Model",
    options: [
      { name: "Small", value: "small" },
      { name: "Large", value: "large" },
    ],
    type: "select",
  };
}

function promptText(prompt: { text?: string; type: string }[]): string {
  return prompt.map(({ text }) => text ?? "").join("");
}

export function fakeAgent(folder: string, turn: FakeTurn): FakeAgent {
  const calls: string[] = [];
  const sessions: object[] = [];
  let cancel = deferred<null>();
  let capabilities: ClientCapabilities = {};
  const app = agent({ name: "fake" })
    .onRequest(methods.agent.initialize, ({ params }) => {
      capabilities = params.clientCapabilities ?? {};
      return { agentCapabilities: {}, protocolVersion: PROTOCOL_VERSION };
    })
    .onRequest(methods.agent.session.new, ({ params }) => {
      sessions.push(params);
      return { configOptions: [modelOption("small")], sessionId: "s1" };
    })
    .onRequest(methods.agent.session.setConfigOption, ({ params }) => {
      calls.push(`set ${params.configId} ${String(params.value)}`);
      return { configOptions: [modelOption(String(params.value))] };
    })
    .onRequest(methods.agent.session.prompt, async ({ client, params }) => {
      calls.push(`prompt ${promptText(params.prompt)}`);
      cancel = deferred<null>();
      return {
        stopReason: await turn({
          cancelled: cancel.promise,
          capabilities,
          client,
          folder,
        }),
      };
    })
    .onNotification(methods.agent.session.cancel, () => {
      cancel.resolve(null);
    });
  return { app, calls, sessions };
}

/** Runs the fake agent in-process, over a pair of in-memory streams. */
function inProcess(app: AgentApp): AgentProcess {
  const toAgent = new TransformStream<AnyMessage, AnyMessage>();
  const toClient = new TransformStream<AnyMessage, AnyMessage>();
  const connection = app.connect({
    readable: toAgent.readable,
    writable: toClient.writable,
  });
  const exit = deferred<AgentExit>();
  return {
    exit: exit.promise,
    stop: async () => {
      connection.close();
      exit.resolve({ kind: "exited", lastLine: "" });
      await exit.promise;
    },
    stream: { readable: toClient.readable, writable: toAgent.writable },
  };
}

export function project(name: string, feedback = [PRICE]): string {
  writeSession(dataHome, name, { ...QUIET, feedback });
  return join(dataHome, "retouche", name);
}

export function harnessRun(
  folder: string,
  fake: FakeAgent,
  signal: AbortSignal
): HarnessRun {
  return {
    env,
    folder,
    now: Date.now,
    pid: process.pid,
    report: REPORT,
    run: RUN,
    signal,
    start: () => inProcess(fake.app),
  };
}

/** Edit mode on the fake agent, and its Stop editing. */
export interface FakeHarness {
  ended: Promise<HarnessEnd>;
  stop: () => void;
}

export function harness(folder: string, fake: FakeAgent): FakeHarness {
  const stop = new AbortController();
  const ended = runHarness(harnessRun(folder, fake, stop.signal));
  return {
    ended,
    stop: () => {
      stop.abort();
    },
  };
}

export async function logged(
  folder: string,
  kind: ApplyLine["kind"],
  count = 1
): Promise<ApplyLine[]> {
  return await vi.waitFor(
    async () => {
      const all = await readLog(folder);
      const lines = all.filter((line) => line.kind === kind);
      expect(lines.length).toBeGreaterThanOrEqual(count);
      return lines;
    },
    { interval: 50, timeout: 8000 }
  );
}
