// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { ENDPOINTS, statusSchema } from "../../../../../protocol";
import { agentSettingsSchema } from "../../../../../voice/analysis-wire";
import { createRouteHandler, type RouteHandler } from "../../../../handler";
import {
  routeRequest,
  sandboxEnv,
  VOICE_STATUS,
  writeFakeAgent,
} from "../../../__tests__/voice-fixture";
import type { AcpAgentConfig } from "../../../voice-options";
import { type FakeFlag, fakeAcpAgent } from "./fake-acp-agent";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-acp-settings-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function handlerWith(agents: AcpAgentConfig[]): RouteHandler {
  const claude = writeFakeAgent(sandbox, "claude", { stdout: [] });
  return createRouteHandler(
    { root: sandbox, voice: { agents } },
    { ...sandboxEnv(sandbox), RETOUCHE_CLAUDE_PATH: claude.path }
  );
}

async function settingsOf(
  handler: RouteHandler,
  agent: string,
  model?: string
) {
  const query = new URLSearchParams(
    model === undefined ? { agent } : { agent, model }
  );
  const response = await handler(
    routeRequest(`${ENDPOINTS.voiceAgent}?${query}`)
  );
  return {
    response,
    settings: agentSettingsSchema.safeParse(await response.json()),
  };
}

async function fakeSettings(flags: FakeFlag[], model?: string) {
  const agent = fakeAcpAgent(sandbox, flags);
  const { settings } = await settingsOf(
    handlerWith([agent.config]),
    "fake-agent",
    model
  );
  return { agent, settings: settings.data };
}

describe("choosing how an ACP agent runs", () => {
  it("offers the models and efforts the agent lists, but not its modes", async () => {
    const { agent, settings } = await fakeSettings(["--config-options"]);

    expect(settings).toStrictEqual({
      kind: "ready",
      settings: [
        expect.objectContaining({
          category: "model",
          options: [
            expect.objectContaining({ value: "fake-small" }),
            expect.objectContaining({ value: "fake-large" }),
          ],
          value: "fake-small",
        }),
        expect.objectContaining({ category: "thought_level", value: "medium" }),
      ],
    });
    expect(agent.running()).toBeFalsy();
  });

  it("offers the models of an agent that lists them the older way", async () => {
    const { settings } = await fakeSettings(["--model"]);

    expect(settings).toMatchObject({
      kind: "ready",
      settings: [
        {
          category: "model",
          options: [{ value: "fake-model-1" }, { value: "fake-model-2" }],
          value: "fake-model-1",
        },
      ],
    });
  });
});

describe("an ACP agent that stops before listing its settings", () => {
  it("says why, from what it printed", async () => {
    const { settings } = await fakeSettings(["--dies-opening"]);

    expect(settings).toStrictEqual({
      error: "Fake Agent stopped: Unknown option --acp",
      kind: "failed",
    });
  });
});

describe("choosing a model of an ACP agent", () => {
  it("offers the efforts of the model asked about", async () => {
    const { settings } = await fakeSettings(["--config-options"], "fake-large");

    expect(settings).toMatchObject({
      kind: "ready",
      settings: [
        { category: "model", value: "fake-large" },
        {
          category: "thought_level",
          options: [
            { value: "low" },
            { value: "medium" },
            { value: "high" },
            { value: "max" },
          ],
        },
      ],
    });
  });

  it("asks the agent only once a while for each model", async () => {
    const agent = fakeAcpAgent(sandbox, ["--config-options"]);
    const handler = handlerWith([agent.config]);
    await settingsOf(handler, "fake-agent");
    await settingsOf(handler, "fake-agent");
    await settingsOf(handler, "fake-agent", "fake-large");

    const opened = agent
      .received()
      .filter((message) => message.method === "session/new");
    expect(opened).toHaveLength(2);
  });
});

describe("an ACP agent whose settings can't be read", () => {
  it("says when the agent needs signing in first", async () => {
    const { settings } = await fakeSettings(["--auth"]);

    expect(settings?.kind).toBe("signed-out");
  });

  it("says when the agent stops before opening a session", async () => {
    const handler = handlerWith([
      {
        args: ["-e", "process.exit(2)"],
        command: process.execPath,
        kind: "acp",
        name: "Fake Agent",
      },
    ]);

    const { settings } = await settingsOf(handler, "fake-agent");
    expect(settings.data?.kind).toBe("failed");
  });

  it("says when an agent run through its own command line can't list its models", async () => {
    const { settings } = await settingsOf(handlerWith([]), "claude");
    const answer = settings.data;

    expect(answer?.kind === "failed" ? answer.error : null).toMatch(
      /^Claude Code didn't list its models/u
    );
  });
});

describe("which agents have settings", () => {
  it("answers not found for an agent that is not here, and rejects an unnamed one", async () => {
    const handler = handlerWith([]);

    const missing = await settingsOf(handler, "nobody");
    const unnamed = await settingsOf(handler, "");
    expect(missing.response.status).toBe(404);
    expect(unnamed.response.status).toBe(400);
  });

  it("marks in the status which agents have settings", async () => {
    const agent = fakeAcpAgent(sandbox, []);
    const handler = handlerWith([agent.config]);

    const response = await handler(routeRequest(VOICE_STATUS));
    const { agents } = statusSchema.parse(await response.json());
    expect(
      agents.map(({ hasSettings, id }) => [id, hasSettings])
    ).toStrictEqual([
      ["claude", true],
      ["fake-agent", true],
    ]);
  });
});
