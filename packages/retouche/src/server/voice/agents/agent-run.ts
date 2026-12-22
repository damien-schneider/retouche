import type { z } from "zod";

import type { AgentChoices, VoiceUsage } from "../../../protocol";
import type { VoiceRunStep } from "../../../voice/analysis-wire";
import type { RouteEnv } from "../../options";
import { type AgentPrompt, unreadableAnswer } from "./agent-backend";
import type { RegisteredAgent } from "./agent-registry";
import { inTempFolder } from "./launch/temp-folder";

interface AgentCall<T> {
  agent: RegisteredAgent;
  env: RouteEnv;
  onStep: (step: VoiceRunStep) => void;
  output: z.ZodType<T>;
  prompt: AgentPrompt;
  settings: AgentChoices;
  signal: AbortSignal;
}

type AgentOutcome<T> =
  | { ok: true; usage: VoiceUsage | null; value: T }
  | { error: string; ok: false; usage: VoiceUsage | null };

export async function runAgent<T>(
  call: AgentCall<T>
): Promise<AgentOutcome<T>> {
  return await inTempFolder("retouche-voice-", async (workdir) => {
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
  });
}
