import { once } from "node:events";
// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  type CatalogAgent,
  ENDPOINTS,
  type RouteStatus,
  statusSchema,
  VOICE_MAX_IMAGES,
} from "../../../../../protocol";
import { agentSettingsSchema } from "../../../../../voice/analysis-wire";
import { createRouteHandler, type RouteHandler } from "../../../../handler";
import {
  IS_WINDOWS,
  linkNodeCommand,
  writeNodeCommand,
} from "../../../__tests__/platform";
import {
  analyzedSession,
  recordedSession,
  routeRequest,
  VOICE_STATUS,
} from "../../../__tests__/voice-fixture";
import {
  type FakeAcpAgent,
  fakeAcpAgent,
} from "../../acp/__tests__/fake-acp-agent";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-registry-"));
const fake = fakeAcpAgent(sandbox, ["--config-options"]);
const PLATFORMS = [
  "darwin-aarch64",
  "darwin-x86_64",
  "linux-aarch64",
  "linux-x86_64",
  "windows-x86_64",
];

function everywhere(cmd: string) {
  return Object.fromEntries(
    PLATFORMS.map((platform) => [
      platform,
      { archive: "https://example.com/agent.tar.gz", cmd },
    ])
  );
}

const BINNY = {
  description: "Ships as a binary",
  distribution: { binary: everywhere("./binny") },
  id: "binny",
  name: "Binny",
  version: "1.0.0",
  website: "https://binny.example",
};

const REGISTRY = {
  agents: [
    {
      description: "Claude through ACP",
      distribution: {
        binary: everywhere("./claude-agent-acp"),
        npx: { package: "@agentclientprotocol/claude-agent-acp@0.1.0" },
      },
      id: "claude-acp",
      name: "Claude Agent",
    },
    {
      description: "Codex through ACP",
      distribution: {
        npx: { package: "@agentclientprotocol/codex-acp@2.0.0" },
      },
      id: "codex-acp",
      name: "Codex CLI",
    },
    {
      description: "Watches the code",
      distribution: { npx: { args: ["--acp"], package: "lookout-cli@1.0.0" } },
      id: "lookout",
      name: "Lookout",
      repository: "https://github.com/example/lookout",
    },
    {
      description: "Edits the code",
      distribution: { npx: { package: "@fake-org/zed-agent@2.0.0" } },
      id: "zed-agent",
      name: "Zed Agent",
      website: "ftp://zed.example",
    },
    BINNY,
    {
      description: "Python only",
      distribution: { uvx: { package: "snake-acp" } },
      id: "snake",
      name: "Snake",
    },
    { id: "broken" },
  ],
  version: "1.0.0",
};

let hits = 0;
const server = createServer((_request, response) => {
  hits += 1;
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(REGISTRY));
});
let registryUrl = "";

beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = z.object({ port: z.number() }).parse(server.address());
  registryUrl = `http://127.0.0.1:${port}/registry.json`;
});

afterAll(() => {
  server.close();
  rmSync(sandbox, { force: true, recursive: true });
});

interface Machine {
  bin: string;
  data: string;
  env: Record<string, string>;
}

function machine(registry?: string): Machine {
  const folder = mkdtempSync(join(sandbox, "machine-"));
  const bin = join(folder, "bin");
  mkdirSync(bin);
  const missing = join(folder, "missing-agent");
  const data = join(folder, "data");
  return {
    bin,
    data,
    env: {
      HOME: join(folder, "home"),
      // An npm command on Windows starts the Node it finds on the PATH.
      PATH: IS_WINDOWS ? [bin, dirname(process.execPath)].join(delimiter) : bin,
      RETOUCHE_ACP_REGISTRY: registry ?? registryUrl,
      RETOUCHE_CODEX_PATH: missing,
      RETOUCHE_MASTRACODE_PATH: missing,
      RETOUCHE_OMP_PATH: missing,
      XDG_DATA_HOME: data,
    },
  };
}

function writeAgentScript(path: string, agent: FakeAcpAgent = fake): string {
  mkdirSync(dirname(path), { recursive: true });
  return writeNodeCommand(path, agent.startCode);
}

interface Package {
  agent?: FakeAcpAgent;
  command: string;
  packageName: string;
}

function installPackage(
  { bin }: Machine,
  { agent, command, packageName }: Package
): void {
  const path = join(bin, "..", "lib", "node_modules", packageName, command);
  writeAgentScript(path, agent);
  linkNodeCommand(path, join(bin, command));
}

