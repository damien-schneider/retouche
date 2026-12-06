import { randomUUID } from "node:crypto";

import { z } from "zod";

import type { VoiceUsage } from "../../../../protocol";
import type { ToolAct, VoiceRunStep } from "../../../../voice/analysis-wire";
import type { AgentPrompt } from "../agent-backend";
import { jsonAnswer, jsonAnswerInstruction } from "../text-answer";
import { lenient, tokenCount } from "../usage";
import { copiedImagesInstruction, copyImagesInto } from "../workdir-images";
import {
  type AgentCli,
  type AgentReply,
  choiceArgs,
  jsonLines,
  parseLine,
  type StepReader,
  textSteps,
  toolInputSchema,
  toolTitle,
} from "./agent-cli";
import {
  MASTRACODE_MODE,
  mastracodeSettings,
} from "./settings/mastracode-settings";
import { namedAct } from "./tool-acts";

const usageSchema = z.object({
  inputTokens: tokenCount,
  outputTokens: tokenCount,
});

const resultSchema = z.object({
  error: z.object({ message: z.string() }).nullish(),
  status: z.string(),
  text: z.string().nullish(),
  type: z.literal("result"),
  usage: lenient(usageSchema),
});

const toolCallId = z.string().min(1);

const eventSchema = z.discriminatedUnion("type", [
  z.object({ modelId: z.string().min(1), type: z.literal("model_changed") }),
  z.object({
    event: z.object({
      delta: z.string(),
      type: z.enum(["reasoning-delta", "text-delta"]),
    }),
    type: z.literal("message_update"),
  }),
  z.object({
    args: z.unknown(),
    title: z.string().min(1).optional(),
    toolCallId,
    toolName: z.string(),
    type: z.literal("tool_start"),
  }),
  z.object({
    denied: z.boolean().optional(),
    isError: z.boolean(),
    toolCallId,
    type: z.literal("tool_end"),
  }),
]);

type MastraEvent = z.infer<typeof eventSchema>;

const DELTA_KINDS = {
  "reasoning-delta": "thinking",
  "text-delta": "answer",
} as const;

type MastraUsage = z.infer<typeof usageSchema>;

function voiceUsage(usage: MastraUsage | null): VoiceUsage | null {
  return (
    usage && {
      cachedTokens: null,
      costUsd: null,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    }
  );
}

function read(stdout: string): AgentReply {
  const result = jsonLines(stdout)
    .map((line) => resultSchema.safeParse(line))
    .findLast((parsed) => parsed.success)?.data;
  if (!result) {
    return { error: null, ok: false, usage: null };
  }
  const usage = voiceUsage(result.usage);
  if (result.status !== "completed") {
    return { error: result.error?.message ?? result.status, ok: false, usage };
  }
  return jsonAnswer(result.text ?? "", usage);
}

interface StartedTool {
  act: ToolAct;
  title: string;
}

function eventSteps(
  tools: Map<string, StartedTool>,
  event: MastraEvent
): VoiceRunStep[] {
  if (event.type === "model_changed") {
    return [{ kind: "model", model: event.modelId }];
  }
  if (event.type === "message_update") {
    return textSteps(DELTA_KINDS[event.event.type], event.event.delta);
  }
  const id = event.toolCallId;
  if (event.type === "tool_start") {
    const input = toolInputSchema.safeParse(event.args).data ?? {};
    const title = event.title ?? toolTitle(event.toolName, input);
    const act = namedAct(event.toolName, input.command);
    tools.set(id, { act, title });
    return [{ act, id, kind: "tool", state: "running", title }];
  }
  const tool = tools.get(id);
  const failed = event.isError || event.denied === true;
  return tool === undefined
    ? []
    : [{ ...tool, id, kind: "tool", state: failed ? "failed" : "done" }];
}

function mastracodeSteps(): StepReader {
  const tools = new Map<string, StartedTool>();
  return (line) => {
    const event = parseLine(line, eventSchema);
    return event ? eventSteps(tools, event) : [];
  };
}

function instructions(prompt: AgentPrompt): string {
  return [
    copiedImagesInstruction(prompt.images.length),
    jsonAnswerInstruction(prompt.schemaJson),
  ]
    .filter((part) => part !== null)
    .join("\n\n");
}

export const mastracodeCli: AgentCli = {
  defaults: { thought_level: "low" },
  prepare: async (prompt, workdir, choices) => {
    await copyImagesInto(workdir, prompt.images);
    return {
      args: [
        "--prompt",
        "-",
        "--output",
        "jsonl",
        "--mode",
        MASTRACODE_MODE,
        "--permission-mode",
        "deny",
        ...choiceArgs(choices, {
          model: (model) => ["--model", model],
          thought_level: (level) => ["--thinking-level", level],
        }),
        "--resource-id",
        `retouche-voice-${randomUUID()}`,
        "--title",
        "Retouche voice session",
      ],
      env: {
        MASTRACODE_DISABLE_MCP: "1",
        TEMP: workdir,
        TMP: workdir,
        TMPDIR: workdir,
      },
      stdin: `${prompt.system}\n\n${prompt.material}\n\n${instructions(prompt)}`,
    };
  },
  read,
  settings: mastracodeSettings,
  signIn: null,
  stepReader: mastracodeSteps,
};
