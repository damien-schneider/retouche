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
import type { AgentBackend, SettingsReader } from "./agent-backend";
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
import { cliSettings } from "./cli/settings/cli-settings";
import { signInState } from "./cli/sign-in-state";
import { speaksAcp } from "./registry/acp-handshake";
import {
  ADAPTERS,
  type DetectedLaunch,
  SELF_ADAPTERS,
} from "./registry/registry-detection";
import { freeAgents, scanRegistry } from "./registry/registry-scan";
import type { RegistryEntry, RegistrySource } from "./registry/registry-source";

export interface RegisteredAgent {
  acp: AcpLaunch | null;
  // The registry id of the ACP adapter that would let this CLI agent edit.
  adapter?: string;
  agent: VoiceAgent;
  backend: AgentBackend;
  checkSignIn: (() => Promise<AgentState>) | null;
  kind: ListedAgent["kind"];
  settings: SettingsReader | null;
}

export interface AgentRegistry {
  available: () => Promise<RegisteredAgent[]>;
  catalog: () => Promise<CatalogAgent[]>;
  known: VoiceAgent[];
  listed: () => Promise<ListedAgent[]>;
  settings: (
    id: string,
    model: string | undefined
  ) => Promise<AgentSettings | null>;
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

type RememberSettings = (id: string, read: SettingsReader) => SettingsReader;

interface Reach {
  env: RouteEnv;
  remember: RememberSettings;
}

const CACHE_MS = 30_000;

const SETTINGS_CACHE_MS = 5 * 60_000;

// Oh My Pi has no CLI here: Retouche runs it over ACP only.
const BUILT_IN_CLIS: Partial<Record<BuiltInAgentId, AgentCli>> = {
  claude: claudeCli,
  codex: codexCli,
  mastracode: mastracodeCli,
};

function acpAgent(
  agent: VoiceAgent,
  launch: AcpLaunch,
  { env, remember }: Reach
): RegisteredAgent {
  return {
    acp: launch,
    agent,
    backend: createAcpBackend(launch),
    checkSignIn: null,
    kind: "acp",
    settings: remember(
      agent.id,
      async (model) => await probeSettings(launch, env, model)
    ),
  };
}

interface AcpRoute {
  adapter: DetectedLaunch | undefined;
  command: string | null;
  env: RouteEnv;
  name: string;
}

// A separate adapter wins unless the agent is pinned to a path; an agent that
// speaks ACP itself counts only once it answers the handshake.
async function builtInLaunch(
  id: BuiltInAgentId,
  { adapter, command, env, name }: AcpRoute
): Promise<AcpLaunch | null> {
  if (adapter !== undefined && agentOverride(id, env) === "") {
    return { ...adapter, kind: "acp", name, signInCommand: id };
  }
  const self = SELF_ADAPTERS.get(id);
  if (self === undefined || command === null) {
    return null;
  }
  const launch: AcpLaunch = { ...self, command, kind: "acp", name };
  return (await speaksAcp(launch, env)) ? launch : null;
}

async function builtInAgent(
  { id, name }: (typeof BUILT_IN_AGENTS)[number],
  { adapter, reach }: { adapter: DetectedLaunch | undefined; reach: Reach }
): Promise<RegisteredAgent | null> {
  const { env, remember } = reach;
  const command = await findBuiltInAgent(id, env);
  const agent = { id, name };
  const cli = BUILT_IN_CLIS[id];
  const checkSignIn =
    command === null || cli === undefined
      ? null
      : async () => await signInState(command, cli.signIn, env);
  const launch = await builtInLaunch(id, { adapter, command, env, name });
  if (launch !== null) {
    const launched = acpAgent(
      agent,
      { ...launch, defaults: cli?.defaults ?? {} },
      reach
    );
    return { ...launched, checkSignIn };
  }
  if (command === null || cli === undefined) {
    return null;
  }
  const settings = remember(id, cliSettings(cli, { command, env, name }));
  const cliAgent: RegisteredAgent = {
    acp: null,
    agent,
    backend: createCliBackend({ agent, cli, command, settings }),
    checkSignIn,
    kind: "command",
    settings,
  };
  const installable = ADAPTERS.find((entry) => entry.agent === id);
  return installable === undefined
    ? cliAgent
    : { ...cliAgent, adapter: installable.registryId };
}

async function configuredAgent(
  config: AgentConfig,
  { env, reach }: { env: RouteEnv; reach: Reach }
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
          settings: null,
        }
      : null;
  }
  const command = await findCommand(config.command, reach.env);
  return command === null
    ? null
    : acpAgent(agent, { ...config, command }, reach);
}

function knownAgents(setting: RegistrySetting): VoiceAgent[] {
  return [
    ...BUILT_IN_AGENTS.map(({ id, name }) => ({ id, name })),
    ...setting.agents.map(({ name }) => ({ id: agentIdOf(name), name })),
  ];
}

async function findAvailable(
  setting: RegistrySetting,
  {
    entries,
    remember,
  }: { entries: RegistryEntry[]; remember: RememberSettings }
): Promise<Found> {
  const { agents, env, spawnEnv } = setting;
  const reach = { env: spawnEnv, remember };
  const scan = await scanRegistry(entries, spawnEnv);
  const found = await Promise.all([
    ...BUILT_IN_AGENTS.map(
      async (agent) =>
        await builtInAgent(agent, { adapter: scan.adapters[agent.id], reach })
    ),
    ...agents.map(
      async (config) => await configuredAgent(config, { env, reach })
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
          { ...launch, kind: "acp", name: entry.name },
          reach
        )
      ),
    ],
    catalog: scan.catalog,
  };
}

async function listedAgent({
  adapter,
  agent,
  checkSignIn,
  kind,
  settings,
}: RegisteredAgent): Promise<ListedAgent> {
  const listed: ListedAgent = {
    ...agent,
    hasSettings: settings !== null,
    kind,
    state: checkSignIn ? await checkSignIn() : "unchecked",
  };
  return adapter === undefined ? listed : { ...listed, adapter };
}

async function listAgents(
  registered: RegisteredAgent[]
): Promise<ListedAgent[]> {
  return await Promise.all(registered.map(listedAgent));
}

function settingsCache(): RememberSettings {
  const cache = new Map<
    string,
    { at: number; settings: Promise<AgentSettings> }
  >();
  return (id, read) => async (model) => {
    const key = JSON.stringify([id, model ?? null]);
    const hit = cache.get(key);
    if (hit !== undefined && Date.now() - hit.at <= SETTINGS_CACHE_MS) {
      return await hit.settings;
    }
    const settings = read(model);
    cache.set(key, { at: Date.now(), settings });
    const answer = await settings;
    if (answer.kind !== "ready") {
      cache.delete(key);
    }
    return answer;
  };
}

function foundCache(setting: RegistrySetting): () => Promise<Found> {
  const remember = settingsCache();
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
        found: findAvailable(setting, { entries, remember }),
      };
    }
    return await cached.found;
  };
  return found;
}

export function createAgentRegistry(setting: RegistrySetting): AgentRegistry {
  const found = foundCache(setting);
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
    settings: async (id, model) => {
      const agents = await available();
      const registered = agents.find(({ agent }) => agent.id === id);
      if (registered === undefined) {
        return null;
      }
      return registered.settings === null
        ? { kind: "ready", settings: [] }
        : await registered.settings(model);
    },
  };
}
