// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { AgentChoices } from "../../../../../protocol";
import type { VoiceRunStep } from "../../../../../voice/analysis-wire";
import { createAcpBackend } from "../acp-backend";
import {
  type FakeAcpAgent,
  type FakeFlag,
  fakeAcpAgent,
} from "./fake-acp-agent";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-acp-config-"));
const FEEDBACK = { items: [{ detail: "Make the title bigger.", id: null }] };

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

async function run(
  flags: FakeFlag[],
  options: { mode?: string; settings?: AgentChoices } = {}
) {
  const steps: VoiceRunStep[] = [];
  const agent = fakeAcpAgent(sandbox, flags);
  const reply = await createAcpBackend({
    ...agent.config,
    mode: options.mode,
  }).run({
    env: { FAKE_ACP_REPLY: JSON.stringify(FEEDBACK) },
    onStep: (step) => {
      steps.push(step);
    },
    prompt: {
      images: [],
      material: "Passage 1: the title is too small.",
      schemaJson: JSON.stringify({ type: "object" }),
      system: "You write feedback cards.",
    },
    settings: options.settings ?? {},
    signal: new AbortController().signal,
    workdir: mkdtempSync(join(sandbox, "work-")),
  });
  expect(reply).toMatchObject({ ok: true, output: FEEDBACK });
  return { agent, steps };
}

function paramsSent(agent: FakeAcpAgent, method: string): unknown[] {
  return agent
    .received()
    .filter((message) => message.method === method)
    .map(({ params }) => params);
}

function sentBeforePrompt(agent: FakeAcpAgent, method: string): boolean {
  const methods = agent.received().map((message) => message.method);
  const sent = methods.lastIndexOf(method);
  return sent !== -1 && sent < methods.indexOf("session/prompt");
}

describe("an ACP agent left to pick its own mode", () => {
  it("is put in its read-only mode before the prompt", async () => {
    const { agent } = await run(["--modes"]);

    expect(paramsSent(agent, "session/set_mode")).toStrictEqual([
      { modeId: "ask", sessionId: "s1" },
    ]);
    expect(sentBeforePrompt(agent, "session/set_mode")).toBeTruthy();
  });

  it("is put in its read-only mode when it lists modes among its options", async () => {
    const { agent } = await run(["--config-options"]);

    expect(paramsSent(agent, "session/set_config_option")).toStrictEqual([
      { configId: "mode", sessionId: "s1", value: "read-only" },
    ]);
    expect(sentBeforePrompt(agent, "session/set_config_option")).toBeTruthy();
  });

  it("keeps the mode the developer configured over its read-only one", async () => {
    const { agent } = await run(["--config-options"], { mode: "code" });

    expect(paramsSent(agent, "session/set_config_option")).toStrictEqual([
      { configId: "mode", sessionId: "s1", value: "code" },
    ]);
  });
});

describe("an ACP agent run with the developer's chosen settings", () => {
  it("switches model then effort before the prompt, and names the chosen model", async () => {
    const { agent, steps } = await run(["--config-options"], {
      settings: { model: "fake-large", thought_level: "high" },
    });

    expect(paramsSent(agent, "session/set_config_option")).toStrictEqual([
      { configId: "mode", sessionId: "s1", value: "read-only" },
      { configId: "model", sessionId: "s1", value: "fake-large" },
      { configId: "effort", sessionId: "s1", value: "high" },
    ]);
    expect(sentBeforePrompt(agent, "session/set_config_option")).toBeTruthy();
    expect(steps[0]).toStrictEqual({ kind: "model", model: "fake-large" });
  });

  it("sets an effort only the chosen model offers", async () => {
    const { agent } = await run(["--config-options"], {
      settings: { model: "fake-large", thought_level: "max" },
    });

    expect(paramsSent(agent, "session/set_config_option")).toContainEqual({
      configId: "effort",
      sessionId: "s1",
      value: "max",
    });
  });

  it("skips an effort the chosen model does not offer", async () => {
    const { agent } = await run(["--config-options"], {
      settings: { model: "fake-small", thought_level: "max" },
    });

    expect(paramsSent(agent, "session/set_config_option")).toStrictEqual([
      { configId: "mode", sessionId: "s1", value: "read-only" },
    ]);
  });

  it("leaves alone the settings it does not offer or already has", async () => {
    const { agent } = await run(["--config-options"], {
      settings: { model: "gpt-9", speed: "fast", thought_level: "medium" },
    });

    expect(paramsSent(agent, "session/set_config_option")).toStrictEqual([
      { configId: "mode", sessionId: "s1", value: "read-only" },
    ]);
  });

  it("switches an older agent's model through its model list", async () => {
    const { agent, steps } = await run(["--model"], {
      settings: { model: "fake-model-2" },
    });

    expect(paramsSent(agent, "session/set_model")).toStrictEqual([
      { modelId: "fake-model-2", sessionId: "s1" },
    ]);
    expect(sentBeforePrompt(agent, "session/set_model")).toBeTruthy();
    expect(steps[0]).toStrictEqual({ kind: "model", model: "fake-model-2" });
  });
});
