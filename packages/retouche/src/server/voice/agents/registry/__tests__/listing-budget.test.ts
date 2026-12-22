// @vitest-environment node
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { z } from "zod";

import { type RouteStatus, statusSchema } from "../../../../../protocol";
import { createRouteHandler, type RouteHandler } from "../../../../handler";
import { writeNodeCommand } from "../../../__tests__/platform";
import {
  routeRequest,
  sandboxEnv,
  VOICE_STATUS,
} from "../../../__tests__/voice-fixture";
import { fakeAcpAgent } from "../../acp/__tests__/fake-acp-agent";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-listing-"));

// The time the list may take, plus what a busy machine adds to it.
const SOON_MS = 2500;
const LATER = { timeout: 15_000 };

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

const HANGS = "setTimeout(() => {}, 30_000);";

function agentRunning(code: string): string {
  return writeNodeCommand(
    join(mkdtempSync(join(sandbox, "bin-")), "agent"),
    code
  );
}

function handlerWith(env: Record<string, string>): RouteHandler {
  return createRouteHandler(
    { root: sandbox },
    { ...sandboxEnv(sandbox), PATH: process.env.PATH ?? "", ...env }
  );
}

async function statusOf(handler: RouteHandler): Promise<RouteStatus> {
  const response = await handler(routeRequest(VOICE_STATUS));
  return statusSchema.parse(await response.json());
}

async function silentRegistry(): Promise<string> {
  const server = createServer(() => {});
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = z.object({ port: z.number() }).parse(server.address());
  return `http://127.0.0.1:${port}/registry.json`;
}

describe("the first page load while an agent or the network hangs", () => {
  it("lists what is known without waiting for either", async () => {
    const checks = join(sandbox, "checks.log");
    const handler = handlerWith({
      RETOUCHE_ACP_REGISTRY: await silentRegistry(),
      RETOUCHE_CLAUDE_PATH: agentRunning(
        `require("node:fs").appendFileSync(${JSON.stringify(checks)}, "check\\n");\n${HANGS}`
      ),
      RETOUCHE_OMP_PATH: agentRunning(HANGS),
    });
    const start = performance.now();

    const [first, second] = await Promise.all([
      statusOf(handler),
      statusOf(handler),
    ]);

    expect(performance.now() - start).toBeLessThan(SOON_MS);
    expect(first.agents).toMatchObject([{ id: "claude", state: "unchecked" }]);
    expect(second.agents).toStrictEqual(first.agents);
    await expect.poll(() => existsSync(checks), LATER).toBeTruthy();
    expect(readFileSync(checks, "utf-8")).toBe("check\n");
  });
});

describe("an agent slower than the list", () => {
  it("shows whether it is signed in once its check ends", async () => {
    const handler = handlerWith({
      RETOUCHE_CLAUDE_PATH: agentRunning(
        "setTimeout(() => process.exit(1), 2000);"
      ),
    });

    const { agents } = await statusOf(handler);

    expect(agents).toMatchObject([{ id: "claude", state: "unchecked" }]);

    await vi.waitFor(async () => {
      const later = await statusOf(handler);
      expect(later.agents).toMatchObject([
        { id: "claude", state: "signed-out" },
      ]);
    }, LATER);
  }, 20_000);

  it("is listed once it answers over ACP", async () => {
    const { startCode } = fakeAcpAgent(sandbox, []);
    const handler = handlerWith({
      RETOUCHE_OMP_PATH: agentRunning(
        `setTimeout(() => {\n${startCode}\n}, 2000);`
      ),
    });

    const { agents, isListing } = await statusOf(handler);

    expect(agents).toStrictEqual([]);
    expect(isListing).toBeTruthy();

    await vi.waitFor(async () => {
      const later = await statusOf(handler);
      expect(later.agents).toMatchObject([{ id: "omp", kind: "acp" }]);
      expect(later.isListing).toBeFalsy();
    }, LATER);
  }, 20_000);
});
