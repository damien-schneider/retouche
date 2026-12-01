import { z } from "zod";

import { voiceIdSchema, voiceSessionSchema } from "../protocol";

export const RUN_TOOL_STATES = ["running", "done", "failed"] as const;

export type RunToolState = (typeof RUN_TOOL_STATES)[number];

export const voiceRunStepSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("model"), model: z.string().min(1) }),
  z.object({ kind: z.literal("thinking"), text: z.string() }),
  z.object({ kind: z.literal("answer"), text: z.string() }),
  z.object({
    id: z.string().min(1),
    kind: z.literal("tool"),
    state: z.enum(RUN_TOOL_STATES),
    title: z.string(),
  }),
]);

export type VoiceRunStep = z.infer<typeof voiceRunStepSchema>;

export const voiceAnalysisLineSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("step"), step: voiceRunStepSchema }),
  z.object({ kind: z.literal("done"), session: voiceSessionSchema }),
  z.object({
    error: z.string(),
    kind: z.literal("failed"),
    status: z.number().int(),
  }),
]);

export type VoiceAnalysisLine = z.infer<typeof voiceAnalysisLineSchema>;

export const AGENT_SETTING_CATEGORIES = [
  "model",
  "thought_level",
  "speed",
] as const;

export type AgentSettingCategory = (typeof AGENT_SETTING_CATEGORIES)[number];

const agentSettingSchema = z.object({
  category: z.enum(AGENT_SETTING_CATEGORIES),
  id: z.string().min(1),
  name: z.string().min(1),
  options: z
    .array(
      z.object({
        description: z.string().nullable(),
        name: z.string().min(1),
        value: z.string().min(1),
      })
    )
    .min(1),
  value: z.string(),
});

export type AgentSetting = z.infer<typeof agentSettingSchema>;

export const agentSettingsSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("ready"),
    settings: z.array(agentSettingSchema),
  }),
  z.object({ kind: z.literal("signed-out"), message: z.string().min(1) }),
  z.object({ error: z.string().min(1), kind: z.literal("failed") }),
]);

export type AgentSettings = z.infer<typeof agentSettingsSchema>;

export const agentSettingsQuerySchema = z.object({ agent: voiceIdSchema });
