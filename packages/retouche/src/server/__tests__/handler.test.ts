// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { version } from "../../../package.json";
import {
  EDITORS,
  REQUEST_HEADER,
  ROUTE_BASE,
  statusSchema,
} from "../../protocol";
import { createRoute } from "../adapters/next";
import { createRouteHandler } from "../handler";
import type { RouteEnv, ServerOptions } from "../options";
import { VOICE_STATUS, writeFakeAgent } from "../voice/__tests__/voice-fixture";
import { PAIR_TOKEN } from "./route-pairing";

const ORIGIN = "http://localhost:3000";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-handler-"));

function routeRequest(path: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  if (!headers.has(REQUEST_HEADER)) {
    headers.set(REQUEST_HEADER, PAIR_TOKEN);
  }
  if (!headers.has("sec-fetch-site")) {
    headers.set("sec-fetch-site", "same-origin");
  }
  return new Request(`${ORIGIN}${ROUTE_BASE}${path}`, { ...init, headers });
}

beforeAll(() => {
  execFileSync("git", ["init", "--quiet"], { cwd: sandbox });
  mkdirSync(join(sandbox, "src"));
  writeFileSync(
    join(sandbox, "src", "Hero.tsx"),
    'export const Hero = () => (\n  <Text className="text-lg">Hi</Text>\n);\n'
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

describe("request guard", () => {
  const handler = createRouteHandler({ root: sandbox }, {});

  it("rejects requests without the Retouche header", async () => {
    const response = await handler(
      new Request(`${ORIGIN}${ROUTE_BASE}/status`)
    );
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toHaveProperty("error");
  });

  it("rejects cross-site browser requests", async () => {
    const response = await handler(
      routeRequest("/status", { headers: { "sec-fetch-site": "cross-site" } })
    );
    expect(response.status).toBe(403);
  });

  it("rejects a non-browser caller on a loopback Host that omits Sec-Fetch-Site", async () => {
    const response = await handler(
      new Request(`${ORIGIN}${ROUTE_BASE}/source?file=src/Hero.tsx`, {
        headers: { host: "localhost:3000", [REQUEST_HEADER]: "1" },
      })
    );
    expect(response.status).toBe(403);
  });

  it("rejects a rebound hostname even when it looks same-origin", async () => {
    const response = await handler(
      new Request(`http://evil.test:3000${ROUTE_BASE}/status`, {
        headers: { [REQUEST_HEADER]: "1", "sec-fetch-site": "same-origin" },
      })
    );
    expect(response.status).toBe(403);
  });
});

async function statusOn(
  origin: string,
  env: RouteEnv,
  options: ServerOptions = {}
): Promise<number> {
  const handler = createRouteHandler({ ...options, root: sandbox }, env);
  const response = await handler(
    new Request(`${origin}${ROUTE_BASE}/status`, {
      headers: { [REQUEST_HEADER]: PAIR_TOKEN },
    })
  );
  return response.status;
}

describe("dev hostnames besides localhost", () => {
  it("answers every name RETOUCHE_HOSTS lists, comma-separated, and no other", async () => {
    const env = { RETOUCHE_HOSTS: "app.test, Admin.Test" };

    await expect(statusOn("http://app.test:3000", env)).resolves.toBe(200);
    await expect(statusOn("http://admin.test:3000", env)).resolves.toBe(200);
    await expect(statusOn("http://other.test:3000", env)).resolves.toBe(403);
  });

  it("answers a name copied with its scheme and port", async () => {
    const env = { RETOUCHE_HOSTS: "http://app.test:5173/" };

    await expect(statusOn("http://app.test:5173", env)).resolves.toBe(200);
  });

  it("answers the subdomains of a name written the way Vite and Next.js write them", async () => {
    const options = { allowedHosts: [".vite.test", "*.next.test"] };

    await expect(statusOn("http://vite.test", {}, options)).resolves.toBe(200);
    await expect(statusOn("http://a.vite.test", {}, options)).resolves.toBe(
      200
    );
    await expect(statusOn("http://a.next.test", {}, options)).resolves.toBe(
      200
    );
    await expect(statusOn("http://next.test", {}, options)).resolves.toBe(403);
    await expect(statusOn("http://avite.test", {}, options)).resolves.toBe(403);
  });

  it("answers the team's names in allowedHosts and a developer's own in RETOUCHE_HOSTS", async () => {
    const env = { RETOUCHE_HOSTS: "mine.test" };
    const options = { allowedHosts: ["team.test"] };

    await expect(statusOn("http://team.test", env, options)).resolves.toBe(200);
    await expect(statusOn("http://mine.test", env, options)).resolves.toBe(200);
  });

  it("names the refused hostname and where to add it", async () => {
    const handler = createRouteHandler({ root: sandbox }, {});
    const response = await handler(
      new Request(`http://app.test:3000${ROUTE_BASE}/status`, {
        headers: { [REQUEST_HEADER]: PAIR_TOKEN },
      })
    );

    await expect(response.json()).resolves.toStrictEqual({
      error:
        "Retouche does not answer on app.test. Add it to RETOUCHE_HOSTS or allowedHosts.",
    });
  });

  it.each(["my app.test", "*", "**.app.test"])(
    "refuses to start on %s, which it cannot match",
    (name) => {
      expect(() =>
        createRouteHandler({ root: sandbox }, { RETOUCHE_HOSTS: name })
      ).toThrow(`Retouche cannot read "${name}" as a hostname`);
    }
  );
});

describe("the editor code opens in", () => {
  it.each(EDITORS)(
    "opens code in %s when RETOUCHE_EDITOR names it",
    async (editor) => {
      const handler = createRouteHandler(
        { root: sandbox },
        { RETOUCHE_EDITOR: ` ${editor.toUpperCase()} ` }
      );
      const response = await handler(routeRequest("/status"));

      expect(statusSchema.parse(await response.json()).editor).toBe(editor);
    }
  );

  it("refuses to start on an editor it cannot open, naming the ones it can", () => {
    expect(() =>
      createRouteHandler({ root: sandbox }, { RETOUCHE_EDITOR: "code" })
    ).toThrow(
      'Retouche cannot open code in "code": set RETOUCHE_EDITOR to cursor, vscode, webstorm, windsurf, zed.'
    );
  });
});

describe("route endpoints", () => {
  it("reports the editor, the coding agents installed and its own release", async () => {
    const missing = join(sandbox, "missing-agent");
    const handler = createRouteHandler(
      { root: sandbox },
      {
        RETOUCHE_CLAUDE_PATH: missing,
        RETOUCHE_CODEX_PATH: missing,
        RETOUCHE_MASTRACODE_PATH: missing,
        RETOUCHE_OMP_PATH: missing,
        RETOUCHE_EDITOR: "cursor",
      }
    );
    const response = await handler(routeRequest("/status"));
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toStrictEqual({
      agents: [],
      catalog: [],
      editor: "cursor",
      follow: null,
      isListing: false,
      marker: "retouche",
      transcribers: [],
      version,
    });
  });

  it("reads a call site's file with the JSX element marked", async () => {
    const handler = createRouteHandler({ root: sandbox }, {});
    const response = await handler(
      routeRequest("/source?file=src/Hero.tsx&line=2&column=2")
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      elementLines: { end: 2, start: 2 },
      line: 2,
      path: "src/Hero.tsx",
    });
  });

  it("refuses other methods", async () => {
    const handler = createRouteHandler({ root: sandbox }, {});
    const response = await handler(routeRequest("/status", { method: "POST" }));
    expect(response.status).toBe(405);
  });

  it("answers unknown endpoints with a JSON 404", async () => {
    const handler = createRouteHandler({ root: sandbox }, {});
    const response = await handler(routeRequest("/unknown"));
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toHaveProperty("error");
  });
});

describe("voice options", () => {
  it("fails at startup on voice agents that share a name or take a built-in's", () => {
    const endpoint = {
      baseUrl: "http://127.0.0.1:11434/v1",
      kind: "endpoint",
      model: "llama3.2",
      name: "Ollama",
    } as const;
    expect(() =>
      createRouteHandler(
        { root: sandbox, voice: { agents: [endpoint, endpoint] } },
        {}
      )
    ).toThrow(Error);
    expect(() =>
      createRouteHandler(
        {
          root: sandbox,
          voice: { agents: [{ ...endpoint, name: "Claude" }] },
        },
        {}
      )
    ).toThrow(Error);
  });

  it("fails at startup on a transcriber without a usable address", () => {
    expect(() =>
      createRouteHandler(
        {
          root: sandbox,
          voice: {
            transcriber: { baseUrl: "not a url", model: "m", name: "Nova" },
          },
        },
        {}
      )
    ).toThrow(Error);
  });
});

function stubRouteData(): void {
  vi.stubEnv("RETOUCHE_ACP_REGISTRY", "off");
  vi.stubEnv("XDG_DATA_HOME", join(sandbox, "data"));
}

describe("Next route", () => {
  const route = createRoute({ root: sandbox });

  beforeEach(stubRouteData);

  it("answers with an empty 404 outside next dev", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const response = await route.GET(routeRequest("/status"));
    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe("");
  });

  it("serves the route under next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const response = await route.GET(routeRequest("/status"));
    expect(response.status).toBe(200);
  });

  it("tells the overlay why it can't start on options it can't read", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RETOUCHE_EDITOR", "code");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const misconfigured = createRoute({ root: sandbox });

    const response = await misconfigured.GET(routeRequest("/status"));
    logged.mockRestore();

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toStrictEqual({
      error:
        'Retouche cannot open code in "code": set RETOUCHE_EDITOR to cursor, vscode, webstorm, windsurf, zed.',
    });
  });
});

