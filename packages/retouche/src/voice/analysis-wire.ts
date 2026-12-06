import { z } from "zod";

import {
  AGENT_SETTING_CATEGORIES,
  type AgentChoices,
  voiceIdSchema,
  voiceSessionSchema,
} from "../protocol";

export const RUN_TOOL_STATES = ["running", "done", "failed"] as const;

export type RunToolState = (typeof RUN_TOOL_STATES)[number];

export const TOOL_ACTS = [
  "read",
  "search",
  "run",
  "edit",
  "fetch",
  "think",
  "other",
] as const;

export type ToolAct = (typeof TOOL_ACTS)[number];

export const voiceRunStepSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("model"), model: z.string().min(1) }),
  z.object({ kind: z.literal("thinking"), text: z.string() }),
  z.object({ kind: z.literal("answer"), text: z.string() }),
  z.object({
    act: z.enum(TOOL_ACTS),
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

const agentSettingOptionSchema = z.object({
  description: z.string().nullable(),
  name: z.string().min(1),
  value: z.string().min(1),
});

export type AgentSettingOption = z.infer<typeof agentSettingOptionSchema>;

const agentSettingSchema = z.object({
  category: z.enum(AGENT_SETTING_CATEGORIES),
  id: z.string().min(1),
  name: z.string().min(1),
  options: z.array(agentSettingOptionSchema).min(1),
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

export const agentSettingsQuerySchema = z.object({
  agent: voiceIdSchema,
  model: z.string().min(1).optional(),
});

export function pickedOption(
  setting: AgentSetting,
  choices: AgentChoices
): AgentSettingOption | undefined {
  const offered = (value: string | undefined) =>
    setting.options.find((option) => option.value === value);
  return (
    offered(choices[setting.category]) ??
    offered(setting.value) ??
    setting.options[0]
  );
}

export function pickedChoices(
  settings: AgentSetting[],
  choices: AgentChoices
): AgentChoices {
  return Object.fromEntries(
    settings.flatMap((setting) => {
      const picked = pickedOption(setting, choices);
      return picked === undefined ? [] : [[setting.category, picked.value]];
    })
  );
}
