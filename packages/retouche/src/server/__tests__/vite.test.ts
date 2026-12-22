// @vitest-environment node

import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import {
  createServer as createHttpServer,
  IncomingMessage,
  ServerResponse,
} from "node:http";
import { connect, Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { REQUEST_HEADER, ROUTE_BASE, statusSchema } from "../../protocol";
import { retouche } from "../adapters/vite";
import { machineAddresses } from "../guard/request-guard";
import { VOICE_STATUS, writeFakeAgent } from "../voice/__tests__/voice-fixture";
import { PAIR_TOKEN } from "./route-pairing";

// A real Claude Code, Codex, Mastra Code or Oh My Pi on this machine stays out of the tests.
const AGENT_PATH_ENVS = [
  "RETOUCHE_CLAUDE_PATH",
  "RETOUCHE_CODEX_PATH",
  "RETOUCHE_MASTRACODE_PATH",
  "RETOUCHE_OMP_PATH",
];

const sandbox = mkdtempSync(join(tmpdir(), "retouche-vite-"));
let server: ViteDevServer;

beforeAll(async () => {
  vi.stubEnv("RETOUCHE_ACP_REGISTRY", "off");
  vi.stubEnv("XDG_DATA_HOME", join(sandbox, "data"));
  server = await createServer({
    appType: "custom",
    configFile: false,
    logLevel: "silent",
    plugins: [retouche({ root: sandbox })],
    root: sandbox,
    server: { middlewareMode: true },
  });
});

afterAll(async () => {
  await server.close();
  rmSync(sandbox, { force: true, recursive: true });
});

interface PluginCall {
  body?: Buffer;
  host?: Record<string, string>;
  path?: string;
  remoteAddress?: string;
  target?: ViteDevServer;
}

interface PluginAnswer {
  body: string;
  status: number;
}

async function answerFrom(call: PluginCall): Promise<PluginAnswer> {
  const socket = new Socket();
  Object.defineProperty(socket, "remoteAddress", {
    value: call.remoteAddress ?? "127.0.0.1",
  });
  const request = new IncomingMessage(socket);
  request.method = call.body === undefined ? "GET" : "POST";
  request.url = `${ROUTE_BASE}${call.path ?? "/status"}`;
  if (call.body !== undefined) {
    request.unshift(call.body);
    request.push(null);
  }
  request.headers = {
    ...(call.host ?? { host: "localhost:5173" }),
    [REQUEST_HEADER]: PAIR_TOKEN,
    "sec-fetch-site": "same-origin",
  };
  const response = new ServerResponse(request);
  const chunks: Buffer[] = [];
  vi.spyOn(response, "write").mockImplementation((chunk: Uint8Array) => {
    chunks.push(Buffer.from(chunk));
    return true;
  });
  const end = vi.spyOn(response, "end");
  (call.target ?? server).middlewares(request, response);
  await vi.waitFor(() => {
    expect(end).toHaveBeenCalledWith();
  });
  return {
    body: Buffer.concat(chunks).toString("utf-8"),
    status: response.statusCode,
  };
}

async function statusFrom(
  remoteAddress: string,
  call: PluginCall = {}
): Promise<number> {
  const { status } = await answerFrom({ ...call, remoteAddress });
  return status;
}

describe("retouche vite plugin", () => {
  it("refuses a peer on the network even when it sends every browser header", async () => {
    await expect(statusFrom("192.168.1.23")).resolves.toBe(403);
  });

  it("answers the same machine over IPv4, IPv6 and mapped IPv4", async () => {
    await expect(statusFrom("127.0.0.1")).resolves.toBe(200);
    await expect(statusFrom("::1")).resolves.toBe(200);
    await expect(statusFrom("::ffff:127.0.0.1")).resolves.toBe(200);
  });

  it("answers every address this machine's network interfaces report", async () => {
    const own = [...machineAddresses()];
    await expect(
      Promise.all(own.map(async (address) => await statusFrom(address)))
    ).resolves.toStrictEqual(own.map(() => 200));
  });

  it("refuses a mapped non-loopback IPv4 peer", async () => {
    await expect(statusFrom("::ffff:10.0.0.4")).resolves.toBe(403);
  });

  it("checks the hostname of a page on https, which HTTP/2 sends in :authority", async () => {
    const { body, status } = await answerFrom({
      host: { ":authority": "app.test:5173" },
    });

    expect(status).toBe(403);
    expect(body).toContain("does not answer on app.test");
  });

  it("hands posted bodies to the route", async () => {
    const body = Buffer.from(
      JSON.stringify({
        kind: "create",
        language: "en-US",
        origin: "http://localhost:5173",
        startedAt: 1,
      })
    );
    await expect(
      statusFrom("127.0.0.1", { body, path: "/voice/session" })
    ).resolves.toBe(200);
  });
});

describe("a body over the size limit", () => {
  it("refuses bodies over the size limit", async () => {
    const body = Buffer.alloc(26 * 1024 * 1024, 32);
    await expect(
      statusFrom("127.0.0.1", { body, path: "/voice/session" })
    ).resolves.toBe(413);
  });

  it("stops listening to a client still sending a body it refused", async () => {
    const listener = createHttpServer(server.middlewares);
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const { port } = z.object({ port: z.number() }).parse(listener.address());
    const client = connect(port, "127.0.0.1");
    client.on("error", () => {});
    client.write(
      [
        `POST ${ROUTE_BASE}/voice/session HTTP/1.1`,
        "Host: localhost:5173",
        `${REQUEST_HEADER}: ${PAIR_TOKEN}`,
        "Sec-Fetch-Site: same-origin",
        `Content-Length: ${100 * 1024 * 1024}`,
        "",
        "",
      ].join("\r\n")
    );
    client.write(Buffer.alloc(26 * 1024 * 1024, 32));
    await vi.waitFor(
      () => {
        expect(client.destroyed).toBeTruthy();
      },
      { timeout: 5000 }
    );
    listener.close();
  });
});

describe("a page reloaded while it uploads", () => {
  it("ends the request without raising an error in the dev server", async () => {
    const raised = vi.fn<() => void>();
    const closed = vi.fn<() => void>();
    const listener = createHttpServer((request, response) => {
      response.once("close", closed);
      server.middlewares(request, response, raised);
    });
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const { port } = z.object({ port: z.number() }).parse(listener.address());
    const client = connect(port, "127.0.0.1");
    client.write(
      `POST ${ROUTE_BASE}/voice/session HTTP/1.1\r\nHost: localhost:5173\r\nContent-Length: 1000\r\n\r\npartial`
    );
    await once(listener, "request");
    client.destroy();
    await vi.waitFor(() => {
      expect(closed).toHaveBeenCalledOnce();
    });
    await sleep(20);
    listener.close();

    expect(raised).not.toHaveBeenCalled();
  });
});

describe("retouche vite plugin options", () => {
  it("refuses to start with invalid voice options", async () => {
    const agent = {
      baseUrl: "http://127.0.0.1:1234/v1",
      kind: "endpoint",
      model: "qwen3",
      name: "LM Studio",
    } as const;
    await expect(
      createServer({
        appType: "custom",
        configFile: false,
        logLevel: "silent",
        plugins: [
          retouche({ root: sandbox, voice: { agents: [agent, agent] } }),
        ],
        root: sandbox,
        server: { middlewareMode: true },
      })
    ).rejects.toThrow(Error);
  });
});

describe("keys kept in the project's env files", () => {
  it("reads a key from .env.local that the voice options name", async () => {
    const project = mkdtempSync(join(tmpdir(), "retouche-vite-env-"));
    writeFileSync(join(project, ".env.local"), "SPEECH_TEST_KEY=from-file\n");
    vi.stubEnv("RETOUCHE_ACP_REGISTRY", "off");
    vi.stubEnv("XDG_CONFIG_HOME", project);
    vi.stubEnv("XDG_DATA_HOME", join(project, "data"));
    for (const agentPath of AGENT_PATH_ENVS) {
      vi.stubEnv(agentPath, join(project, "missing-agent"));
    }
    const transcriber = {
      apiKeyEnv: "SPEECH_TEST_KEY",
      baseUrl: "https://speech.example/v1",
      model: "whisper",
      name: "Speech",
    };
    const target = await createServer({
      appType: "custom",
      configFile: false,
      logLevel: "silent",
      plugins: [retouche({ root: project, voice: { transcriber } })],
      root: project,
      server: { middlewareMode: true },
    });
    const { body } = await answerFrom({ path: VOICE_STATUS, target });
    await target.close();
    vi.unstubAllEnvs();
    rmSync(project, { force: true, recursive: true });

    expect(statusSchema.parse(JSON.parse(body)).transcribers).toContainEqual(
      expect.objectContaining({ name: "Speech", source: "config" })
    );
  });
});

describe("the app's own secrets under Vite", () => {
  it("never hands a spawned agent the app's env file variables a framework copied into process.env", async () => {
    const project = mkdtempSync(join(tmpdir(), "retouche-vite-env-"));
    writeFileSync(
      join(project, ".env.local"),
      "DATABASE_URL=postgres://secret\nOPENAI_API_KEY=sk-app\n"
    );
    const fake = writeFakeAgent(project, "claude", { stdout: [] });
    vi.stubEnv("RETOUCHE_ACP_REGISTRY", "off");
    vi.stubEnv("XDG_CONFIG_HOME", project);
    vi.stubEnv("XDG_DATA_HOME", join(project, "data"));
    for (const agentPath of AGENT_PATH_ENVS) {
      vi.stubEnv(agentPath, join(project, "missing-agent"));
    }
    vi.stubEnv("RETOUCHE_CLAUDE_PATH", fake.path);
    vi.stubEnv("DATABASE_URL", "postgres://secret");
    vi.stubEnv("OPENAI_API_KEY", "sk-app");
    const target = await createServer({
      appType: "custom",
      configFile: false,
      logLevel: "silent",
      plugins: [retouche({ root: project })],
      root: project,
      server: { middlewareMode: true },
    });
    await answerFrom({ path: VOICE_STATUS, target });
    await target.close();
    vi.unstubAllEnvs();
    const [call] = fake.calls();
    rmSync(project, { force: true, recursive: true });

    expect(call?.env).toContain("PATH");
    expect(call?.env).not.toContain("DATABASE_URL");
    expect(call?.env).not.toContain("OPENAI_API_KEY");
  });
});
