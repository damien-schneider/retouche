// @vitest-environment node
import { describe, expect, it } from "vitest";

import { batchCommandLine, windowsCommandNames } from "../shims";

const NPM_FOLDER = String.raw`C:\Users\Ann Lee\AppData\Roaming\npm`;
const PROMPT = 'Write cards.\nNever say "done" at 100%.';

function npmShim(start: string): string {
  return [
    "@ECHO off",
    "GOTO start",
    ":find_dp0",
    "SET dp0=%~dp0",
    "EXIT /b",
    ":start",
    "SETLOCAL",
    "CALL :find_dp0",
    start,
  ].join("\r\n");
}

const NPM_NODE_SHIM = npmShim(
  [
    String.raw`IF EXIST "%dp0%\node.exe" (`,
    String.raw`  SET "_prog=%dp0%\node.exe"`,
    ") ELSE (",
    '  SET "_prog=node"',
    "  SET PATHEXT=%PATHEXT:;.JS;=;%",
    ")",
    String.raw`endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\node_modules\@openai\codex\bin\codex.js" %*`,
  ].join("\r\n")
);

const NPM_EXE_SHIM = npmShim(
  String.raw`"%dp0%\node_modules\@anthropic-ai\claude-code\bin\claude.exe"   %*`
);

const PNPM_SHIM = [
  "@SETLOCAL",
  "@IF NOT DEFINED NODE_PATH (",
  String.raw`  @SET "NODE_PATH=C:\pnpm\global\5\node_modules"`,
  ")",
  String.raw`@IF EXIST "%~dp0\node.exe" (`,
  String.raw`  "%~dp0\node.exe"  "%~dp0\global\5\node_modules\mastracode\dist\cli.js" %*`,
  ") ELSE (",
  "  @SET PATHEXT=%PATHEXT:;.JS;=;%",
  String.raw`  node  "%~dp0\global\5\node_modules\mastracode\dist\cli.js" %*`,
  ")",
].join("\r\n");

const NPX_BATCH = [
  "@ECHO OFF",
  "SETLOCAL",
  String.raw`SET "NODE_EXE=%~dp0\node.exe"`,
  '"%NODE_EXE%" "%NPX_CLI_JS%" %*',
].join("\r\n");

describe("an agent npm or pnpm installed on Windows", () => {
  it("runs the program npm's batch file points at, prompt untouched", () => {
    const command = `${NPM_FOLDER}\\claude.cmd`;

    expect(
      batchCommandLine({ args: ["-p", PROMPT], command }, NPM_EXE_SHIM)
    ).toStrictEqual({
      args: ["-p", PROMPT],
      command: `${NPM_FOLDER}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`,
      isVerbatim: false,
    });
  });

  it("runs a script on Node when npm's batch file does", () => {
    const command = `${NPM_FOLDER}\\codex.cmd`;

    expect(
      batchCommandLine({ args: ["exec", PROMPT], command }, NPM_NODE_SHIM)
    ).toStrictEqual({
      args: [
        `${NPM_FOLDER}\\node_modules\\@openai\\codex\\bin\\codex.js`,
        "exec",
        PROMPT,
      ],
      command: "node",
      isVerbatim: false,
    });
  });

  it("runs a script on Node when pnpm's batch file does", () => {
    expect(
      batchCommandLine(
        { args: ["--acp"], command: String.raw`C:\pnpm\mastracode.cmd` },
        PNPM_SHIM
      )
    ).toStrictEqual({
      args: [
        String.raw`C:\pnpm\global\5\node_modules\mastracode\dist\cli.js`,
        "--acp",
      ],
      command: "node",
      isVerbatim: false,
    });
  });
});

describe("any other batch file on Windows", () => {
  it("goes through cmd.exe, which runs nothing hidden in an argument", () => {
    const { args, command, isVerbatim } = batchCommandLine(
      {
        args: ["-y", "x&calc"],
        command: String.raw`C:\Program Files\nodejs\npx.cmd`,
      },
      NPX_BATCH
    );

    expect({ command, isVerbatim }).toStrictEqual({
      command: "cmd.exe",
      isVerbatim: true,
    });
    expect(args).toStrictEqual([
      "/d",
      "/s",
      "/c",
      String.raw`"C:\Program^ Files\nodejs\npx.cmd -y x^^^&calc"`,
    ]);
  });

  it("refuses an argument cmd.exe would cut at its first line", () => {
    expect(() =>
      batchCommandLine(
        { args: [PROMPT], command: String.raw`C:\tools\claude.cmd` },
        "@volta run claude %*"
      )
    ).toThrow(/claude\.cmd is a batch file/u);
  });
});

describe("the files Windows looks for", () => {
  it("skips the shell script npm writes beside its batch file", () => {
    const names = windowsCommandNames(`${NPM_FOLDER}\\codex`);

    expect(names).toContain(`${NPM_FOLDER}\\codex.cmd`);
    expect(names).not.toContain(`${NPM_FOLDER}\\codex`);
  });

  it("takes a file named in full as it is", () => {
    expect(windowsCommandNames(String.raw`C:\tools\claude.EXE`)).toStrictEqual([
      String.raw`C:\tools\claude.EXE`,
    ]);
  });
});
