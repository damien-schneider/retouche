// @vitest-environment node
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { startEndpoint } from "../../__tests__/endpoint-fixture";
import { callEndpoint } from "../endpoint-call";

describe("an endpoint that can't be reached", () => {
  it("fails with the address and what the network said", async () => {
    const { baseUrl, close } = await startEndpoint(null);
    await close();

    const reply = await callEndpoint({
      answer: z.unknown(),
      body: "{}",
      config: { baseUrl, model: "llama", name: "Local model" },
      key: null,
      path: "/chat/completions",
      signal: new AbortController().signal,
    });

    expect(reply).toStrictEqual({
      error: `Local model could not reach ${baseUrl} (ECONNREFUSED).`,
      ok: false,
    });
  });
});
