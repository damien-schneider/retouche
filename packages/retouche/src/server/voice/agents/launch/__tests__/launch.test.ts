// @vitest-environment node
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { afterAll, describe, expect, it, onTestFinished } from "vitest";

import { statusSchema } from "../../../../../protocol";
import { createRouteHandler } from "../../../../handler";
import { IS_WINDOWS, writeNodeCommand } from "../../../__tests__/platform";
import {
  routeRequest,
  sandboxEnv,
  VOICE_STATUS,
  writeFakeAgent,
} from "../../../__tests__/voice-fixture";
import { createAcpBackend } from "../../acp/acp-backend";
import type { BackendCall, BackendReply } from "../../agent-backend";
import { findBuiltInAgent, findCommand } from "../../agent-detection";
import { agentEnv, runProcess } from "../../agent-process";
import { claudeCli } from "../../cli/claude-cli";
import { createCliBackend } from "../../cli/cli-backend";
import { inTempFolder } from "../temp-folder";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-launch-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function agentPath(): string {
  return join(mkdtempSync(join(sandbox, "bin-")), "agent");
}

function brokenProgram(): string {
  const path = IS_WINDOWS ? `${agentPath()}.exe` : agentPath();
  // macOS and Windows refuse a file that is no program the way they refuse a
  // binary for another chip. Linux hands one to sh, so there the interpreter is
  // missing.
  writeFileSync(
    path,
    process.platform === "linux" ? "#!/no/such/interpreter" : "not a program",
    { mode: 0o755 }
  );
  return path;
}

function nodeScript(code: string): string {
  return writeNodeCommand(agentPath(), code);
}

function call(): BackendCall {
  return {
    env: { PATH: process.env.PATH },
    onStep: () => {},
    prompt: { images: [], material: "Say", schemaJson: "{}", system: "Write" },
    settings: {},
    signal: new AbortController().signal,
    workdir: mkdtempSync(join(sandbox, "work-")),
  };
}

async function claudeRun(command: string): Promise<BackendReply> {
  return await createCliBackend({
    agent: { id: "claude", name: "Claude Code" },
    cli: claudeCli,
    command,
    settings: async () => ({ error: "Not listed.", kind: "failed" }),
  }).run(call());
}

function errorOf(reply: BackendReply): string {
  return reply.ok ? "" : reply.error;
}

describe("a coding agent this computer can't run", () => {
  const broken = brokenProgram();

  it("still leaves the other agents listed", async () => {
    const codex = writeFakeAgent(sandbox, "codex", { stdout: [] });
    const handler = createRouteHandler(
      { root: sandbox },
      {
        ...sandboxEnv(sandbox),
        PATH: process.env.PATH ?? "",
        RETOUCHE_CLAUDE_PATH: broken,
        RETOUCHE_CODEX_PATH: codex.path,
      }
    );

    const response = await handler(routeRequest(VOICE_STATUS));
    const { agents } = statusSchema.parse(await response.json());

    expect(agents.map(({ id }) => id)).toStrictEqual(["claude", "codex"]);
  });

  it("says it could not start, from its CLI and over ACP alike", async () => {
    const overAcp = await createAcpBackend({
      args: [],
      command: broken,
      kind: "acp",
      name: "Claude Code",
    }).run(call());

    expect(errorOf(overAcp)).toMatch(/^Claude Code could not start: ./u);
    expect(errorOf(await claudeRun(broken))).toMatch(
      /^Claude Code could not start: ./u
    );
  });
});

describe("why a coding agent stopped", () => {
  it("gives the error it crashed on, not the Node version printed after it", async () => {
    const reply = await claudeRun(
      nodeScript('throw new Error("Missing optional dependency codex-linux");')
    );

    expect(errorOf(reply)).toBe(
      "Claude Code exited with code 1: Error: Missing optional dependency codex-linux"
    );
  });

  it("leaves out the colors of what it printed", async () => {
    const reply = await claudeRun(
      nodeScript(
        String.raw`console.error("\u001b[31mDisk full\u001b[39m"); process.exit(2);`
      )
    );

    expect(errorOf(reply)).toBe("Claude Code exited with code 2: Disk full");
  });

  it("takes only a request to sign in for one", async () => {
    const signing = await claudeRun(
      nodeScript('console.error("Code signing failed"); process.exit(1);')
    );
    const signedOut = await claudeRun(
      nodeScript('console.error("Please run /login"); process.exit(1);')
    );

    expect(errorOf(signing)).toContain("Code signing failed");
    expect(errorOf(signedOut)).toContain("is not signed in");
  });

  it("stops an agent that never stops printing", async () => {
    const reply = await claudeRun(
      nodeScript(
        `const chunk = "y".repeat(1 << 20) + "\\n";
const more = () => process.stdout.write(chunk, more);
more();`
      )
    );

    expect(errorOf(reply)).toBe(
      "Claude Code was stopped: it printed far more than an answer."
    );
  });
});

describe("what a coding agent gets from the dev server's environment", () => {
  it("keeps how Claude Code signs in, but not the session it was started from", () => {
    expect(
      agentEnv({
        CLAUDECODE: "1",
        CLAUDE_CODE_ENTRYPOINT: "cli",
        CLAUDE_CODE_OAUTH_TOKEN: "token",
        CLAUDE_CODE_SESSION_ID: "s1",
        CLAUDE_CODE_USE_BEDROCK: "1",
        CLAUDE_CONFIG_DIR: "/config",
      })
    ).toStrictEqual({
      CLAUDE_CODE_OAUTH_TOKEN: "token",
      CLAUDE_CODE_USE_BEDROCK: "1",
      CLAUDE_CONFIG_DIR: "/config",
    });
  });
});

describe("an agent given by a relative path", () => {
  it("still starts from the folder of its run", async () => {
    const path = nodeScript('console.log("started");');
    const command = await findBuiltInAgent("claude", {
      RETOUCHE_CLAUDE_PATH: relative(process.cwd(), path),
    });

    const { stdout } = await runProcess({
      args: [],
      command: command ?? "",
      cwd: sandbox,
      env: { PATH: process.env.PATH },
      signal: new AbortController().signal,
      stdin: "",
    });

    expect(stdout).toBe("started\n");
  });

  it("is found on a relative PATH entry, as a full path", async () => {
    const path = nodeScript("");
    const folder = relative(process.cwd(), join(path, ".."));

    await expect(findCommand("agent", { PATH: folder })).resolves.toBe(path);
  });
});

describe("the folder of a run", () => {
  // Windows has no folder mode that keeps its content from being removed.
  it.skipIf(IS_WINDOWS)(
    "gives the answer even when something in the folder can't be removed",
    async () => {
      let locked = "";
      onTestFinished(() => {
        chmodSync(locked, 0o755);
        rmSync(join(locked, ".."), { force: true, recursive: true });
      });

      const answer = await inTempFolder("retouche-test-", async (folder) => {
        locked = join(folder, "locked");
        mkdirSync(join(locked, "inner"), { recursive: true });
        chmodSync(locked, 0o500);
        return "answered";
      });

      expect(answer).toBe("answered");
    }
  );

  it("is gone after the run", async () => {
    const folder = await inTempFolder("retouche-test-", async (path) => {
      symlinkSync(sandbox, join(path, "link"));
      return path;
    });

    expect(existsSync(folder)).toBeFalsy();
    expect(existsSync(sandbox)).toBeTruthy();
  });
});