describe("Next route requests", () => {
  const route = createRoute({ root: sandbox });

  beforeEach(stubRouteData);

  it("accepts posted voice requests under next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const response = await route.POST(
      routeRequest("/voice/session", {
        body: JSON.stringify({
          kind: "create",
          language: "en-US",
          origin: ORIGIN,
          startedAt: 1,
        }),
        method: "POST",
      })
    );
    expect(response.status).toBe(200);
  });

  it("refuses posted bodies over the size limit under next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const response = await route.POST(
      routeRequest("/voice/session", {
        body: " ".repeat(26 * 1024 * 1024),
        method: "POST",
      })
    );
    expect(response.status).toBe(413);
  });
});

describe("Next route environment", () => {
  beforeEach(stubRouteData);

  it("keeps RETOUCHE_ variables next dev loaded from .env.local and hands no other to a spawned agent", async () => {
    const project = mkdtempSync(join(tmpdir(), "retouche-next-env-"));
    writeFileSync(
      join(project, ".env.local"),
      "DATABASE_URL=postgres://secret\nRETOUCHE_EDITOR=zed\n"
    );
    const fake = writeFakeAgent(project, "claude", { stdout: [] });
    const missing = join(project, "missing-agent");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("XDG_CONFIG_HOME", project);
    vi.stubEnv("RETOUCHE_CLAUDE_PATH", fake.path);
    vi.stubEnv("RETOUCHE_CODEX_PATH", missing);
    vi.stubEnv("RETOUCHE_MASTRACODE_PATH", missing);
    vi.stubEnv("RETOUCHE_OMP_PATH", missing);
    vi.stubEnv("DATABASE_URL", "postgres://secret");
    vi.stubEnv("RETOUCHE_EDITOR", "zed");

    const response = await createRoute({ root: project }).GET(
      routeRequest(VOICE_STATUS)
    );
    const { editor } = statusSchema.parse(await response.json());

    expect(editor).toBe("zed");
    // The status may answer before a slow machine has started the agent.
    await vi.waitFor(() => {
      expect(fake.calls()).not.toStrictEqual([]);
    }, 10_000);
    const [call] = fake.calls();
    rmSync(project, { force: true, recursive: true });
    expect(call?.env).toContain("PATH");
    expect(call?.env).not.toContain("DATABASE_URL");
  });
});
