// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { claudeCli } from "../claude-cli";
import { codexCli } from "../codex-cli";
import { mastracodeCli } from "../mastracode-cli";
import { FEEDBACK, runCli } from "./cli-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-cli-usage-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

interface ClaudeUsage {
  total_cost_usd: number | string;
  usage: Record<string, number | string>;
}

interface CodexTurn {
  type: "turn.completed";
  usage: Record<string, number>;
}

function lines(...events: unknown[]): string {
  return events.map((event) => JSON.stringify(event)).join("\n");
}

function claudeResult(fields: ClaudeUsage): string {
  return lines(
    { session_id: "s1", subtype: "init", type: "system" },
    {
      duration_ms: 4200,
      is_error: false,
      num_turns: 1,
      result: "",
      session_id: "s1",
      structured_output: FEEDBACK,
      subtype: "success",
      type: "result",
      ...fields,
    }
  );
}

describe("the tokens Claude Code reports for a run", () => {
  it("count cache reads and writes as input, with the run's cost", async () => {
    const { reply } = await runCli(sandbox, {
      cli: claudeCli,
      stdout: claudeResult({
        total_cost_usd: 0.0215,
        usage: {
          cache_creation_input_tokens: 1500,
          cache_read_input_tokens: 9000,
          input_tokens: 12,
          output_tokens: 640,
          service_tier: "standard",
        },
      }),
    });

    expect(reply).toStrictEqual({
      ok: true,
      output: FEEDBACK,
      usage: {
        cachedTokens: 9000,
        costUsd: 0.0215,
        inputTokens: 10_512,
        outputTokens: 640,
      },
    });
  });

  it("leave a garbled count unknown without failing the run", async () => {
    const { reply } = await runCli(sandbox, {
      cli: claudeCli,
      stdout: claudeResult({
        total_cost_usd: "cheap",
        usage: { input_tokens: "many", output_tokens: 640 },
      }),
    });

    expect(reply).toStrictEqual({
      ok: true,
      output: FEEDBACK,
      usage: {
        cachedTokens: null,
        costUsd: null,
        inputTokens: null,
        outputTokens: 640,
      },
    });
  });
});

function codexTurn(input: number, cached: number, output: number): CodexTurn {
  return {
    type: "turn.completed",
    usage: {
      cached_input_tokens: cached,
      input_tokens: input,
      output_tokens: output,
    },
  };
}

describe("the tokens Codex reports for a run", () => {
  it("add up every turn it took", async () => {
    const { reply } = await runCli(sandbox, {
      cli: codexCli,
      stdout: lines(
        { thread_id: "t1", type: "thread.started" },
        { type: "turn.started" },
        codexTurn(3000, 2000, 120),
        {
          item: {
            id: "item_1",
            text: JSON.stringify(FEEDBACK),
            type: "agent_message",
          },
          type: "item.completed",
        },
        codexTurn(500, 400, 80)
      ),
    });

    expect(reply.usage).toStrictEqual({
      cachedTokens: 2400,
      costUsd: null,
      inputTokens: 3500,
      outputTokens: 200,
    });
  });
});

describe("the tokens Mastra Code reports for a run", () => {
  it("come from its final answer, without cache or cost", async () => {
    const { reply } = await runCli(sandbox, {
      cli: mastracodeCli,
      stdout: JSON.stringify({
        exitCode: 0,
        finishReason: "stop",
        status: "completed",
        text: JSON.stringify(FEEDBACK),
        toolCalls: [],
        toolResults: [],
        type: "result",
        usage: { inputTokens: 2100, outputTokens: 310, totalTokens: 2410 },
      }),
    });

    expect(reply).toStrictEqual({
      ok: true,
      output: FEEDBACK,
      usage: {
        cachedTokens: null,
        costUsd: null,
        inputTokens: 2100,
        outputTokens: 310,
      },
    });
  });

  it("are unknown when it reports none", async () => {
    const { reply } = await runCli(sandbox, {
      cli: mastracodeCli,
      stdout: JSON.stringify({
        status: "completed",
        text: "{}",
        type: "result",
      }),
    });

    expect(reply.usage).toBeNull();
  });
});
