// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { AgentCli } from "../agent-cli";
import { claudeCli } from "../claude-cli";
import { codexCli } from "../codex-cli";
import { mastracodeCli } from "../mastracode-cli";
import { FEEDBACK, runCli } from "./cli-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-cli-failures-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

async function replyTo(cli: AgentCli, ...events: unknown[]) {
  const stdout = events.map((event) => JSON.stringify(event)).join("\n");
  const { reply } = await runCli(sandbox, { cli, stdout });
  return reply;
}

function codexMessage(text: string) {
  return {
    item: { id: "item_0", text, type: "agent_message" },
    type: "item.completed",
  };
}

describe("the reason a coding agent gives for failing", () => {
  it("is what Claude Code lists, over the name of the failure", async () => {
    const reply = await replyTo(claudeCli, {
      errors: ["The model is overloaded."],
      is_error: true,
      subtype: "error_during_execution",
      type: "result",
    });

    expect(reply).toMatchObject({
      error: "Agent failed: The model is overloaded.",
      ok: false,
    });
  });

  it("is why Codex's turn failed, even after it said something", async () => {
    const reply = await replyTo(
      codexCli,
      codexMessage("I'll read the passages first."),
      {
        error: { message: "You've hit your usage limit." },
        type: "turn.failed",
      }
    );

    expect(reply).toMatchObject({
      error: "Agent failed: You've hit your usage limit.",
      ok: false,
    });
  });

  it("is told whole when it spans several lines", async () => {
    const reply = await replyTo(codexCli, {
      error: { message: '{\n  "message": "Unknown model"\n}' },
      type: "turn.failed",
    });

    expect(reply).toMatchObject({
      error: 'Agent failed: { "message": "Unknown model" }',
    });
  });
});

describe("an answer written as text", () => {
  it("is found after a sentence with braces of its own", async () => {
    const reply = await replyTo(mastracodeCli, {
      status: "completed",
      text: `The {title} prop is what you meant. ${JSON.stringify(FEEDBACK)}`,
      type: "result",
    });

    expect(reply).toMatchObject({ ok: true, output: FEEDBACK });
  });
});
