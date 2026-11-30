import {
  type AgentState,
  BUILT_IN_AGENTS,
  type BuiltInAgentId,
  type CatalogAgent,
  type ListedAgent,
  type VoiceAgent,
} from "../../../protocol";
import type { AgentSettings } from "../../../voice/analysis-wire";
import type { RouteEnv } from "../../options";
import { createEndpointBackend } from "../endpoint/endpoint-backend";
import { isEndpointReady } from "../endpoint/endpoint-call";
import { agentIdOf, type ResolvedVoiceOptions } from "../voice-options";
import { createAcpBackend } from "./acp/acp-backend";
import type { AcpLaunch } from "./acp/acp-process";
import { probeSettings } from "./acp/acp-settings";
import type { AgentBackend } from "./agent-backend";
import {
  agentOverride,
  findBuiltInAgent,
  findCommand,
} from "./agent-detection";
import type { AgentCli } from "./cli/agent-cli";
import { claudeCli } from "./cli/claude-cli";
import { createCliBackend } from "./cli/cli-backend";
import { codexCli } from "./cli/codex-cli";
import { mastracodeCli } from "./cli/mastracode-cli";
import { signInState } from "./cli/sign-in-state";
import type { DetectedLaunch } from "./registry/registry-detection";
import { freeAgents, scanRegistry } from "./registry/registry-scan";
import type { RegistryEntry, RegistrySource } from "./registry/registry-source";

export interface RegisteredAgent {
  acp: AcpLaunch | null;
  agent: VoiceAgent;
  backend: AgentBackend;
  checkSignIn: (() => Promise<AgentState>) | null;
  kind: ListedAgent["kind"];
}

export interface AgentRegistry {
  available: () => Promise<RegisteredAgent[]>;
  catalog: () => Promise<CatalogAgent[]>;
  known: VoiceAgent[];
  listed: () => Promise<ListedAgent[]>;
  settings: (id: string) => Promise<AgentSettings | null>;
}

export interface RegistrySetting {
  agents: ResolvedVoiceOptions["agents"];
  env: RouteEnv;
  registry: RegistrySource;
  spawnEnv: RouteEnv;
}

interface Found {
  agents: RegisteredAgent[];
  catalog: CatalogAgent[];
}

type AgentConfig = ResolvedVoiceOptions["agents"][number];

const CACHE_MS = 30_000;

const SETTINGS_CACHE_MS = 5 * 60_000;

const BUILT_IN_CLIS: Record<BuiltInAgentId, AgentCli> = {
  claude: claudeCli,
  codex: codexCli,
  mastracode: mastracodeCli,
};

function acpAgent(agent: VoiceAgent, launch: AcpLaunch): RegisteredAgent {
  return {
    acp: launch,
    agent,
    backend: createAcpBackend(launch),
    checkSignIn: null,
    kind: "command",
  };
}

async function builtInAgent(
  { id, name }: (typeof BUILT_IN_AGENTS)[number],
  { adapter, env }: { adapter: DetectedLaunch | undefined; env: RouteEnv }
): Promise<RegisteredAgent | null> {
  const command = await findBuiltInAgent(id, env);
  const agent = { id, name };
  const cli = BUILT_IN_CLIS[id];
  const checkSignIn =
    command === null
      ? null
      : async () => await signInState(command, cli.signIn, env);
  if (adapter !== undefined && agentOverride(id, env) === "") {
    const launch = {
      ...adapter,
      kind: "acp" as const,
      name,
      signInCommand: id,
    };
    return { ...acpAgent(agent, launch), checkSignIn };
  }
  return command === null
    ? null
    : {
        acp: null,
        agent,
        backend: createCliBackend({ agent, cli, command }),
        checkSignIn,
        kind: "command",
      };
}

async function configuredAgent(
  config: AgentConfig,
  { env, spawnEnv }: Pick<RegistrySetting, "env" | "spawnEnv">
): Promise<RegisteredAgent | null> {
  const agent = { id: agentIdOf(config.name), name: config.name };
  if (config.kind === "endpoint") {
    return isEndpointReady(config, env)
      ? {
          acp: null,
          agent,
          backend: createEndpointBackend(config, env),
          checkSignIn: null,
          kind: "endpoint",
        }
      : null;
  }
  const command = await findCommand(config.command, spawnEnv);
  return command === null ? null : acpAgent(agent, { ...config, command });
}

