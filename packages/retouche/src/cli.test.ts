import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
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

function runCode(folder: string, ...args: string[]) {
  return spawnSync("bun", [CLI, "code", ...args], {
    cwd: folder,
    encoding: "utf-8",
  });
}

describe("retouche code", () => {
  it("writes the source of the app's elements, in a folder it makes", () => {
    const folder = mkdtempSync(join(tmpdir(), "retouche-code-cli-"));
    writeFileSync(
      join(folder, "page.tsx"),
      "export const Page = () => <main />;\n"
    );

    const run = runCode(folder, ".retouche/code.json");

    expect(run.status).toBe(0);
    expect(run.stdout).toContain("1 elements to .retouche/code.json");
    expect(
      readFileSync(join(folder, ".retouche/code.json"), "utf-8")
    ).toContain("<main />");
  });

  it("fails the build where there is no source to read", () => {
    const folder = mkdtempSync(join(tmpdir(), "retouche-code-cli-"));

    expect(runCode(folder, "code.json").status).toBe(1);
  });

  it("asks for the file to write", () => {
    const folder = mkdtempSync(join(tmpdir(), "retouche-code-cli-"));

    const run = runCode(folder);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Usage: retouche code <file>");
    expect(existsSync(join(folder, "code.json"))).toBeFalsy();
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

describe.runIf(process.platform === "darwin")("retouche look", () => {
  it("goes on with the script of the Mac app when that started it, so an agent is allowed one command once", () => {
    const home = mkdtempSync(join(tmpdir(), "retouche-look-"));
    cpSync(
      join(import.meta.dirname, "server/screen/__tests__/recording.jsonl"),
      join(
        home,
        "Library/Application Support/retouche/screen/20261227-140000000/events.jsonl"
      )
    );
    const script = "/Applications/Retouche.app/Contents/Resources/retouche";

    const run = spawnSync("bun", [CLI, "look"], {
      encoding: "utf-8",
      env: { ...process.env, HOME: home, RETOUCHE_COMMAND: script },
    });

    expect(run.stderr).toBe("");
    expect(run.stdout).toContain(
      `\`${script} look --after 20261227-140000000.`
    );
  });
});
