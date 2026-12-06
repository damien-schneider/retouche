import { z } from "zod";

import type {
  AgentSetting,
  AgentSettings,
} from "../../../../../voice/analysis-wire";
import { parseLine, type SettingsReach } from "../agent-cli";
import { catalogSettings, levelName, selectSetting } from "./cli-settings";

const modelSchema = z.object({
  default_reasoning_level: z.string().nullish(),
  description: z.string().nullish(),
  display_name: z.string().min(1),
  priority: z.number(),
  slug: z.string().min(1),
  supported_reasoning_levels: z
    .array(
      z.object({
        description: z.string().nullish(),
        effort: z.string().min(1),
      })
    )
    .default([]),
  visibility: z.string(),
});

type CodexModel = z.infer<typeof modelSchema>;

const catalogSchema = z.object({ models: z.array(modelSchema) });

function readModels(stdout: string): CodexModel[] | null {
  const listed = (parseLine(stdout, catalogSchema)?.models ?? [])
    .filter(({ visibility }) => visibility === "list")
    .toSorted((one, other) => one.priority - other.priority);
  return listed.length === 0 ? null : listed;
}

function modelSettings(
  models: CodexModel[],
  model: string | undefined
): AgentSetting[] {
  const current = models.find(({ slug }) => slug === model) ?? models[0];
  return [
    ...selectSetting(
      {
        category: "model",
        id: "model",
        name: "Model",
        options: models.map(({ description, display_name, slug }) => ({
          description: description ?? null,
          name: display_name,
          value: slug,
        })),
      },
      [current?.slug]
    ),
    ...selectSetting(
      {
        category: "thought_level",
        id: "reasoning_effort",
        name: "Reasoning effort",
        options: (current?.supported_reasoning_levels ?? []).map(
          ({ description, effort }) => ({
            description: description ?? null,
            name: levelName(effort),
            value: effort,
          })
        ),
      },
      [current?.default_reasoning_level]
    ),
  ];
}

export async function codexSettings(
  reach: SettingsReach
): Promise<AgentSettings> {
  return await catalogSettings(reach, {
    args: ["debug", "models"],
    read: readModels,
    settings: modelSettings,
    stdin: "",
  });
}
