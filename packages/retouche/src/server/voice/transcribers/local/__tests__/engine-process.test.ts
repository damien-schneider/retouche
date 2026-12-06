import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, it, vi } from "vitest";

import { EngineProcess, watched } from "../engines/engine-process";

const DEAF = `
require("node:fs").closeSync(0);
setTimeout(() => {}, 300);
`;

const SLEEPER = `
require("node:fs").writeFileSync(process.argv[2], String(process.pid));
setInterval(() => {}, 1000);
`;

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe("a model server under watch", () => {
  it("stops once the dev server that started it is gone", async () => {
    const folder = mkdtempSync(join(tmpdir(), "retouche-watch-"));
    const script = join(folder, "server.js");
    const pidFile = join(folder, "pid");
    writeFileSync(script, SLEEPER);
    const server = watched(process.execPath, [script, pidFile]);
    const watcher = spawn(server.command, server.args, {
      env: { ...server.env, PATH: process.env.PATH ?? "" },
      stdio: ["pipe", "ignore", "ignore"],
    });
    const pid = await vi.waitFor(() => Number(readFileSync(pidFile, "utf-8")));
    const wasRunning = isRunning(pid);

    watcher.stdin.end();
    await once(watcher, "exit");
    await vi.waitFor(() => {
      expect(isRunning(pid)).toBeFalsy();
    });

    expect(wasRunning).toBeTruthy();
  });
});

describe("a model server that dies while it is spoken to", () => {
  it("reports that it stopped instead of crashing the dev server", async () => {
    const engine = new EngineProcess({
      args: ["-e", DEAF],
      command: process.execPath,
      cwd: tmpdir(),
      env: { PATH: process.env.PATH ?? "" },
      isReady: () => true,
      name: "Deaf engine",
    });
    await sleep(150);

    engine.send("x".repeat(1_000_000));

    await expect(engine.exited).resolves.toContain("Deaf engine stopped");
  });
});
