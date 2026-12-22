import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { VoiceUsage } from "../../../../protocol";
import type {
  RunToolState,
  ToolAct,
  VoiceRunStep,
} from "../../../../voice/analysis-wire";
import { addTokens, tokenCount } from "../usage";
import { copyImagesInto } from "../workdir-images";
import {
  type AgentCli,
  type AgentReply,
  choiceArgs,
  jsonLines,
  parseJson,
  parseLine,
  shortTitle,
  type StepReader,
  textSteps,
} from "./agent-cli";
import { codexSettings } from "./settings/codex-settings";
import { commandAct, namedAct } from "./tool-acts";

const CONFIG = [
  "features.shell_tool=false",
  "features.view_image=false",
  "features.multi_agent=false",
  "features.apps=false",
  'web_search="disabled"',
];

const itemId = z.string().min(1);

const ITEM_STATUSES = [
  "completed",
  "declined",
  "failed",
  "in_progress",
] as const;

const itemStatus = z.enum(ITEM_STATUSES).optional();

const toolItemSchema = z.discriminatedUnion("type", [
  z.object({
    command: z.string(),
    id: itemId,
    status: itemStatus,
    type: z.literal("command_execution"),
  }),
  z.object({
    changes: z.array(z.object({ path: z.string() })),
    id: itemId,
    status: itemStatus,
    type: z.literal("file_change"),
  }),
  z.object({
    id: itemId,
    server: z.string(),
    status: itemStatus,
    tool: z.string(),
    type: z.literal("mcp_tool_call"),
  }),
  z.object({
    id: itemId,
    query: z.string(),
    status: itemStatus,
    type: z.literal("web_search"),
  }),
]);

type ToolItem = z.infer<typeof toolItemSchema>;

const textItemSchema = z.object({
  id: itemId,
  text: z.string(),
  type: z.enum(["agent_message", "reasoning"]),
});

const itemEventSchema = z.object({
  item: z.union([textItemSchema, toolItemSchema]),
  type: z.enum(["item.started", "item.updated", "item.completed"]),
});

type ItemEvent = z.infer<typeof itemEventSchema>;

const TEXT_KINDS = { agent_message: "answer", reasoning: "thinking" } as const;

const STATUS_STATES = {
  completed: "done",
  declined: "failed",
  failed: "failed",
  in_progress: "running",
} as const satisfies Record<(typeof ITEM_STATUSES)[number], RunToolState>;

