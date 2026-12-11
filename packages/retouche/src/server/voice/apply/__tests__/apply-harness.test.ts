// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";

import {
  agent,
  type AgentApp,
  type AgentContext,
  type AnyMessage,
  type McpServerStdio,
  methods,
  PROTOCOL_VERSION,
  type PermissionOption,
  type RequestPermissionOutcome,
  type SessionConfigOption,
} from "@agentclientprotocol/sdk";
import { afterAll, describe, expect, it, vi } from "vitest";

import type { ApplyLine } from "../../../../voice/apply/apply-wire";
import { REPORT_TOOL } from "../../../../voice/follow-prompt";
import { deferred } from "../../../deferred";
import type { AgentExit, AgentProcess } from "../../agents/acp/acp-process";
import {
  card,
  passage,
  SESSION_ID,
  writeSession,
} from "../../follow/__tests__/follow-fixture";
import type { FollowReport } from "../../follow/follow-feed";
import { readFollow, readFollower } from "../../follow/follow-files";
import { serveReport } from "../apply-cli";
import {
  askStop,
  readLock,
  readLog,
  type RunFile,
  writeAnswer,
  writeRun,
} from "../apply-files";
import { type HarnessRun, runHarness } from "../apply-harness";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-apply-"));
const dataHome = join(sandbox, "data");
const env = { XDG_DATA_HOME: dataHome };

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

const PRICE = card("f-1", "Make the price bigger", "p-1");
const CORNERS = card("f-2", "Round the corners", "p-1");
const QUIET = {
  analysis: { agent: null, at: 0, error: null, passageCount: 1, runs: [] },
  passages: [passage("p-1", 0)],
};

const REPORT: McpServerStdio = {
  args: ["cli.js", "report", "--project", "app"],
  command: "node",
  env: [],
  name: "retouche",
};

const RUN: RunFile = {
  agent: {
    args: [],
    command: "fake-agent",
    env: {},
    name: "Fake Agent",
    signInCommand: null,
  },
  choices: {},
  defaults: {},
  workspace: sandbox,
};

const PERMISSION_OPTIONS: PermissionOption[] = [
  { kind: "allow_once", name: "Allow", optionId: "yes" },
  { kind: "reject_once", name: "Reject", optionId: "no" },
];

interface TurnCall {
  cancelled: Promise<null>;
  client: AgentContext;
  folder: string;
}

type FakeTurn = (call: TurnCall) => Promise<"cancelled" | "end_turn">;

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

function fakeAgent(folder: string, turn: FakeTurn): FakeAgent {
  const calls: string[] = [];
  const sessions: object[] = [];
  let cancel = deferred<null>();
  const app = agent({ name: "fake" })
    .onRequest(methods.agent.initialize, () => ({
      agentCapabilities: {},
      protocolVersion: PROTOCOL_VERSION,
    }))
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
        stopReason: await turn({ cancelled: cancel.promise, client, folder }),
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
    },
    stream: { readable: toClient.readable, writable: toAgent.writable },
  };
}

function project(name: string, feedback = [PRICE]) {
  writeSession(dataHome, name, { ...QUIET, feedback });
  return join(dataHome, "retouche", name);
}

