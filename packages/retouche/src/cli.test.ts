import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const CLI = join(import.meta.dirname, "cli.ts");

function runCli(...args: string[]) {
  return spawnSync("bun", [CLI, ...args], { encoding: "utf-8" });
}

function runPrompt(...args: string[]) {
  return runCli("prompt", ...args);
}

describe("retouche prompt", () => {
  it("has the agent install the latest Retouche from npm by default, so running it again upgrades", () => {
    const run = runPrompt();

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("npm install -D retouche-dev@latest");
    expect(run.stdout).not.toContain(".tgz");
    expect(run.stdout).not.toContain("{{RETOUCHE_PACKAGE}}");
  });

  it("has the agent install Retouche from the tarball URL it is given", () => {
    const tarball = "https://retouche.example/retouche.tgz";
    const run = runPrompt(tarball);

    expect(run.status).toBe(0);
    expect(run.stdout).toContain(tarball);
    expect(run.stdout).not.toContain("packages/retouche/retouche.tgz");
  });

  it("refuses a tarball location that is not a web URL", () => {
    const run = runPrompt("retouche.example/retouche.tgz");

    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
  });
});

describe("retouche help", () => {
  it.each([["--help"], ["help"], ["prompt", "--help"], ["next", "--help"]])(
    "prints the usage and succeeds for %s",
    (...args) => {
      const run = runCli(...args);

      expect(run.status).toBe(0);
      expect(run.stdout).toContain("Usage: retouche");
      expect(run.stderr).toBe("");
    }
  );

  it("names a command it does not know", () => {
    const run = runCli("setup");

    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain("Unknown command: setup");
  });
});
