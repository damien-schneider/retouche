import { realpath } from "node:fs/promises";
import { basename, join, sep } from "node:path";

import type { BuiltInAgentId, CatalogAgent } from "../../../../protocol";
import type { RouteEnv } from "../../../options";
import { findCommand } from "../agent-detection";
import {
  MASTRACODE_ACP_ARGS,
  MASTRACODE_MODE,
} from "../cli/settings/mastracode-settings";
import type { RegistryEntry } from "./registry-source";

export interface DetectedLaunch {
  args: string[];
  command: string;
  env: Record<string, string>;
}

/** An agent that speaks ACP itself: its own binary, plus these arguments. */
export interface SelfAdapter {
  args: string[];
  mode?: string;
  signInCommand: string;
}

const PLATFORM_NAMES: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "darwin",
  linux: "linux",
  win32: "windows",
};

const ARCH_NAMES: Partial<Record<NodeJS.Architecture, string>> = {
  arm64: "aarch64",
  x64: "x86_64",
};

const PACKAGE_VERSION = /(?<=.)@[^@/]*$/;

const BIN_SUFFIX = /-(?:cli|code)$/;

export const ADAPTERS = [
  { agent: "claude", bin: "claude-agent-acp", registryId: "claude-acp" },
  { agent: "codex", bin: "codex-acp", registryId: "codex-acp" },
] as const satisfies {
  agent: BuiltInAgentId;
  bin: string;
  registryId: string;
}[];

export const SELF_ADAPTERS: ReadonlyMap<string, SelfAdapter> = new Map(
  Object.entries({
    mastracode: {
      args: MASTRACODE_ACP_ARGS,
      mode: MASTRACODE_MODE,
      signInCommand: "mastracode login",
    },
    // Over ACP, omp edits files without asking unless told `always-ask`: then
    // every write and command asks through a form the page answers.
    omp: {
      args: ["acp", "--approval-mode", "always-ask"],
      signInCommand: "omp login",
    },
  } satisfies Partial<Record<BuiltInAgentId, SelfAdapter>>)
);

function packageNameOf(spec: string): string {
  return spec.replace(PACKAGE_VERSION, "");
}

async function insidePackage(
  command: string,
  packageName: string
): Promise<boolean> {
  try {
    const real = await realpath(command);
    return real.includes(`${sep}${join("node_modules", packageName)}${sep}`);
  } catch {
    return false;
  }
}

async function binaryLaunch(
  entry: RegistryEntry,
  env: RouteEnv
): Promise<DetectedLaunch | null> {
  const platform = PLATFORM_NAMES[process.platform];
  const arch = ARCH_NAMES[process.arch];
  const target =
    platform === undefined || arch === undefined
      ? undefined
      : entry.distribution.binary?.[`${platform}-${arch}`];
  if (target === undefined) {
    return null;
  }
  const command = await findCommand(basename(target.cmd), env);
  return command === null
    ? null
    : { args: target.args, command, env: target.env };
}

async function npxLaunch(
  entry: RegistryEntry,
  env: RouteEnv
): Promise<DetectedLaunch | null> {
  const { npx } = entry.distribution;
  if (npx === undefined) {
    return null;
  }
  const packageName = packageNameOf(npx.package);
  const last = packageName.split("/").at(-1) ?? packageName;
  for (const bin of new Set([last, last.replace(BIN_SUFFIX, "")])) {
    const command = await findCommand(bin, env);
    if (command !== null && (await insidePackage(command, packageName))) {
      return { args: npx.args, command, env: npx.env };
    }
  }
  return null;
}

export async function detectLaunch(
  entry: RegistryEntry,
  env: RouteEnv
): Promise<DetectedLaunch | null> {
  return (await binaryLaunch(entry, env)) ?? (await npxLaunch(entry, env));
}

export function catalogAgent(entry: RegistryEntry): CatalogAgent | null {
  const { binary, npx } = entry.distribution;
  if (binary === undefined && npx === undefined) {
    return null;
  }
  return {
    description: entry.description,
    id: entry.id,
    install:
      npx === undefined ? null : `npm install -g ${packageNameOf(npx.package)}`,
    name: entry.name,
    url: entry.website ?? entry.repository ?? null,
  };
}