function harnessRun(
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

function harness(folder: string, fake: FakeAgent) {
  const stop = new AbortController();
  const ended = runHarness(harnessRun(folder, fake, stop.signal));
  return {
    ended,
    stop: () => {
      stop.abort();
    },
  };
}

async function logged(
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

async function cardOf(folder: string, id: string) {
  const follow = await readFollow(join(folder, SESSION_ID));
  return follow?.cards[id];
}

/** Calls `report_feedback` the way the agent does: through the MCP server it was handed. */
async function report(folder: string, args: FollowReport): Promise<string> {
  const input = new PassThrough();
  const output = new PassThrough();
  const served = serveReport({ input, output }, folder);
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  const params = { arguments: args, name: REPORT_TOOL };
  input.write(
    `${JSON.stringify({ id: 1, jsonrpc: "2.0", method: "tools/call", params })}\n`
  );
  const reply = await lines.next();
  input.end();
  await served;
  return String(reply.value);
}

/** Runs one card the agent reports applied, then stops edit mode. */
async function reportedRun(name: string) {
  const folder = project(name);
  const fake = fakeAgent(folder, async () => {
    await report(folder, {
      id: "f-1",
      note: "Bumped to text-3xl",
      outcome: "applied",
    });
    return "end_turn";
  });
  const run = harness(folder, fake);
  await logged(folder, "turn-end");
  run.stop();
  return { ended: await run.ended, fake, folder };
}

describe("edit mode handing cards to a coding agent", () => {
  it("prompts the agent once per card, in the repo, with the report tool", async () => {
    const { ended, fake } = await reportedRun("prompted");

    expect(ended).toStrictEqual({
      end: "stopped",
      kind: "ended",
      reason: "Stopped.",
    });
    expect(fake.sessions).toMatchObject([
      { cwd: sandbox, mcpServers: [REPORT] },
    ]);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toContain(PRICE.title);
    expect(fake.calls[0]).toContain(`\`${REPORT_TOOL}\` called with`);
  });

  it("keeps the card the agent reports, logs the turn, and stops reading as following", async () => {
    const { folder } = await reportedRun("reported");

    await expect(cardOf(folder, "f-1")).resolves.toMatchObject({
      note: "Bumped to text-3xl",
      state: "applied",
    });
    const lines = await readLog(folder);
    expect(lines).toContainEqual({
      card: "f-1",
      isReported: true,
      kind: "turn-end",
      stopReason: "end_turn",
    });
    expect(lines.at(-1)).toMatchObject({ kind: "exited", reason: "Stopped." });
    await expect(readLock(folder)).resolves.toBeNull();
    await expect(readFollower(folder)).resolves.toBeNull();
  });

  it("records a card skipped when the agent ends its turn without reporting it", async () => {
    const folder = project("unreported");
    const run = harness(
      folder,
      fakeAgent(folder, async () => "end_turn")
    );
    await logged(folder, "turn-end");
    run.stop();
    await run.ended;

    await expect(cardOf(folder, "f-1")).resolves.toMatchObject({
      note: "ended without a report",
      state: "skipped",
    });
    await expect(readLog(folder)).resolves.toContainEqual(
      expect.objectContaining({ isReported: false, kind: "turn-end" })
    );
  });
});

describe("edit mode taking new settings", () => {
  it("applies a model picked mid-run before the next card, never during a turn", async () => {
    const folder = project("settings", [PRICE, CORNERS]);
    await writeRun(folder, RUN);
    const fake = fakeAgent(folder, async () => {
      await writeRun(folder, { ...RUN, choices: { model: "large" } });
      return "end_turn";
    });
    const run = harness(folder, fake);
    await logged(folder, "turn-end", 2);
    run.stop();
    await run.ended;

    const asked = fake.calls.map((call) =>
      call.startsWith("prompt ") ? "prompt" : call
    );
    expect(asked).toStrictEqual(["prompt", "set model large", "prompt"]);
  });
});

/** Asks the page twice, then waits for Stop: the second ask is still open when it comes. */
function askTwice(outcomes: RequestPermissionOutcome[]): FakeTurn {
  return async ({ cancelled, client }) => {
    for (const title of ["Edit src/price.tsx", "Run the tests"]) {
      const { outcome } = await client.request(
        methods.client.session.requestPermission,
        {
          options: PERMISSION_OPTIONS,
          sessionId: "s1",
          toolCall: { title, toolCallId: title },
        }
      );
      outcomes.push(outcome);
    }
    await cancelled;
    return "cancelled";
  };
}

describe("edit mode asking the page before the agent acts", () => {
  it("passes on the page's pick from the agent's own options, and cancels what is open on Stop", async () => {
    const folder = project("approvals");
    const outcomes: RequestPermissionOutcome[] = [];
    const fake = fakeAgent(folder, askTwice(outcomes));
    const run = harness(folder, fake);

    const [first] = await logged(folder, "approval");
    const id = first?.kind === "approval" ? first.id : "missing";
    expect(first).toMatchObject({
      options: [
        { id: "yes", kind: "allow_once", name: "Allow" },
        { id: "no", kind: "reject_once", name: "Reject" },
      ],
      title: "Edit src/price.tsx",
    });
    const second = harnessRun(folder, fake, new AbortController().signal);
    await expect(runHarness(second)).resolves.toStrictEqual({ kind: "busy" });
    await writeAnswer(folder, { id, optionId: "yes" });
    await logged(folder, "approval", 2);
    await askStop(folder, Date.now());

    await expect(run.ended).resolves.toStrictEqual({
      end: "stopped",
      kind: "ended",
      reason: "Stopped.",
    });
    expect(outcomes).toStrictEqual([
      { optionId: "yes", outcome: "selected" },
      { outcome: "cancelled" },
    ]);
    await expect(cardOf(folder, "f-1")).resolves.toMatchObject({
      state: "skipped",
    });
  });
});
