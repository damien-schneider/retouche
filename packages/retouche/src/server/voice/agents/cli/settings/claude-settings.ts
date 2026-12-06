import { z } from "zod";

import type {
  AgentSetting,
  AgentSettings,
} from "../../../../../voice/analysis-wire";
import { parseLine, type SettingsReach } from "../agent-cli";
import { catalogSettings, levelName, selectSetting } from "./cli-settings";

const REQUEST_ID = "retouche-models";

const modelSchema = z.object({
  description: z.string().nullish(),
  displayName: z.string().min(1),
  supportedEffortLevels: z.array(z.string().min(1)).default([]),
  value: z.string().min(1),
});

type ClaudeModel = z.infer<typeof modelSchema>;

const initializedSchema = z.object({
  response: z.object({
    request_id: z.literal(REQUEST_ID),
    response: z.object({ models: z.array(modelSchema).min(1) }),
  }),
  type: z.literal("control_response"),
});

function readModels(stdout: string): ClaudeModel[] | null {
  for (const line of stdout.split("\n")) {
    const initialized = parseLine(line, initializedSchema);
    if (initialized !== null) {
      return initialized.response.response.models;
    }
  }
  return null;
}

function modelSettings(
  models: ClaudeModel[],
  model: string | undefined
): AgentSetting[] {
  const current = models.find(({ value }) => value === model) ?? models[0];
  return [
    ...selectSetting(
      {
        category: "model",
        id: "model",
        name: "Model",
        options: models.map(({ description, displayName, value }) => ({
          description: description ?? null,
          name: displayName,
          value,
        })),
      },
      [current?.value]
    ),
    ...selectSetting(
      {
        category: "thought_level",
        id: "effort",
        name: "Effort",
        options: (current?.supportedEffortLevels ?? []).map((level) => ({
          description: null,
          name: levelName(level),
          value: level,
        })),
      },
      []
    ),
  ];
}

export async function claudeSettings(
  reach: SettingsReach
): Promise<AgentSettings> {
  return await catalogSettings(reach, {
    args: [
      "-p",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--no-session-persistence",
      "--setting-sources",
      "",
      "--strict-mcp-config",
    ],
    read: readModels,
    settings: modelSettings,
    stdin: `${JSON.stringify({
      request: { subtype: "initialize" },
      request_id: REQUEST_ID,
      type: "control_request",
    })}\n`,
  });
}
