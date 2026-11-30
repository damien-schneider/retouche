// @vitest-environment node
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { BackendReply } from "../../agent-backend";
import { codexCli } from "../codex-cli";
import { mastracodeCli } from "../mastracode-cli";
import { type CliRun, FEEDBACK, runCli } from "./cli-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-cli-"));
const ANSWERED: BackendReply = { ok: true, output: FEEDBACK, usage: null };

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

async function run(cliRun: CliRun) {
  return await runCli(sandbox, cliRun);
}

function optionValues(args: string[], option: string): string[] {
  return args.flatMap((arg, index) =>
    args[index - 1] === option ? [arg] : []
  );
}

describe("codex writing voice feedback", () => {
  const codex: CliRun = {
    cli: codexCli,
    stdout: JSON.stringify({
      item: { text: JSON.stringify(FEEDBACK), type: "agent_message" },
      type: "item.completed",
    }),
  };

  it("answers in a read-only sandbox without the developer's own config", async () => {
    const { reply, spawned } = await run(codex);

    expect(reply).toStrictEqual(ANSWERED);
    expect(spawned.args.join(" ")).toContain("--sandbox read-only");
    expect(spawned.args).toContain("--ignore-user-config");
  });

  it("has no command, file-viewing, web or helper-agent tools", async () => {
    const { spawned } = await run(codex);

    expect(optionValues(spawned.args, "-c")).toStrictEqual(
      expect.arrayContaining([
        "features.shell_tool=false",
        "features.view_image=false",
        "features.multi_agent=false",
        "features.apps=false",
        'web_search="disabled"',
      ])
    );
  });
});

describe("mastra code writing voice feedback", () => {
  it("answers with its scratch folder kept to the run's folder", async () => {
    const { reply, spawned, workdir } = await run({
      cli: mastracodeCli,
      stdout: JSON.stringify({
        status: "completed",
        text: JSON.stringify(FEEDBACK),
        type: "result",
      }),
    });

    expect(reply).toStrictEqual(ANSWERED);
    expect(realpathSync(spawned.cwd)).toBe(workdir);
    expect(realpathSync(spawned.tmp)).toBe(workdir);
  });

  it("remembers nothing from one run in the next", async () => {
    const mastra: CliRun = {
      cli: mastracodeCli,
      stdout: JSON.stringify({
        status: "completed",
        text: "{}",
        type: "result",
      }),
    };
    const first = await run(mastra);
    const second = await run(mastra);

    const [memory] = optionValues(first.spawned.args, "--resource-id");
    expect(memory).toStrictEqual(expect.any(String));
    expect(optionValues(second.spawned.args, "--resource-id")).not.toContain(
      memory
    );
  });
});
