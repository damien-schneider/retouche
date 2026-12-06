// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { VoiceRunStep } from "../../../../../voice/analysis-wire";
import type { AgentCli } from "../agent-cli";
import { claudeCli } from "../claude-cli";
import { codexCli } from "../codex-cli";
import { mastracodeCli } from "../mastracode-cli";
import { FEEDBACK, runCli } from "./cli-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-cli-steps-"));
const CLAUDE_STREAM = readFileSync(
  join(import.meta.dirname, "claude-stream.jsonl"),
  "utf-8"
);
const CLAUDE_ANSWER = { items: [{ title: "Hello" }] };
const FEEDBACK_TEXT = JSON.stringify(FEEDBACK);

const CLAUDE_EVENTS = [
  {
    content_block: { thinking: "", type: "thinking" },
    index: 0,
    type: "content_block_start",
  },
  {
    delta: { thinking: "The title", type: "thinking_delta" },
    index: 0,
    type: "content_block_delta",
  },
  { index: 0, type: "content_block_stop" },
  {
    delta: { text: "Looking.", type: "text_delta" },
    index: 1,
    type: "content_block_delta",
  },
  {
    content_block: { id: "toolu_1", input: {}, name: "Read", type: "tool_use" },
    index: 2,
    type: "content_block_start",
  },
  {
    delta: { partial_json: '{"file_path":', type: "input_json_delta" },
    index: 2,
    type: "content_block_delta",
  },
  {
    delta: { partial_json: '"src/app.tsx"}', type: "input_json_delta" },
    index: 2,
    type: "content_block_delta",
  },
  { index: 2, type: "content_block_stop" },
].map((event) => ({ event, session_id: "s1", type: "stream_event" }));

const SHELL_COMMAND = {
  aggregated_output: "",
  command: "bash -lc 'rg Obs'",
  id: "item_1",
  type: "command_execution",
};

const MCP_CALL = {
  arguments: { q: "title" },
  id: "item_2",
  server: "docs",
  tool: "search",
  type: "mcp_tool_call",
};

const CODEX_EVENTS = [
  { thread_id: "t1", type: "thread.started" },
  { type: "turn.started" },
  {
    item: { id: "item_0", text: "**Reading the passages**", type: "reasoning" },
    type: "item.completed",
  },
  { item: { ...SHELL_COMMAND, status: "in_progress" }, type: "item.started" },
  { item: { ...SHELL_COMMAND, status: "failed" }, type: "item.completed" },
  { item: { ...MCP_CALL, status: "in_progress" }, type: "item.started" },
  { item: { ...MCP_CALL, status: "completed" }, type: "item.completed" },
  {
    item: { id: "item_3", query: "type scale", type: "web_search" },
    type: "item.completed",
  },
  {
    item: {
      changes: [{ kind: "update", path: "src/app.tsx" }],
      id: "item_4",
      status: "completed",
      type: "file_change",
    },
    type: "item.completed",
  },
  {
    item: { id: "item_5", text: FEEDBACK_TEXT, type: "agent_message" },
    type: "item.completed",
  },
  {
    type: "turn.completed",
    usage: { cached_input_tokens: 0, input_tokens: 10, output_tokens: 5 },
  },
];

const MASTRA_EVENTS = [
  { count: 0, type: "follow_up_queued" },
  { modeId: "fast", previousModeId: "build", type: "mode_changed" },
  { modelId: "anthropic/claude-sonnet-5-5", type: "model_changed" },
  { type: "agent_start" },
  {
    event: { delta: "The title", index: 0, type: "reasoning-delta" },
    id: "msg_1",
    type: "message_update",
  },
  {
    args: { path: "src/app.tsx" },
    toolCallId: "call_1",
    toolName: "view",
    type: "tool_start",
  },
  { isError: true, result: "denied", toolCallId: "call_1", type: "tool_end" },
  {
    event: { delta: FEEDBACK_TEXT.slice(0, 10), type: "text-delta" },
    id: "msg_1",
    type: "message_update",
  },
  {
    event: { delta: FEEDBACK_TEXT.slice(10), type: "text-delta" },
    id: "msg_1",
    type: "message_update",
  },
  { reason: "complete", type: "agent_end" },
  { status: "completed", text: FEEDBACK_TEXT, type: "result" },
];

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function stepsOf(cli: AgentCli, values: unknown[]): VoiceRunStep[] {
  const read = cli.stepReader();
  return values.flatMap((value) => read(JSON.stringify(value)));
}

function answered(steps: VoiceRunStep[]): string {
  return steps
    .map((step) => (step.kind === "answer" ? step.text : ""))
    .join("");
}

function toolStates(steps: VoiceRunStep[]): string[][] {
  return steps.flatMap((step) =>
    step.kind === "tool" ? [[step.id, step.state]] : []
  );
}

function actsOf(steps: VoiceRunStep[]): string[][] {
  return steps.flatMap((step) =>
    step.kind === "tool" ? [[step.id, step.act]] : []
  );
}

