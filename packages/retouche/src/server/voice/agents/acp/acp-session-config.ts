import {
  type ActiveSession,
  type ClientContext,
  methods,
  type NewSessionResponse,
} from "@agentclientprotocol/sdk";
import { z } from "zod";

import {
  AGENT_SETTING_CATEGORIES,
  type AgentSetting,
  type AgentSettingCategory,
} from "../../../../voice/analysis-wire";
import type { ChosenSettings } from "../agent-backend";

const READ_ONLY_MODE = /^(?:read[-_]?only|plan|ask)$/i;

const SET_MODEL = "session/set_model";

const choiceSchema = z.object({
  description: z
    .string()
    .nullish()
    .transform((description) => description ?? null),
  name: z.string().min(1),
  value: z.string().min(1),
});

type Choice = z.infer<typeof choiceSchema>;

const choicesSchema = z
  .array(z.union([choiceSchema, z.object({ options: z.array(choiceSchema) })]))
  .transform((entries) =>
    entries.flatMap((entry) => ("options" in entry ? entry.options : [entry]))
  );

const selectSchema = z.object({
  category: z.string().nullish(),
  currentValue: z.string(),
  id: z.string().min(1),
  name: z.string().min(1),
  options: choicesSchema,
  type: z.literal("select"),
});

const configOptionsSchema = z.object({ configOptions: z.array(z.unknown()) });

const legacyModelsSchema = z.object({
  models: z.object({
    availableModels: z.array(
      z.object({
        description: z.string().nullish(),
        modelId: z.string().min(1),
        name: z.string().min(1),
      })
    ),
    currentModelId: z.string(),
  }),
});

const legacyModesSchema = z.object({
  modes: z.object({
    availableModes: z.array(
      z.object({ id: z.string().min(1), name: z.string().min(1) })
    ),
    currentModeId: z.string().default(""),
  }),
});

type Setter = "config" | "mode" | "model";

interface SessionOption {
  category: string | null;
  choices: Choice[];
  id: string;
  name: string;
  setter: Setter;
  value: string;
}

interface Target {
  agent: ClientContext;
  sessionId: string;
}

const SETTERS: Record<
  Setter,
  (target: Target, change: { id: string; value: string }) => Promise<void>
> = {
  config: async ({ agent, sessionId }, { id, value }) => {
    await agent.request(methods.agent.session.setConfigOption, {
      configId: id,
      sessionId,
      value,
    });
  },
  mode: async ({ agent, sessionId }, { value }) => {
    await agent.request(methods.agent.session.setMode, {
      modeId: value,
      sessionId,
    });
  },
  model: async ({ agent, sessionId }, { value }) => {
    await agent.request(SET_MODEL, { modelId: value, sessionId });
  },
};

function configOptions(response: NewSessionResponse): SessionOption[] {
  const parsed = configOptionsSchema.safeParse(response);
  return (parsed.success ? parsed.data.configOptions : []).flatMap((entry) => {
    const select = selectSchema.safeParse(entry);
    if (!select.success) {
      return [];
    }
    const { category, currentValue, id, name, options } = select.data;
    return [
      {
        category: category ?? null,
        choices: options,
        id,
        name,
        setter: "config",
        value: currentValue,
      },
    ];
  });
}

function legacyOptions(response: NewSessionResponse): SessionOption[] {
  const models = legacyModelsSchema.safeParse(response);
  const modes = legacyModesSchema.safeParse(response);
  const model: SessionOption[] = models.success
    ? [
        {
          category: "model",
          choices: models.data.models.availableModels.map((entry) => ({
            description: entry.description ?? null,
            name: entry.name,
            value: entry.modelId,
          })),
          id: "model",
          name: "Model",
          setter: "model",
          value: models.data.models.currentModelId,
        },
      ]
    : [];
  const mode: SessionOption[] = modes.success
    ? [
        {
          category: "mode",
          choices: modes.data.modes.availableModes.map((entry) => ({
            description: null,
            name: entry.name,
            value: entry.id,
          })),
          id: "mode",
          name: "Mode",
          setter: "mode",
          value: modes.data.modes.currentModeId,
        },
      ]
    : [];
  return [...model, ...mode];
}

function sessionOptions(response: NewSessionResponse): SessionOption[] {
  const configured = configOptions(response);
  const legacy = legacyOptions(response).filter(
    (option) =>
      !configured.some(
        ({ category, id }) => category === option.category || id === option.id
      )
  );
  return [...configured, ...legacy];
}

function settingCategory(option: SessionOption): AgentSettingCategory | null {
  return (
    AGENT_SETTING_CATEGORIES.find((category) => category === option.category) ??
    null
  );
}

export function agentSettings(response: NewSessionResponse): AgentSetting[] {
  return sessionOptions(response).flatMap((option) => {
    const category = settingCategory(option);
    const { choices, id, name, value } = option;
    return category === null || choices.length === 0
      ? []
      : [{ category, id, name, options: choices, value }];
  });
}

async function setOption(
  target: Target,
  option: SessionOption,
  value: string
): Promise<void> {
  await SETTERS[option.setter](target, { id: option.id, value });
  option.value = value;
}

async function enterMode(
  target: Target,
  options: SessionOption[],
  configured: string | undefined
): Promise<string[] | null> {
  const modes = options.find((option) => option.category === "mode");
  const available = modes?.choices.map(({ value }) => value) ?? [];
  const wanted =
    configured ?? available.find((value) => READ_ONLY_MODE.test(value));
  if (modes === undefined || wanted === undefined) {
    return configured === undefined ? null : available;
  }
  if (!available.includes(wanted)) {
    return available;
  }
  if (configured !== undefined || modes.value !== wanted) {
    await setOption(target, modes, wanted);
  }
  return null;
}

async function applySettings(
  target: Target,
  options: SessionOption[],
  chosen: ChosenSettings
): Promise<void> {
  for (const [id, value] of Object.entries(chosen)) {
    const option = options.find(
      (candidate) => candidate.id === id && settingCategory(candidate) !== null
    );
    const offered = option?.choices.some((choice) => choice.value === value);
    if (option !== undefined && offered === true && option.value !== value) {
      await setOption(target, option, value);
    }
  }
}

export interface SessionPreparation {
  agent: ClientContext;
  mode: string | undefined;
  session: ActiveSession;
  settings: ChosenSettings;
}

export type PreparedSession =
  | { kind: "ready"; model: string | null }
  | { available: string[]; kind: "unknown-mode" };

export async function prepareSession(
  preparation: SessionPreparation
): Promise<PreparedSession> {
  const { agent, session } = preparation;
  const target = { agent, sessionId: session.sessionId };
  const options = sessionOptions(session.newSessionResponse);
  const available = await enterMode(target, options, preparation.mode);
  if (available !== null) {
    return { available, kind: "unknown-mode" };
  }
  await applySettings(target, options, preparation.settings);
  const model = options.find((option) => option.category === "model")?.value;
  return {
    kind: "ready",
    model: model === undefined || model === "" ? null : model,
  };
}
