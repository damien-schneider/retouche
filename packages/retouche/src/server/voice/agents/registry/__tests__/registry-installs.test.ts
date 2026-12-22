// @vitest-environment node
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { IS_WINDOWS } from "../../../__tests__/platform";
import { detectLaunch } from "../registry-detection";
import { createRegistrySource, type RegistryEntry } from "../registry-source";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-registry-installs-"));

const ENTRY: RegistryEntry = {
  description: "",
  distribution: { npx: { args: ["--acp"], env: {}, package: "zed-agent@1.0" } },
  id: "zed-agent",
  name: "Zed Agent",
};

afterEach(() => {
  vi.useRealTimers();
});

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function pnpmInstalled(packageName: string): string {
  const bin = mkdtempSync(join(sandbox, "pnpm-"));
  mkdirSync(join(bin, "global"));
  writeFileSync(
    join(bin, "zed-agent"),
    `#!/bin/sh
basedir=$(dirname "$(echo "$0" | sed -e 's,\\\\,/,g')")

if [ -x "$basedir/node" ]; then
  exec "$basedir/node"  "$basedir/global/5/node_modules/${packageName}/cli.js" "$@"
else
  exec node  "$basedir/global/5/node_modules/${packageName}/cli.js" "$@"
fi
`,
    { mode: 0o755 }
  );
  writeFileSync(
    join(bin, "zed-agent.cmd"),
    `@node  "%~dp0/global/5/node_modules/${packageName}/cli.js" %*`
  );
  return bin;
}

describe("a registry agent installed with pnpm", () => {
  it("is found through the script pnpm writes for it", async () => {
    const bin = pnpmInstalled("zed-agent");

    await expect(
      detectLaunch(ENTRY, { HOME: sandbox, PATH: bin })
    ).resolves.toMatchObject({
      args: ["--acp"],
      command: join(bin, IS_WINDOWS ? "zed-agent.cmd" : "zed-agent"),
    });
  });

  it("is not mistaken for another package's command of the same name", async () => {
    const bin = pnpmInstalled("other-agent");

    await expect(
      detectLaunch(ENTRY, { HOME: sandbox, PATH: bin })
    ).resolves.toBeNull();
  });
});

describe("a dev server started offline", () => {
  it("gets the registry once it is back online", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let isOnline = false;
    let asked = 0;
    const server = createServer((_request, response) => {
      asked += 1;
      response.statusCode = isOnline ? 200 : 503;
      response.end(JSON.stringify({ agents: [ENTRY] }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = z.object({ port: z.number() }).parse(server.address());
    const source = createRegistrySource({
      RETOUCHE_ACP_REGISTRY: `http://127.0.0.1:${port}/registry.json`,
      XDG_DATA_HOME: join(sandbox, "data"),
    });
    await vi.waitFor(() => {
      expect(asked).toBe(1);
    });
    isOnline = true;

    await expect(source.entries()).resolves.toStrictEqual([]);
    expect(asked).toBe(1);

    vi.setSystemTime(Date.now() + 10 * 60_000);
    await vi.waitFor(async () => {
      const entries = await source.entries();
      expect(entries.map(({ id }) => id)).toStrictEqual(["zed-agent"]);
    });
    server.close();

    expect(asked).toBe(2);
  });
});
