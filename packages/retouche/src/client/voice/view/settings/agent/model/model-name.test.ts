import { describe, expect, it } from "vitest";

import { modelIdentity } from "./model-name";

function identityOf(id: string, name = id, agentId = "mastracode") {
  return modelIdentity(id, name, agentId);
}

describe("a model's name and maker", () => {
  it("reads a provider-prefixed id as the model's name, made by that provider", () => {
    expect(identityOf("anthropic/claude-opus-4-5-20251101")).toStrictEqual({
      lab: "anthropic",
      name: "Claude Opus 4.5",
    });
    expect(identityOf("openai/gpt-5-mini")).toStrictEqual({
      lab: "openai",
      name: "GPT-5 mini",
    });
  });

  it("names the maker behind a host", () => {
    expect(identityOf("openrouter/meta-llama/some-model").lab).toBe("meta");
  });

  it("keeps an agent's own name for a model", () => {
    expect(identityOf("default", "Default (recommended)")).toStrictEqual({
      lab: undefined,
      name: "Default (recommended)",
    });
    expect(identityOf("opus", "Opus").lab).toBe("anthropic");
  });

  it("credits a single-maker agent's unnamed models to that maker", () => {
    expect(identityOf("default", "Default", "claude").lab).toBe("anthropic");
    expect(identityOf("default", "Default", "mastracode").lab).toBeUndefined();
  });
});
