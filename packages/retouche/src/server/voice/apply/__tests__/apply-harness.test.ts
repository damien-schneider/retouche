// @vitest-environment node
import { rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";

import {
  type CreateElicitationResponse,
  methods,
  type PermissionOption,
  type RequestPermissionOutcome,
} from "@agentclientprotocol/sdk";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { REPORT_TOOL } from "../../../../voice/follow-prompt";
import {
  SESSION_ID,
  writeSession,
} from "../../follow/__tests__/follow-fixture";
import type { FollowReport } from "../../follow/follow-feed";
import { BEAT_MS, readFollow, readFollower } from "../../follow/follow-files";
import { serveReport } from "../apply-cli";
import {
  askStop,
  beatLock,
  readLock,
  readLog,
  writeAnswer,
  writeRun,
} from "../apply-files";
import { runHarness } from "../apply-harness";
import {
  CORNERS,
  dataHome,
  fakeAgent,
  type FakeTurn,
  harness,
  harnessRun,
  logged,
  PRICE,
  project,
  QUIET,
  REPORT,
  RUN,
  sandbox,
} from "./apply-fixture";

afterEach(() => {
  vi.useRealTimers();
});

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

const PERMISSION_OPTIONS: PermissionOption[] = [
  { kind: "allow_once", name: "Allow", optionId: "yes" },
  { kind: "reject_once", name: "Reject", optionId: "no" },
];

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

describe("edit mode when something breaks", () => {
  it("never leaves a card at working when the agent's turn fails", async () => {
    const folder = project("failing");
    const fake = fakeAgent(folder, async () => {
      await cardOf(folder, "f-1");
      throw new Error("model overloaded");
    });
    const run = harness(folder, fake);

    await expect(run.ended).resolves.toMatchObject({ end: "failed" });
    await expect(cardOf(folder, "f-1")).resolves.toMatchObject({
      state: "skipped",
    });
  });

  it("stops without touching the log once another run took its place", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const folder = project("replaced");
    const run = harness(
      folder,
      fakeAgent(folder, async ({ cancelled }) => {
        await cancelled;
        return "cancelled";
      })
    );
    await logged(folder, "turn");
    const before = await readLog(folder);
    const now = Date.now();
    const other = {
      agent: "Other",
      beatAt: now,
      pid: process.ppid,
      startedAt: now,
    };
    await rm(join(folder, "apply-lock.json"));
    await beatLock(folder, other);
    vi.advanceTimersByTime(BEAT_MS);

    await expect(run.ended).resolves.toMatchObject({ kind: "ended" });
    await expect(readLock(folder)).resolves.toStrictEqual(other);
    await expect(readLog(folder)).resolves.toStrictEqual(before);
  });
});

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

describe("edit mode started after the recording ended", () => {
  it("applies the cards of the session on the page", async () => {
    const folder = join(dataHome, "retouche", "ended");
    writeSession(dataHome, "ended", {
      ...QUIET,
      endedAt: 1,
      feedback: [PRICE],
    });
    const fake = fakeAgent(folder, async () => "end_turn");
    const stop = new AbortController();
    const ended = runHarness({
      ...harnessRun(folder, fake, stop.signal),
      run: { ...RUN, session: SESSION_ID },
    });
    await logged(folder, "turn-end");
    stop.abort();
    await ended;

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]).toContain(PRICE.title);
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

/**
 * Asks through forms the way Oh My Pi does, and only when the client says it
 * answers them: a free-text field, a pick from a list, then a yes/no left open.
 */
function askByForms(answers: CreateElicitationResponse[]): FakeTurn {
  return async ({ cancelled, capabilities, client }) => {
    if ((capabilities.elicitation?.form ?? null) === null) {
      return "end_turn";
    }
    const fields = [
      { type: "string" as const },
      { enum: ["Approve", "Deny"], type: "string" as const },
      { type: "boolean" as const },
    ];
    for (const field of fields) {
      const answer = await client.request(methods.client.elicitation.create, {
        message: "Allow tool: edit\nPath: src/price.tsx",
        mode: "form",
        requestedSchema: { properties: { value: field }, type: "object" },
        sessionId: "s1",
      });
      answers.push(answer);
    }
    await cancelled;
    return "cancelled";
  };
}

describe("edit mode asking the page through the agent's forms", () => {
  it("shows a pick or a yes/no as buttons, dismisses any other form, and dismisses what is open on Stop", async () => {
    const folder = project("forms");
    const answers: CreateElicitationResponse[] = [];
    const run = harness(folder, fakeAgent(folder, askByForms(answers)));

    const [pick] = await logged(folder, "approval");
    expect(pick).toMatchObject({
      options: [
        { id: "Approve", kind: null, name: "Approve" },
        { id: "Deny", kind: null, name: "Deny" },
      ],
      title: "Allow tool: edit\nPath: src/price.tsx",
    });
    await writeAnswer(folder, {
      id: pick?.kind === "approval" ? pick.id : "missing",
      optionId: "Approve",
    });
    const [, yesNo] = await logged(folder, "approval", 2);
    expect(yesNo).toMatchObject({
      options: [
        { id: "true", kind: null, name: "Yes" },
        { id: "false", kind: null, name: "No" },
      ],
    });
    await askStop(folder, Date.now());

    await expect(run.ended).resolves.toMatchObject({ end: "stopped" });
    expect(answers).toStrictEqual([
      { action: "cancel" },
      { action: "accept", content: { value: "Approve" } },
      { action: "cancel" },
    ]);
  });
});
