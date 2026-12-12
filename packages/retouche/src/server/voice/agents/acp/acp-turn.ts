import {
  type ActiveSession,
  type ClientCapabilities,
  type ClientContext,
  type ContentBlock,
  type ElicitationCapabilities,
  methods,
  PROTOCOL_VERSION,
} from "@agentclientprotocol/sdk";
import { z } from "zod";

import type { AgentChoices, VoiceUsage } from "../../../../protocol";
import type { VoiceRunStep } from "../../../../voice/analysis-wire";
import type { AgentPrompt } from "../agent-backend";
import { lenient, tokenCount, usdAmount } from "../usage";
import { promptBlocks } from "./acp-prompt";
import {
  prepareSession,
  type SessionJob,
  type SessionSetup,
} from "./acp-session-config";
import { acpStepReader } from "./acp-steps";

export const STOP_REASONS = [
  "cancelled",
  "end_turn",
  "max_tokens",
  "max_turn_requests",
  "refusal",
] as const;

export type StopReason = (typeof STOP_REASONS)[number];

export type TurnOutcome =
  | ({ kind: "answered" } & PromptedTurn)
  | { available: string[]; kind: "unknown-mode" };

export interface TurnRequest {
  agent: ClientContext;
  mode: string | undefined;
  onSession: (sessionId: string) => void;
  onStep: (step: VoiceRunStep) => void;
  prompt: AgentPrompt;
  settings: AgentChoices;
  setup: SessionSetup<"cards">;
}

export interface OpenedSession {
  imagesInline: boolean;
  session: ActiveSession;
}

const imagePromptsSchema = z.object({
  agentCapabilities: z.object({
    promptCapabilities: z.object({ image: z.literal(true) }),
  }),
});

const promptUsageSchema = z.object({
  cachedReadTokens: tokenCount,
  inputTokens: tokenCount,
  outputTokens: tokenCount,
});

type PromptUsage = z.infer<typeof promptUsageSchema>;

const promptResponseSchema = z.object({
  stopReason: z.enum(STOP_REASONS),
  usage: lenient(promptUsageSchema),
});

const usdCostSchema = z.object({
  cost: z.object({ amount: usdAmount, currency: z.literal("USD") }),
  sessionUpdate: z.literal("usage_update"),
});

interface Streamed {
  costUsd: number | null;
  text: string;
}

async function readTurn(
  session: ActiveSession,
  onStep: (step: VoiceRunStep) => void
): Promise<Streamed> {
  const streamed: Streamed = { costUsd: null, text: "" };
  const read = acpStepReader();
  for (;;) {
    const message = await session.nextUpdate();
    if (message.kind === "stop") {
      return streamed;
    }
    const { update } = message;
    for (const step of read(update)) {
      onStep(step);
      streamed.text += step.kind === "answer" ? step.text : "";
    }
    const cost = usdCostSchema.safeParse(update);
    streamed.costUsd = cost.success ? cost.data.cost.amount : streamed.costUsd;
  }
}

function turnUsage(
  usage: PromptUsage | null,
  costUsd: number | null
): VoiceUsage | null {
  if (usage === null && costUsd === null) {
    return null;
  }
  return {
    cachedTokens: usage?.cachedReadTokens ?? null,
    costUsd,
    inputTokens: usage?.inputTokens ?? null,
    outputTokens: usage?.outputTokens ?? null,
  };
}

export interface InitializedAgent {
  imagesInline: boolean;
}

/** No file or terminal access through Retouche; forms only when the session answers them. */
function clientCapabilities(
  forms: ElicitationCapabilities | null
): ClientCapabilities {
  const capabilities: ClientCapabilities = {
    fs: { readTextFile: false, writeTextFile: false },
    terminal: false,
  };
  return forms === null
    ? capabilities
    : { ...capabilities, elicitation: forms };
}

export async function initializeAgent(
  agent: ClientContext,
  forms: ElicitationCapabilities | null
): Promise<InitializedAgent> {
  const initialized = await agent.request(methods.agent.initialize, {
    clientCapabilities: clientCapabilities(forms),
    protocolVersion: PROTOCOL_VERSION,
  });
  return { imagesInline: imagePromptsSchema.safeParse(initialized).success };
}

export async function openSession(
  agent: ClientContext,
  setup: SessionSetup<SessionJob>
): Promise<OpenedSession> {
  const { imagesInline } = await initializeAgent(agent, setup.forms);
  const session = await agent
    .buildSession({ cwd: setup.cwd, mcpServers: setup.mcpServers })
    .start();
  return { imagesInline, session };
}

export interface PromptedTurn {
  stopReason: StopReason;
  text: string;
  usage: VoiceUsage | null;
}

/** Sends one prompt and streams its steps until the agent ends the turn. */
export async function promptTurn(
  session: ActiveSession,
  blocks: ContentBlock[],
  onStep: (step: VoiceRunStep) => void
): Promise<PromptedTurn> {
  const [response, streamed] = await Promise.all([
    session.prompt(blocks),
    readTurn(session, onStep),
  ]);
  const { stopReason, usage } = promptResponseSchema.parse(response);
  return {
    stopReason,
    text: streamed.text,
    usage: turnUsage(usage, streamed.costUsd),
  };
}

export async function takeTurn(request: TurnRequest): Promise<TurnOutcome> {
  const { setup } = request;
  const { imagesInline, session } = await openSession(request.agent, setup);
  request.onSession(session.sessionId);
  const prepared = await prepareSession({
    agent: request.agent,
    choices: request.settings,
    job: setup.job,
    mode: request.mode,
    session,
  });
  if (prepared.kind === "unknown-mode") {
    return prepared;
  }
  if (prepared.model !== null) {
    request.onStep({ kind: "model", model: prepared.model });
  }
  const blocks = await promptBlocks({
    imagesInline,
    prompt: request.prompt,
    workdir: setup.cwd,
  });
  const turn = await promptTurn(session, blocks, request.onStep);
  return { kind: "answered", ...turn };
}
