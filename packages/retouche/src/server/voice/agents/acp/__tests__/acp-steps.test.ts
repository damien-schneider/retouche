// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { VoiceRunStep } from "../../../../../voice/analysis-wire";
import { createAcpBackend } from "../acp-backend";
import { type FakeFlag, fakeAcpAgent } from "./fake-acp-agent";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-acp-steps-"));
const FEEDBACK = { items: [{ detail: "Make the title bigger.", id: null }] };

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

async function stepsOf(flags: FakeFlag[]): Promise<VoiceRunStep[]> {
  const steps: VoiceRunStep[] = [];
  const agent = fakeAcpAgent(sandbox, flags);
  const reply = await createAcpBackend(agent.config).run({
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
    settings: {},
    signal: new AbortController().signal,
    workdir: mkdtempSync(join(sandbox, "work-")),
  });
  expect(reply).toMatchObject({ ok: true, output: FEEDBACK });
  return steps;
}

describe("an ACP agent run as it happens", () => {
  it("names the model the session runs on before anything else", async () => {
    const steps = await stepsOf(["--model"]);

    expect(steps[0]).toStrictEqual({ kind: "model", model: "fake-model-1" });
  });

  it("names no model when the session does not say", async () => {
    const steps = await stepsOf([]);

    expect(steps.some((step) => step.kind === "model")).toBeFalsy();
  });

  it("follows each tool from start to its outcome, under its title", async () => {
    const steps = await stepsOf(["--tool-calls"]);
    const tools = steps.flatMap((step) => (step.kind === "tool" ? [step] : []));

    expect(tools.map(({ id, state }) => [id, state])).toStrictEqual([
      ["read-1", "running"],
      ["read-1", "running"],
      ["read-1", "done"],
      ["grep-1", "running"],
      ["grep-1", "failed"],
    ]);
    expect(tools.at(2)?.title).toStrictEqual(tools.at(0)?.title);
    expect(tools.at(-1)?.title).toStrictEqual(tools.at(-2)?.title);
  });

  it("keeps what each tool does from start to outcome", async () => {
    const steps = await stepsOf(["--tool-calls"]);
    const tools = steps.flatMap((step) => (step.kind === "tool" ? [step] : []));

    expect(tools.map(({ act }) => act)).toStrictEqual([
      "read",
      "read",
      "read",
      "search",
      "search",
    ]);
  });

  it("streams its thinking and its words, without the plan", async () => {
    const steps = await stepsOf([]);
    const kinds = new Set(steps.map(({ kind }) => kind));
    const answer = steps
      .map((step) => (step.kind === "answer" ? step.text : ""))
      .join("");

    expect([...kinds]).toStrictEqual(["thinking", "answer"]);
    expect(answer).toContain(JSON.stringify(FEEDBACK));
  });
});
