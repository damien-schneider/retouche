import {
  type ActiveSession,
  type ClientConnection,
  type ClientContext,
  type ElicitationCapabilities,
  type McpServer,
  methods,
  type NewSessionResponse,
  type SetSessionConfigOptionResponse,
  type Stream,
} from "@agentclientprotocol/sdk";
import { z } from "zod";

import {
  AGENT_SETTING_CATEGORIES,
  type AgentChoices,
  type AgentSettingCategory,
} from "../../../../protocol";
import type { AgentSetting } from "../../../../voice/analysis-wire";

/** Cards are written read-only in a temp folder; edits change the repo. */
export type SessionJob = "cards" | "edits";

/**
 * What a session runs with for one job: its folder, its MCP servers and who
 * answers its permission requests and forms. The job parameter keeps a card
 * turn from ever running on an edit setup, and the other way round.
 */
export interface SessionSetup<Job extends SessionJob> {
  connect: (stream: Stream) => ClientConnection;
  cwd: string;
  /** The forms `connect` answers, told to the agent; null when it answers none. */
  forms: ElicitationCapabilities | null;
  job: Job;
  mcpServers: McpServer[];
}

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

export interface SessionOption {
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
  (
    target: Target,
    change: { id: string; value: string }
  ) => Promise<SessionOption[] | null>
> = {
  config: async ({ agent, sessionId }, { id, value }) =>
    configOptions(
      await agent.request(methods.agent.session.setConfigOption, {
        configId: id,
        sessionId,
        value,
      })
    ),
  mode: async ({ agent, sessionId }, { value }) => {
    await agent.request(methods.agent.session.setMode, {
      modeId: value,
      sessionId,
    });
    return null;
  },
  model: async ({ agent, sessionId }, { value }) => {
    await agent.request(SET_MODEL, { modelId: value, sessionId });
    return null;
  },
};

function configOptions(
  response: NewSessionResponse | SetSessionConfigOptionResponse
): SessionOption[] | null {
  const parsed = configOptionsSchema.safeParse(response);
  if (!parsed.success) {
    return null;
  }
  return parsed.data.configOptions.flatMap((entry) => {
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
  const configured = configOptions(response) ?? [];
  const legacy = legacyOptions(response).filter(
    (option) =>
      !configured.some(
        ({ category, id }) => category === option.category || id === option.id
      )
  );
  return [...configured, ...legacy];
}

function categoryOption(
  options: SessionOption[],
  category: AgentSettingCategory
): SessionOption | undefined {
  return options.find(
    (option) => option.category === category && option.choices.length > 0
  );
}

function agentSettings(options: SessionOption[]): AgentSetting[] {
  return AGENT_SETTING_CATEGORIES.flatMap((category) => {
    const option = categoryOption(options, category);
    return option === undefined
      ? []
      : [
          {
            category,
            id: option.id,
            name: option.name,
            options: option.choices,
            value: option.value,
          },
        ];
  });
}

async function setOption(
  target: Target,
  options: SessionOption[],
  change: { option: SessionOption; value: string }
): Promise<SessionOption[]> {
  const { option, value } = change;
  const refreshed = await SETTERS[option.setter](target, {
    id: option.id,
    value,
  });
  const kept = options.map((candidate) =>
    candidate === option ? { ...candidate, value } : candidate
  );
  return refreshed === null
    ? kept
    : [...refreshed, ...kept.filter(({ setter }) => setter !== "config")];
}

type Entered =
  | { kind: "entered"; options: SessionOption[] }
  | { available: string[]; kind: "unknown-mode" };

// Cards fall back to a read-only mode when the agent has one; edits keep the
// agent's own mode unless one is configured.
async function enterMode(
  target: Target,
  options: SessionOption[],
  { configured, job }: { configured: string | undefined; job: SessionJob }
): Promise<Entered> {
  const modes = options.find((option) => option.category === "mode");
  const available = modes?.choices.map(({ value }) => value) ?? [];
  const fallback =
    job === "cards"
      ? available.find((value) => READ_ONLY_MODE.test(value))
      : undefined;
  const wanted = configured ?? fallback;
  if (modes === undefined || wanted === undefined) {
    return configured === undefined
      ? { kind: "entered", options }
      : { available, kind: "unknown-mode" };
  }
  if (!available.includes(wanted)) {
    return { available, kind: "unknown-mode" };
  }
  const isSet = configured === undefined && modes.value === wanted;
  return {
    kind: "entered",
    options: isSet
      ? options
      : await setOption(target, options, { option: modes, value: wanted }),
  };
}

async function applyChoices(
  target: Target,
  options: SessionOption[],
  choices: AgentChoices
): Promise<SessionOption[]> {
  let current = options;
  for (const category of AGENT_SETTING_CATEGORIES) {
    const value = choices[category];
    const option = categoryOption(current, category);
    const isOffered =
      option?.choices.some((choice) => choice.value === value) === true;
    if (option !== undefined && isOffered && value !== undefined) {
      current =
        option.value === value
          ? current
          : await setOption(target, current, { option, value });
    }
  }
  return current;
}

export function unknownMode(
  name: string,
  mode: string | undefined,
  available: string[]
): string {
  const offered = available.length === 0 ? "none" : available.join(", ");
  return `${name} has no mode "${mode ?? ""}". Modes it offers: ${offered}.`;
}

export interface SessionPreparation {
  agent: ClientContext;
  choices: AgentChoices;
  job: SessionJob;
  mode: string | undefined;
  session: ActiveSession;
}

export interface ReadySession {
  kind: "ready";
  model: string | null;
  /** The session's options as last set, so a later change compares with what the agent runs on now. */
  options: SessionOption[];
  settings: AgentSetting[];
}

export type PreparedSession =
  | ReadySession
  | { available: string[]; kind: "unknown-mode" };

function readySession(options: SessionOption[]): ReadySession {
  const settings = agentSettings(options);
  const model = settings.find(({ category }) => category === "model")?.value;
  return {
    kind: "ready",
    model: model === undefined || model === "" ? null : model,
    options,
    settings,
  };
}

export async function prepareSession(
  preparation: SessionPreparation
): Promise<PreparedSession> {
  const { agent, session } = preparation;
  const target = { agent, sessionId: session.sessionId };
  const entered = await enterMode(
    target,
    sessionOptions(session.newSessionResponse),
    { configured: preparation.mode, job: preparation.job }
  );
  if (entered.kind === "unknown-mode") {
    return entered;
  }
  return readySession(
    await applyChoices(target, entered.options, preparation.choices)
  );
}

/** Applies new choices to a session already prepared, between two turns. */
export async function rechoose(
  preparation: Pick<SessionPreparation, "agent" | "choices" | "session">,
  ready: ReadySession
): Promise<ReadySession> {
  const { agent, session } = preparation;
  const target = { agent, sessionId: session.sessionId };
  return readySession(
    await applyChoices(target, ready.options, preparation.choices)
  );
}
