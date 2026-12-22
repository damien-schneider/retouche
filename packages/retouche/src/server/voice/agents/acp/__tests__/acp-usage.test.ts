// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { BackendCall } from "../../agent-backend";
import { createAcpBackend } from "../acp-backend";
import { type FakeFlag, fakeAcpAgent } from "./fake-acp-agent";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-acp-usage-"));
const FEEDBACK = { items: [{ detail: "Make the title bigger.", id: null }] };

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function callFor(): BackendCall {
  return {
    env: { FAKE_ACP_REPLY: JSON.stringify(FEEDBACK) },
    onStep: () => {},
    prompt: {
      images: [],
      material: "Passage 1: the title is too small.",
      schemaJson: JSON.stringify({ type: "object" }),
      system: "You write feedback cards.",
    },
    settings: {},
    signal: new AbortController().signal,
    workdir: mkdtempSync(join(sandbox, "work-")),
  };
}

async function run(flags: FakeFlag[]) {
  const agent = fakeAcpAgent(sandbox, flags);
  return await createAcpBackend(agent.config).run(callFor());
}

describe("an ACP agent whose own error came back as an internal one", () => {
  it("fails with what went wrong", async () => {
    const reply = await run(["--internal-error"]);

    expect(reply).toMatchObject({
      error: "Fake Agent failed: Your plan has no credit left",
      ok: false,
    });
  });
});

describe("the tokens an ACP agent reports for a run", () => {
  it("come from its prompt answer, with the session's latest cost in dollars", async () => {
    const reply = await run(["--usage"]);

    expect(reply).toStrictEqual({
      ok: true,
      output: FEEDBACK,
      usage: {
        cachedTokens: 800,
        costUsd: 0.0123,
        inputTokens: 1200,
        outputTokens: 300,
      },
    });
  });

  it("are unknown when the agent reports none", async () => {
    const reply = await run([]);

    expect(reply.usage).toBeNull();
  });
});