const configSetSchema = z.object({ configId: z.string(), value: z.string() });

function chosenBeforePrompt(agent: FakeAcpAgent, configId: string): string[] {
  const messages = agent.received();
  const prompt = messages.findIndex(
    ({ method }) => method === "session/prompt"
  );
  return messages
    .slice(0, prompt)
    .filter(({ method }) => method === "session/set_config_option")
    .map(({ params }) => configSetSchema.parse(params))
    .filter((chosen) => chosen.configId === configId)
    .map(({ value }) => value);
}

function handlerOn({ env }: Machine): RouteHandler {
  return createRouteHandler({ root: sandbox }, env);
}

async function statusOf(handler: RouteHandler): Promise<RouteStatus> {
  const response = await handler(routeRequest(VOICE_STATUS));
  return statusSchema.parse(await response.json());
}

async function catalogOnceFetched(
  handler: RouteHandler
): Promise<CatalogAgent[]> {
  return await vi.waitFor(
    async () => {
      const { catalog } = await statusOf(handler);
      expect(catalog).not.toStrictEqual([]);
      return catalog;
    },
    { timeout: 5000 }
  );
}

async function settingsOf(handler: RouteHandler, agent: string) {
  const response = await handler(
    routeRequest(`${ENDPOINTS.voiceAgent}?agent=${agent}`)
  );
  return agentSettingsSchema.parse(await response.json());
}

describe("registry agents not installed here", () => {
  it("lists the agents not installed here, with how to install them", async () => {
    const here = machine();
    writeAgentScript(join(here.bin, "zed-agent"));
    installPackage(here, { command: "lookout", packageName: "lookout-cli" });

    const catalog = await catalogOnceFetched(handlerOn(here));

    expect(catalog).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "zed-agent",
          install: "npm install -g @fake-org/zed-agent",
          url: null,
        }),
        expect.objectContaining({
          id: "binny",
          install: null,
          url: "https://binny.example",
        }),
        expect.objectContaining({ id: "claude-acp" }),
        expect.objectContaining({ id: "codex-acp" }),
      ])
    );
    const listed = catalog.map(({ id }) => id);
    for (const absent of ["lookout", "snake", "broken"]) {
      expect(listed).not.toContain(absent);
    }
  });
});

describe("registry agents installed here", () => {
  it("runs an installed registry agent, with the settings it offers", async () => {
    const here = machine();
    installPackage(here, { command: "lookout", packageName: "lookout-cli" });
    const handler = handlerOn(here);

    await catalogOnceFetched(handler);
    const { agents } = await statusOf(handler);

    expect(agents).toContainEqual(
      expect.objectContaining({
        hasSettings: true,
        id: "lookout",
        name: "Lookout",
      })
    );
    const settings = await settingsOf(handler, "lookout");
    expect(settings).toMatchObject({
      kind: "ready",
      settings: [{ category: "model" }, { category: "thought_level" }],
    });
  });

  it("runs Claude Code through its ACP adapter once the adapter is installed", async () => {
    const here = machine();
    installPackage(here, {
      command: "claude-agent-acp",
      packageName: join("@agentclientprotocol", "claude-agent-acp"),
    });
    const handler = handlerOn(here);

    const catalog = await catalogOnceFetched(handler);
    const { agents } = await statusOf(handler);

    expect(agents).toContainEqual(
      expect.objectContaining({ hasSettings: true, id: "claude" })
    );
    expect(agents.map(({ id }) => id)).not.toContain("claude-acp");
    expect(catalog.map(({ id }) => id)).not.toContain("claude-acp");
    const settings = await settingsOf(handler, "claude");
    expect(settings).toMatchObject({
      kind: "ready",
      settings: [{ category: "model" }, { category: "thought_level" }],
    });
  });
});

describe("Claude Code through its ACP adapter, left on its defaults", () => {
  it("runs at low effort when nothing was chosen", async () => {
    const claude = fakeAcpAgent(sandbox, ["--config-options"]);
    const here = machine();
    here.env.FAKE_ACP_REPLY = JSON.stringify({ items: [], removed: [] });
    installPackage(here, {
      agent: claude,
      command: "claude-agent-acp",
      packageName: join("@agentclientprotocol", "claude-agent-acp"),
    });
    const handler = handlerOn(here);
    const { id } = await recordedSession(handler);

    await analyzedSession(
      await handler(
        routeRequest("/voice/analysis", {
          agent: "claude",
          images: VOICE_MAX_IMAGES,
          session: id,
        })
      )
    );
    const settings = await settingsOf(handler, "claude");

    expect(chosenBeforePrompt(claude, "effort")).toStrictEqual(["low"]);
    expect(settings).toMatchObject({
      kind: "ready",
      settings: [
        { category: "model" },
        { category: "thought_level", value: "low" },
      ],
    });
  });
});

