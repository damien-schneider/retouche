import type { BuiltInAgentId, CatalogAgent } from "../../../../protocol";
import type { RouteEnv } from "../../../options";
import { agentIdOf } from "../../voice-options";
import { findCommand } from "../agent-detection";
import {
  ADAPTERS,
  catalogAgent,
  type DetectedLaunch,
  detectLaunch,
} from "./registry-detection";
import type { RegistryEntry } from "./registry-source";

export interface InstalledAgent {
  entry: RegistryEntry;
  launch: DetectedLaunch;
}

export interface RegistryScan {
  adapters: Partial<Record<BuiltInAgentId, DetectedLaunch>>;
  catalog: CatalogAgent[];
  installed: InstalledAgent[];
}

export interface TakenAgents {
  commands: string[];
  ids: string[];
}

interface Scanned {
  entry: RegistryEntry;
  launch: DetectedLaunch | null;
}

async function adapterLaunches(
  scanned: Scanned[],
  env: RouteEnv
): Promise<RegistryScan["adapters"]> {
  const adapters: RegistryScan["adapters"] = {};
  for (const { agent, bin, registryId } of ADAPTERS) {
    const command = scanned.length === 0 ? await findCommand(bin, env) : null;
    const launch =
      command === null
        ? scanned.find(({ entry }) => entry.id === registryId)?.launch
        : { args: [], command, env: {} };
    if (launch) {
      adapters[agent] = launch;
    }
  }
  return adapters;
}

export async function scanRegistry(
  entries: RegistryEntry[],
  env: RouteEnv
): Promise<RegistryScan> {
  const scanned = await Promise.all(
    entries.map(async (entry) => ({
      entry,
      launch: await detectLaunch(entry, env),
    }))
  );
  const adapterIds = new Set<string>(
    ADAPTERS.map(({ registryId }) => registryId)
  );
  return {
    adapters: await adapterLaunches(scanned, env),
    catalog: scanned.flatMap(({ entry, launch }) => {
      const listed = launch === null ? catalogAgent(entry) : null;
      return listed === null ? [] : [listed];
    }),
    installed: scanned.flatMap(({ entry, launch }) =>
      launch === null || adapterIds.has(entry.id) ? [] : [{ entry, launch }]
    ),
  };
}

export function freeAgents(
  installed: InstalledAgent[],
  taken: TakenAgents
): InstalledAgent[] {
  const commands = new Set(taken.commands);
  const ids = new Set(taken.ids);
  return installed.filter(({ entry, launch }) => {
    const names = [entry.id, agentIdOf(entry.name)];
    const clashes =
      commands.has(launch.command) || names.some((name) => ids.has(name));
    commands.add(launch.command);
    for (const name of names) {
      ids.add(name);
    }
    return !clashes;
  });
}
