// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { createRouteHandler } from "../../handler";
import { KILL_GRACE_MS } from "../agents/agent-process";
import { isAlive } from "../user-folders";
import { COMMAND_WAIT, writeNodeCommand } from "./platform";
import {
  analyzedSession,
  recordedSession,
  routeRequest,
  sandboxEnv,
} from "./voice-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-voice-stop-"));
const grandchildPid = join(sandbox, "grandchild.pid");

afterEach(() => {
  vi.useRealTimers();
});

afterAll(() => {
  const pid = Number(readFileSync(grandchildPid, "utf-8"));
  if (isAlive(pid)) {
    process.kill(pid);
  }
  rmSync(sandbox, { force: true, recursive: true });
});

function writeStubbornAgent(): string {
  return writeNodeCommand(
    join(sandbox, "stubborn-claude"),
    `const { spawn } = require("node:child_process");
const fs = require("node:fs");
if (!process.argv.includes("--json-schema")) {
  process.exit(1);
}
process.on("SIGTERM", () => {});
const grandchild = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: ["ignore", "inherit", "inherit"] });
fs.writeFileSync(${JSON.stringify(grandchildPid)}, String(grandchild.pid));
setInterval(() => {}, 1000);
`
  );
}

describe("stopping a coding agent that ignores the request to stop", () => {
  it("still ends the cancelled analysis and keeps the session as it was", async () => {
    const handler = createRouteHandler(
      { root: sandbox },
      {
        ...sandboxEnv(sandbox),
        RETOUCHE_CLAUDE_PATH: writeStubbornAgent(),
        PATH: process.env.PATH ?? "",
      }
    );
    const recorded = await recordedSession(handler);
    const controller = new AbortController();
    const pending = handler(
      new Request(
        routeRequest("/voice/analysis", {
          agent: "claude",
          images: 8,
          session: recorded.id,
        }),
        { signal: controller.signal }
      )
    );
    await expect
      .poll(() => existsSync(grandchildPid), COMMAND_WAIT)
      .toBeTruthy();
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    controller.abort();
    vi.advanceTimersByTime(KILL_GRACE_MS);
    const session = await analyzedSession(await pending);
    expect(session.analysis).toStrictEqual(recorded.analysis);
  });
});
