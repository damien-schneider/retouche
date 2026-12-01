import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { z } from "zod";

import type { VoiceUsage } from "../../../protocol";
import type { VoiceRunStep } from "../../../voice/analysis-wire";
import type { RouteEnv } from "../../options";
import {
  type AgentPrompt,
  type ChosenSettings,
  unreadableAnswer,
} from "./agent-backend";
import type { RegisteredAgent } from "./agent-registry";

export interface AgentCall<T> {
  agent: RegisteredAgent;
  env: RouteEnv;
  onStep: (step: VoiceRunStep) => void;
  output: z.ZodType<T>;
  prompt: AgentPrompt;
  settings: ChosenSettings;
  signal: AbortSignal;
}

export type AgentOutcome<T> =
  | { ok: true; usage: VoiceUsage | null; value: T }
  | { error: string; ok: false; usage: VoiceUsage | null };

export async function runAgent<T>(
  call: AgentCall<T>
): Promise<AgentOutcome<T>> {
  const workdir = await mkdtemp(join(tmpdir(), "retouche-voice-"));
  try {
    const reply = await call.agent.backend.run({
      env: call.env,
      onStep: call.onStep,
      prompt: call.prompt,
      settings: call.settings,
      signal: call.signal,
      workdir,
    });
    if (!reply.ok) {
      return reply;
    }
    const parsed = call.output.safeParse(reply.output);
    const { usage } = reply;
    return parsed.success
      ? { ok: true, usage, value: parsed.data }
      : { error: unreadableAnswer(call.agent.agent.name), ok: false, usage };
  } finally {
    await rm(workdir, { force: true, recursive: true });
  }
}