function titles(steps: VoiceRunStep[]): string[] {
  return steps.flatMap((step) => (step.kind === "tool" ? [step.title] : []));
}

describe("a Claude Code run as it happens", () => {
  it("names its model first, then streams the feedback it writes", () => {
    const read = claudeCli.stepReader();
    const steps = CLAUDE_STREAM.split("\n").flatMap((line) => read(line));

    expect(steps[0]).toStrictEqual({
      kind: "model",
      model: "claude-sonnet-5-5",
    });
    expect(steps.slice(1).every((step) => step.kind === "answer")).toBeTruthy();
    expect(JSON.parse(answered(steps))).toStrictEqual(CLAUDE_ANSWER);
  });

  it("shows its thinking, its words and each tool from start to finish", () => {
    const steps = stepsOf(claudeCli, CLAUDE_EVENTS);

    expect(steps.slice(0, 2)).toStrictEqual([
      { kind: "thinking", text: "The title" },
      { kind: "answer", text: "Looking." },
    ]);
    expect(toolStates(steps)).toStrictEqual([
      ["toolu_1", "running"],
      ["toolu_1", "done"],
    ]);
    expect(titles(steps).at(-1)).toContain("src/app.tsx");
  });

  it("tells what each tool does", () => {
    const steps = stepsOf(claudeCli, CLAUDE_EVENTS);

    expect(actsOf(steps)).toStrictEqual([
      ["toolu_1", "read"],
      ["toolu_1", "read"],
    ]);
  });

  it("reports its steps while still running, then its answer and tokens", async () => {
    const { reply, spawned, steps } = await runCli(sandbox, {
      cli: claudeCli,
      holdsUntilStep: true,
      stdout: CLAUDE_STREAM,
    });

    expect(spawned.released).toBeTruthy();
    expect(steps[0]?.kind).toBe("model");
    expect(reply).toMatchObject({
      ok: true,
      output: CLAUDE_ANSWER,
      usage: { inputTokens: 1102, outputTokens: 62 },
    });
  });
});

describe("a Codex run as it happens", () => {
  it("shows its reasoning, each tool's outcome and the feedback, in order", () => {
    const steps = stepsOf(codexCli, CODEX_EVENTS);

    expect(steps.at(0)?.kind).toBe("thinking");
    expect(toolStates(steps)).toStrictEqual([
      ["item_1", "running"],
      ["item_1", "failed"],
      ["item_2", "running"],
      ["item_2", "done"],
      ["item_3", "done"],
      ["item_4", "done"],
    ]);
    expect(titles(steps).at(0)).toContain("rg Obs");
    expect(steps.at(-1)).toStrictEqual({ kind: "answer", text: FEEDBACK_TEXT });
  });

  it("tells a search command from a web search and an edit", () => {
    const steps = stepsOf(codexCli, CODEX_EVENTS);

    expect(actsOf(steps)).toStrictEqual([
      ["item_1", "search"],
      ["item_1", "search"],
      ["item_2", "search"],
      ["item_2", "search"],
      ["item_3", "fetch"],
      ["item_4", "edit"],
    ]);
  });

  it("streams a message it updates as only what each update adds", () => {
    const steps = stepsOf(
      codexCli,
      [0, 9, 20, FEEDBACK_TEXT.length].map((upTo, index) => ({
        item: {
          id: "item_0",
          text: FEEDBACK_TEXT.slice(0, upTo),
          type: "agent_message",
        },
        type: index === 0 ? "item.started" : "item.updated",
      }))
    );

    expect(steps).toHaveLength(3);
    expect(answered(steps)).toBe(FEEDBACK_TEXT);
  });
});

describe("a Mastra Code run as it happens", () => {
  it("names its model, then shows its thinking, its tools and the feedback", () => {
    const steps = stepsOf(mastracodeCli, MASTRA_EVENTS);

    expect(steps.slice(0, 2)).toStrictEqual([
      { kind: "model", model: "anthropic/claude-sonnet-5-5" },
      { kind: "thinking", text: "The title" },
    ]);
    expect(toolStates(steps)).toStrictEqual([
      ["call_1", "running"],
      ["call_1", "failed"],
    ]);
    expect(
      titles(steps).every((title) => title.includes("src/app.tsx"))
    ).toBeTruthy();
    expect(answered(steps)).toBe(FEEDBACK_TEXT);
  });

  it("tells what each tool does", () => {
    const steps = stepsOf(mastracodeCli, MASTRA_EVENTS);

    expect(actsOf(steps)).toStrictEqual([
      ["call_1", "read"],
      ["call_1", "read"],
    ]);
  });

  it("streams its events as JSON lines", async () => {
    const { spawned } = await runCli(sandbox, {
      cli: mastracodeCli,
      stdout: JSON.stringify({
        status: "completed",
        text: "{}",
        type: "result",
      }),
    });

    expect(spawned.args[spawned.args.indexOf("--output") + 1]).toBe("jsonl");
  });
});
