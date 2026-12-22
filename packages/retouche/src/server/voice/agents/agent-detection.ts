import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, delimiter, join, resolve } from "node:path";

import type { BuiltInAgentId } from "../../../protocol";
import type { RouteEnv } from "../../options";
import { windowsCommandNames } from "./launch/shims";

const OVERRIDES: Record<BuiltInAgentId, string> = {
  claude: "RETOUCHE_CLAUDE_PATH",
  codex: "RETOUCHE_CODEX_PATH",
  mastracode: "RETOUCHE_MASTRACODE_PATH",
  omp: "RETOUCHE_OMP_PATH",
};

const HOME_DIRECTORIES = [
  ".local/bin",
  ".claude/local",
  ".bun/bin",
  ".npm-global/bin",
];

const SYSTEM_DIRECTORIES = ["/opt/homebrew/bin", "/usr/local/bin"];

const APP_BINARIES: Record<BuiltInAgentId, string[]> = {
  claude: [],
  codex: [
    "/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex",
    "/Applications/Codex.app/Contents/Resources/codex",
  ],
  mastracode: [],
  omp: [],
};

async function isExecutable(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK);
    const stats = await stat(path);
    return stats.isFile();
  } catch {
    return false;
  }
}

async function firstExecutable(paths: string[]): Promise<string | null> {
  // Absolute, since an agent is started from a folder of its own.
  const files = paths
    .map((path) => resolve(path))
    .flatMap((path) =>
      process.platform === "win32" ? windowsCommandNames(path) : [path]
    );
  for (const file of files) {
    if (await isExecutable(file)) {
      return file;
    }
  }
  return null;
}

function searchPaths(command: string, env: RouteEnv): string[] {
  const home = env.HOME ?? homedir();
  return [
    ...(env.PATH ?? "").split(delimiter).filter(Boolean),
    ...HOME_DIRECTORIES.map((directory) => join(home, directory)),
    ...SYSTEM_DIRECTORIES,
  ].map((directory) => join(directory, command));
}

export async function findCommand(
  command: string,
  env: RouteEnv
): Promise<string | null> {
  return await firstExecutable(
    command === basename(command) ? searchPaths(command, env) : [command]
  );
}

export function agentOverride(agent: BuiltInAgentId, env: RouteEnv): string {
  return env[OVERRIDES[agent]]?.trim() ?? "";
}

export async function findBuiltInAgent(
  agent: BuiltInAgentId,
  env: RouteEnv
): Promise<string | null> {
  const override = agentOverride(agent, env);
  if (override !== "") {
    return await firstExecutable([override]);
  }
  return await firstExecutable([
    ...searchPaths(agent, env),
    ...APP_BINARIES[agent],
  ]);
}
