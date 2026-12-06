import { z } from "zod";

import {
  AGENT_SETTING_CATEGORIES,
  type AgentChoices,
  type AgentSettingCategory,
  type VoiceUsage,
} from "../../../../protocol";
import type {
  AgentSettings,
  VoiceRunStep,
} from "../../../../voice/analysis-wire";
import type { RouteEnv } from "../../../options";
import type { AgentPrompt } from "../agent-backend";

export interface AgentInvocation {
  args: string[];
  env?: RouteEnv;
  stdin: string;
}

export type AgentReply =
  | { ok: true; output: unknown; usage: VoiceUsage | null }
  | { error: string | null; ok: false; usage: VoiceUsage | null };

export interface SignInCheck {
  args: string[];
  keyEnv: string | null;
}

export type StepReader = (line: string) => VoiceRunStep[];

export interface SettingsReach {
  command: string;
  env: RouteEnv;
  model: string | undefined;
  name: string;
}

export interface AgentCli {
  defaults: AgentChoices;
  prepare: (
    prompt: AgentPrompt,
    workdir: string,
    choices: AgentChoices
  ) => Promise<AgentInvocation>;
  read: (stdout: string) => AgentReply;
  settings: (reach: SettingsReach) => Promise<AgentSettings>;
  signIn: SignInCheck | null;
  stepReader: () => StepReader;
}

export type ChoiceFlags = Partial<
  Record<AgentSettingCategory, (value: string) => string[]>
>;

export function choiceArgs(
  choices: AgentChoices,
  flags: ChoiceFlags
): string[] {
  return AGENT_SETTING_CATEGORIES.flatMap((category) => {
    const value = choices[category];
    const flag = flags[category];
    return value === undefined || flag === undefined ? [] : flag(value);
  });
}

const TITLE_MAX = 80;

const DETAIL_KEYS = ["file_path", "path", "pattern", "query", "url"] as const;

export const toolInputSchema = z.object({
  command: z.string().optional(),
  file_path: z.string().optional(),
  path: z.string().optional(),
  pattern: z.string().optional(),
  query: z.string().optional(),
  url: z.string().optional(),
});

export type ToolInput = z.infer<typeof toolInputSchema>;

export function parseLine<T>(line: string, schema: z.ZodType<T>): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function jsonLines(text: string): unknown[] {
  return text.split("\n").flatMap((line) => {
    try {
      if (line.trim() === "") {
        return [];
      }
      const value: unknown = JSON.parse(line);
      return [value];
    } catch {
      return [];
    }
  });
}

export function parseJson(text: string, usage: VoiceUsage | null): AgentReply {
  try {
    const output: unknown = JSON.parse(text);
    return { ok: true, output, usage };
  } catch {
    return { error: null, ok: false, usage };
  }
}

export function textSteps(
  kind: "answer" | "thinking",
  text: string
): VoiceRunStep[] {
  return text === "" ? [] : [{ kind, text }];
}

export function shortTitle(text: string): string {
  const [first = ""] = text.trim().split("\n");
  return first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1)}…` : first;
}

export function toolTitle(name: string, fields: ToolInput): string {
  if (fields.command !== undefined && fields.command.trim() !== "") {
    return shortTitle(fields.command);
  }
  const detail = DETAIL_KEYS.map((key) => fields[key]).find(
    (value) => value !== undefined && value.trim() !== ""
  );
  return detail === undefined ? name : shortTitle(`${name} ${detail}`);
}