/** Installs `agent` as the built-in agent run by `command`, at its path override. */
function builtInOn(here: Machine, command: string, agent: FakeAcpAgent): void {
  here.env[`RETOUCHE_${command.toUpperCase()}_PATH`] = writeAgentScript(
    join(here.bin, command),
    agent
  );
}

describe("Mastra Code through its own ACP", () => {
  it("writes the cards over ACP in fast mode once `mastracode --acp` answers", async () => {
    const mastra = fakeAcpAgent(sandbox, ["--config-options"]);
    const here = machine();
    here.env.FAKE_ACP_REPLY = JSON.stringify({ items: [], removed: [] });
    builtInOn(here, "mastracode", mastra);
    const handler = handlerOn(here);
    const { id } = await recordedSession(handler);

    await analyzedSession(
      await handler(
        routeRequest("/voice/analysis", {
          agent: "mastracode",
          images: VOICE_MAX_IMAGES,
          session: id,
        })
      )
    );

    expect(chosenBeforePrompt(mastra, "mode")).toStrictEqual(["fast"]);
  });

  it("says to run `mastracode login` when no provider is signed in", async () => {
    const here = machine();
    builtInOn(here, "mastracode", fakeAcpAgent(sandbox, ["--auth"]));

    const settings = await settingsOf(handlerOn(here), "mastracode");

    expect(settings).toMatchObject({ kind: "signed-out" });
    expect(JSON.stringify(settings)).toContain("`mastracode login`");
  });
});

describe("Oh My Pi through its own ACP", () => {
  it("lists Oh My Pi as an agent that edits once `omp acp` answers", async () => {
    const here = machine();
    builtInOn(here, "omp", fakeAcpAgent(sandbox, ["--config-options"]));

    const { agents } = await statusOf(handlerOn(here));

    expect(agents).toContainEqual(
      expect.objectContaining({ id: "omp", kind: "acp", name: "Oh My Pi" })
    );
  });

  it("says to run `omp login` when no provider is signed in", async () => {
    const here = machine();
    builtInOn(here, "omp", fakeAcpAgent(sandbox, ["--auth"]));

    const settings = await settingsOf(handlerOn(here), "omp");

    expect(settings).toMatchObject({ kind: "signed-out" });
    expect(JSON.stringify(settings)).toContain("`omp login`");
  });
});

function keepRegistry(
  { data }: Machine,
  kept: { fetchedAt: number; url: string }
): void {
  const cache = join(data, "retouche", "acp-registry.json");
  mkdirSync(dirname(cache), { recursive: true });
  writeFileSync(
    cache,
    JSON.stringify({ ...kept, registry: { agents: [BINNY] } })
  );
}

describe("the registry kept between runs", () => {
  it("asks the registry at most once a day, keeping what it got", async () => {
    const here = machine();
    const before = hits;
    await catalogOnceFetched(handlerOn(here));
    await catalogOnceFetched(handlerOn(here));

    expect(hits).toBe(before + 1);
  });

  it("keeps the last registry it got while offline", async () => {
    const offline = "http://127.0.0.1:9/registry.json";
    const here = machine(offline);
    keepRegistry(here, { fetchedAt: 0, url: offline });

    const catalog = await catalogOnceFetched(handlerOn(here));

    expect(catalog.map(({ id }) => id)).toStrictEqual(["binny"]);
  });

  it("asks the registry it is pointed at today, over one kept from another address", async () => {
    const here = machine();
    keepRegistry(here, {
      fetchedAt: Date.now(),
      url: "https://registry.example/registry.json",
    });
    const before = hits;

    const catalog = await catalogOnceFetched(handlerOn(here));

    expect(catalog.map(({ id }) => id)).toContain("zed-agent");
    expect(hits).toBe(before + 1);
  });

  it("lists nothing from the registry when turned off", async () => {
    const here = machine("off");
    const before = hits;

    const { catalog } = await statusOf(handlerOn(here));

    expect(catalog).toStrictEqual([]);
    expect(hits).toBe(before);
    expect(existsSync(join(here.data, "retouche"))).toBeFalsy();
  });
});
