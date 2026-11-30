// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { VoiceRunStep } from "../../../../voice/analysis-wire";
import {
  type FakeEndpoint,
  startEndpoint,
} from "../../__tests__/endpoint-fixture";
import type { BackendReply } from "../../agents/agent-backend";
import { createEndpointBackend } from "../endpoint-backend";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-endpoint-usage-"));
const FEEDBACK = { items: [{ detail: "Make the title bigger.", id: null }] };
const endpoints: FakeEndpoint[] = [];

afterAll(async () => {
  await Promise.all(
    endpoints.map(async (endpoint) => {
      await endpoint.close();
    })
  );
  rmSync(sandbox, { force: true, recursive: true });
});

type ChatUsage = Record<string, number | Record<string, number>>;

interface EndpointRun {
  reply: BackendReply;
  steps: VoiceRunStep[];
}

async function runWith(usage?: ChatUsage): Promise<EndpointRun> {
  const endpoint = await startEndpoint({
    body: {
      choices: [
        {
          finish_reason: "stop",
          index: 0,
          message: { content: JSON.stringify(FEEDBACK), role: "assistant" },
        },
      ],
      id: "chatcmpl-1",
      object: "chat.completion",
      ...(usage !== undefined && { usage }),
    },
    status: 200,
  });
  endpoints.push(endpoint);
  const backend = createEndpointBackend(
    {
      baseUrl: endpoint.baseUrl,
      kind: "endpoint",
      model: "anthropic/claude-sonnet-4-5",
      name: "Gateway",
    },
    {}
  );
  const steps: VoiceRunStep[] = [];
  const reply = await backend.run({
    env: {},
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
  return { reply, steps };
}

describe("the tokens an OpenAI-compatible endpoint reports for a run", () => {
  it("come from its usage, with cached prompt tokens and no cost", async () => {
    const { reply } = await runWith({
      completion_tokens: 420,
      prompt_tokens: 5200,
      prompt_tokens_details: { cached_tokens: 4096 },
      total_tokens: 5620,
    });

    expect(reply).toStrictEqual({
      ok: true,
      output: FEEDBACK,
      usage: {
        cachedTokens: 4096,
        costUsd: null,
        inputTokens: 5200,
        outputTokens: 420,
      },
    });
  });

  it("leave the cache unknown when the endpoint does not say", async () => {
    const { reply } = await runWith({
      completion_tokens: 420,
      prompt_tokens: 5200,
    });

    expect(reply.usage).toStrictEqual({
      cachedTokens: null,
      costUsd: null,
      inputTokens: 5200,
      outputTokens: 420,
    });
  });

  it("are unknown when the endpoint reports none", async () => {
    const { reply } = await runWith();

    expect(reply.usage).toBeNull();
  });
});

describe("an OpenAI-compatible endpoint run as it happens", () => {
  it("names the configured model, then shows the answer once it arrives", async () => {
    const { steps } = await runWith();

    expect(steps).toStrictEqual([
      { kind: "model", model: "anthropic/claude-sonnet-4-5" },
      { kind: "answer", text: JSON.stringify(FEEDBACK) },
    ]);
  });
});
