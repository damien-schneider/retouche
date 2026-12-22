import { readFile } from "node:fs/promises";

import { z } from "zod";

import type { VoiceUsage } from "../../../../protocol";
import type { VoiceRunStep } from "../../../../voice/analysis-wire";
import type { AgentPrompt } from "../agent-backend";
import { addTokens, lenient, tokenCount, usdAmount } from "../usage";
import {
  type AgentCli,
  type AgentReply,
  choiceArgs,
  jsonLines,
  parseJson,
  parseLine,
  type StepReader,
  textSteps,
  toolInputSchema,
  toolTitle,
} from "./agent-cli";
import { claudeSettings } from "./settings/claude-settings";
import { namedAct } from "./tool-acts";

const STRUCTURED_OUTPUT = "StructuredOutput";

const initSchema = z.object({
  model: z.string().min(1),
  subtype: z.literal("init"),
  type: z.literal("system"),
});

const deltaSchema = z.discriminatedUnion("type", [
  z.object({ thinking: z.string(), type: z.literal("thinking_delta") }),
  z.object({ text: z.string(), type: z.literal("text_delta") }),
  z.object({ partial_json: z.string(), type: z.literal("input_json_delta") }),
]);

const streamEventSchema = z.object({
  event: z.discriminatedUnion("type", [
    z.object({
      content_block: z.object({
        id: z.string().min(1),
        name: z.string(),
        type: z.literal("tool_use"),
      }),
      index: z.number(),
      type: z.literal("content_block_start"),
    }),
    z.object({
      delta: deltaSchema,
      index: z.number(),
      type: z.literal("content_block_delta"),
    }),
    z.object({ index: z.number(), type: z.literal("content_block_stop") }),
  ]),
  type: z.literal("stream_event"),
});

const lineSchema = z.discriminatedUnion("type", [
  initSchema,
  streamEventSchema,
]);

type StreamEvent = z.infer<typeof streamEventSchema>["event"];

interface ToolBlock {
  id: string;
  input: string;
  name: string;
}

function deltaSteps(
  tool: ToolBlock | undefined,
  delta: z.infer<typeof deltaSchema>
): VoiceRunStep[] {
  if (delta.type === "thinking_delta") {
    return textSteps("thinking", delta.thinking);
  }
  if (delta.type === "text_delta") {
    return textSteps("answer", delta.text);
  }
  if (tool?.name === STRUCTURED_OUTPUT) {
    return textSteps("answer", delta.partial_json);
  }
  if (tool !== undefined) {
    tool.input += delta.partial_json;
  }
  return [];
}

function eventSteps(
  tools: Map<number, ToolBlock>,
  event: StreamEvent
): VoiceRunStep[] {
  if (event.type === "content_block_start") {
    const { id, name } = event.content_block;
    tools.set(event.index, { id, input: "", name });
    return name === STRUCTURED_OUTPUT
      ? []
      : [
          {
            act: namedAct(name),
            id,
            kind: "tool",
            state: "running",
            title: name,
          },
        ];
  }
  const tool = tools.get(event.index);
  if (event.type === "content_block_delta") {
    return deltaSteps(tool, event.delta);
  }
  tools.delete(event.index);
  if (tool === undefined || tool.name === STRUCTURED_OUTPUT) {
    return [];
  }
  const input = parseLine(tool.input, toolInputSchema) ?? {};
  const title = toolTitle(tool.name, input);
  const act = namedAct(tool.name, input.command);
  return [{ act, id: tool.id, kind: "tool", state: "done", title }];
}

function claudeSteps(): StepReader {
  const tools = new Map<number, ToolBlock>();
  return (line) => {
    const parsed = parseLine(line, lineSchema);
    if (parsed?.type === "system") {
      return [{ kind: "model", model: parsed.model }];
    }
    return parsed ? eventSteps(tools, parsed.event) : [];
  };
}

const usageSchema = z.object({
  cache_creation_input_tokens: tokenCount,
  cache_read_input_tokens: tokenCount,
  input_tokens: tokenCount,
  output_tokens: tokenCount,
});

const resultSchema = z.object({
  errors: lenient(z.array(z.string())),
  is_error: z.boolean(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  subtype: z.string().optional(),
  total_cost_usd: usdAmount,
  type: z.literal("result"),
  usage: lenient(usageSchema),
});

type ClaudeResult = z.infer<typeof resultSchema>;

function resultUsage({
  total_cost_usd: costUsd,
  usage,
}: ClaudeResult): VoiceUsage | null {
  if (usage === null) {
    return null;
  }
  return {
    cachedTokens: usage.cache_read_input_tokens,
    costUsd,
    inputTokens: addTokens(
      usage.input_tokens,
      usage.cache_read_input_tokens,
      usage.cache_creation_input_tokens
    ),
    outputTokens: usage.output_tokens,
  };
}

async function userMessage(prompt: AgentPrompt): Promise<string> {
  const images = await Promise.all(
    prompt.images.map(async (image) => ({
      source: {
        data: await readFile(image.path, "base64"),
        media_type: image.mediaType,
        type: "base64",
      },
      type: "image",
    }))
  );
  return `${JSON.stringify({
    message: {
      content: [{ text: prompt.material, type: "text" }, ...images],
      role: "user",
    },
    type: "user",
  })}\n`;
}

function errorOf({ errors, result, subtype }: ClaudeResult): string | null {
  const reasons = [result, errors?.join(" "), subtype];
  return reasons.find((reason) => (reason ?? "").trim() !== "") ?? null;
}

function read(stdout: string): AgentReply {
  const result = jsonLines(stdout)
    .map((line) => resultSchema.safeParse(line))
    .findLast((parsed) => parsed.success)?.data;
  if (!result) {
    return { error: null, ok: false, usage: null };
  }
  const usage = resultUsage(result);
  if (result.is_error) {
    return { error: errorOf(result), ok: false, usage };
  }
  if (result.structured_output !== undefined) {
    return { ok: true, output: result.structured_output, usage };
  }
  return parseJson(result.result ?? "", usage);
}

export const claudeCli: AgentCli = {
  defaults: { model: "sonnet", thought_level: "low" },
  prepare: async (prompt, _workdir, choices) => ({
    args: [
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--json-schema",
      prompt.schemaJson,
      "--tools",
      "",
      ...choiceArgs(choices, {
        model: (model) => ["--model", model],
        thought_level: (effort) => ["--effort", effort],
      }),
      "--no-session-persistence",
      "--setting-sources",
      "",
      "--strict-mcp-config",
      "--disable-slash-commands",
      "--system-prompt",
      prompt.system,
    ],
    stdin: await userMessage(prompt),
  }),
  read,
  settings: claudeSettings,
  signIn: { args: ["auth", "status"], keyEnv: null },
  stepReader: claudeSteps,
};