function knownAgents(setting: RegistrySetting): VoiceAgent[] {
  return [
    ...BUILT_IN_AGENTS.map(({ id, name }) => ({ id, name })),
    ...setting.agents.map(({ name }) => ({ id: agentIdOf(name), name })),
  ];
}

async function findAvailable(
  setting: RegistrySetting,
  entries: RegistryEntry[]
): Promise<Found> {
  const { agents, env, spawnEnv } = setting;
  const scan = await scanRegistry(entries, spawnEnv);
  const found = await Promise.all([
    ...BUILT_IN_AGENTS.map(
      async (agent) =>
        await builtInAgent(agent, {
          adapter: scan.adapters[agent.id],
          env: spawnEnv,
        })
    ),
    ...agents.map(
      async (config) => await configuredAgent(config, { env, spawnEnv })
    ),
  ]);
  const fixed = found.filter((entry) => entry !== null);
  const installed = freeAgents(scan.installed, {
    commands: fixed.flatMap(({ acp }) => (acp === null ? [] : [acp.command])),
    ids: knownAgents(setting).flatMap(({ id, name }) => [id, agentIdOf(name)]),
  });
  return {
    agents: [
      ...fixed,
      ...installed.map(({ entry, launch }) =>
        acpAgent(
          { id: entry.id, name: entry.name },
          { ...launch, kind: "acp", name: entry.name }
        )
      ),
    ],
    catalog: scan.catalog,
  };
}

async function listAgents(
  registered: RegisteredAgent[]
): Promise<ListedAgent[]> {
  return await Promise.all(
    registered.map(async ({ acp, agent, checkSignIn, kind }) => ({
      ...agent,
      hasSettings: acp !== null,
      kind,
      state: checkSignIn ? await checkSignIn() : "unchecked",
    }))
  );
}

function settingsCache(
  spawnEnv: RouteEnv
): (id: string, launch: AcpLaunch) => Promise<AgentSettings> {
  const cache = new Map<
    string,
    { at: number; settings: Promise<AgentSettings> }
  >();
  return async (id, launch) => {
    const hit = cache.get(id);
    if (hit !== undefined && Date.now() - hit.at <= SETTINGS_CACHE_MS) {
      return await hit.settings;
    }
    const settings = probeSettings(launch, spawnEnv);
    cache.set(id, { at: Date.now(), settings });
    const answer = await settings;
    if (answer.kind !== "ready") {
      cache.delete(id);
    }
    return answer;
  };
}

function foundCache(setting: RegistrySetting): () => Promise<Found> {
  let cached: {
    at: number;
    entries: RegistryEntry[];
    found: Promise<Found>;
  } | null = null;
  const found = async (): Promise<Found> => {
    const entries = await setting.registry.entries();
    if (
      cached === null ||
      cached.entries !== entries ||
      Date.now() - cached.at > CACHE_MS
    ) {
      cached = {
        at: Date.now(),
        entries,
        found: findAvailable(setting, entries),
      };
    }
    return await cached.found;
  };
  return found;
}

export function createAgentRegistry(setting: RegistrySetting): AgentRegistry {
  const found = foundCache(setting);
  const probe = settingsCache(setting.spawnEnv);
  const available = async (): Promise<RegisteredAgent[]> => {
    const { agents } = await found();
    return agents;
  };
  return {
    available,
    catalog: async () => {
      const { catalog } = await found();
      return catalog;
    },
    known: knownAgents(setting),
    listed: async () => await listAgents(await available()),
    settings: async (id) => {
      const agents = await available();
      const registered = agents.find(({ agent }) => agent.id === id);
      if (registered === undefined) {
        return null;
      }
      return registered.acp === null
        ? { kind: "ready", settings: [] }
        : await probe(id, registered.acp);
    },
  };
}