const SHELL_WRAPPER = /^\S*sh -lc\s+(?<quote>['"]?)(?<inner>[\s\S]*)\k<quote>$/;

function toolState(event: ItemEvent["type"], item: ToolItem): RunToolState {
  if (item.status !== undefined) {
    return STATUS_STATES[item.status];
  }
  return event === "item.completed" ? "done" : "running";
}

function shellCommand(command: string): string {
  return SHELL_WRAPPER.exec(command)?.groups?.inner ?? command;
}

function toolAct(item: ToolItem): ToolAct {
  if (item.type === "command_execution") {
    return commandAct(shellCommand(item.command));
  }
  if (item.type === "file_change") {
    return "edit";
  }
  return item.type === "mcp_tool_call" ? namedAct(item.tool) : "fetch";
}

function toolItemTitle(item: ToolItem): string {
  if (item.type === "command_execution") {
    return shortTitle(shellCommand(item.command));
  }
  if (item.type === "file_change") {
    return shortTitle(
      `Edit ${item.changes.map(({ path }) => path).join(", ")}`
    );
  }
  if (item.type === "mcp_tool_call") {
    return shortTitle(`${item.server}: ${item.tool}`);
  }
  return shortTitle(`Search ${item.query}`);
}

function codexSteps(): StepReader {
  const sent = new Map<string, string>();
  return (line) => {
    const parsed = parseLine(line, itemEventSchema);
    if (parsed === null) {
      return [];
    }
    const { item, type } = parsed;
    if ("text" in item) {
      const before = sent.get(item.id) ?? "";
      sent.set(item.id, item.text);
      const delta = item.text.startsWith(before)
        ? item.text.slice(before.length)
        : item.text;
      return textSteps(TEXT_KINDS[item.type], delta);
    }
    const step: VoiceRunStep = {
      act: toolAct(item),
      id: item.id,
      kind: "tool",
      state: toolState(type, item),
      title: toolItemTitle(item),
    };
    return [step];
  };
}

const eventSchema = z.union([
  z.object({
    item: z.object({ text: z.string(), type: z.literal("agent_message") }),
    type: z.literal("item.completed"),
  }),
  z.object({ message: z.string(), type: z.literal("error") }),
  z.object({
    error: z.object({ message: z.string() }),
    type: z.literal("turn.failed"),
  }),
]);

type CodexEvent = z.infer<typeof eventSchema>;

const turnUsageSchema = z.object({
  type: z.literal("turn.completed"),
  usage: z.object({
    cached_input_tokens: tokenCount,
    input_tokens: tokenCount,
    output_tokens: tokenCount,
  }),
});

type TurnUsage = z.infer<typeof turnUsageSchema>["usage"];

function sumUsage(turns: TurnUsage[]): VoiceUsage | null {
  if (turns.length === 0) {
    return null;
  }
  return {
    cachedTokens: addTokens(...turns.map((turn) => turn.cached_input_tokens)),
    costUsd: null,
    inputTokens: addTokens(...turns.map((turn) => turn.input_tokens)),
    outputTokens: addTokens(...turns.map((turn) => turn.output_tokens)),
  };
}

function eventError(event: CodexEvent): string | null {
  if (event.type === "error") {
    return event.message;
  }
  return event.type === "turn.failed" ? event.error.message : null;
}

function read(stdout: string): AgentReply {
  const lines = jsonLines(stdout);
  const usage = sumUsage(
    lines.flatMap((line) => {
      const turn = turnUsageSchema.safeParse(line);
      return turn.success ? [turn.data.usage] : [];
    })
  );
  const events = lines.flatMap((line) => {
    const parsed = eventSchema.safeParse(line);
    return parsed.success ? [parsed.data] : [];
  });
  const answeredAt = events.findLastIndex(
    ({ type }) => type === "item.completed"
  );
  const answer = events[answeredAt];
  if (answer?.type === "item.completed") {
    const reply = parseJson(answer.item.text, usage);
    if (reply.ok) {
      return reply;
    }
  }
  // Codex also says what it is about to do, then can fail before answering.
  const error = events
    .slice(answeredAt + 1)
    .map(eventError)
    .findLast((message) => message !== null);
  return { error: error ?? null, ok: false, usage };
}

export const codexCli: AgentCli = {
  defaults: { thought_level: "low" },
  prepare: async (prompt, workdir, choices) => {
    const schemaFile = join(workdir, "feedback.schema.json");
    await writeFile(schemaFile, prompt.schemaJson);
    const imageFiles = await copyImagesInto(workdir, prompt.images);
    return {
      args: [
        "exec",
        "--skip-git-repo-check",
        "--ephemeral",
        "--ignore-user-config",
        "--sandbox",
        "read-only",
        "--output-schema",
        schemaFile,
        "--json",
        ...CONFIG.flatMap((setting) => ["-c", setting]),
        ...choiceArgs(choices, {
          model: (model) => ["-m", model],
          thought_level: (effort) => [
            "-c",
            `model_reasoning_effort=${JSON.stringify(effort)}`,
          ],
        }),
        ...imageFiles.map((file) => `--image=${file}`),
        "-C",
        workdir,
        "-",
      ],
      stdin: `${prompt.system}\n\n${prompt.material}`,
    };
  },
  read,
  settings: codexSettings,
  signIn: { args: ["login", "status"], keyEnv: "CODEX_API_KEY" },
  stepReader: codexSteps,
};
