// @vitest-environment node
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import type { AgentChoices } from "../../../../../protocol";
import type { AgentSettings } from "../../../../../voice/analysis-wire";
import type { AgentCli } from "../agent-cli";
import { claudeCli } from "../claude-cli";
import { codexCli } from "../codex-cli";
import { mastracodeCli } from "../mastracode-cli";
import { cliSettings } from "../settings/cli-settings";
import { optionValues, runCli } from "./cli-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-cli-choices-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function catalogCommand(stdout: string): string {
  const path = join(mkdtempSync(join(sandbox, "catalog-")), "agent");
  writeFileSync(
    path,
    `#!/usr/bin/env node
process.stdin.on("data", () => {});
process.stdin.on("end", () => process.stdout.write(${JSON.stringify(stdout)}));
`
  );
  chmodSync(path, 0o755);
  return path;
}

function listing(cli: AgentCli, stdout: string) {
  return cliSettings(cli, {
    command: catalogCommand(stdout),
    env: { PATH: process.env.PATH },
    name: "Agent",
  });
}

async function argsOf(
  cli: AgentCli,
  run: { catalog?: string; choices: AgentChoices }
): Promise<string[]> {
  const { spawned } = await runCli(sandbox, {
    choices: run.choices,
    cli,
    ...(run.catalog !== undefined && { settings: listing(cli, run.catalog) }),
    stdout: "",
  });
  return spawned.args;
}

function shownValues(settings: AgentSettings): Record<string, string> {
  return settings.kind === "ready"
    ? Object.fromEntries(settings.settings.map((s) => [s.category, s.value]))
    : {};
}

const CLAUDE_CATALOG = [
  JSON.stringify({ subtype: "init", type: "system" }),
  JSON.stringify({
    response: {
      request_id: "retouche-models",
      response: {
        models: [
          {
            displayName: "Sonnet",
            supportedEffortLevels: ["low", "medium", "high"],
            value: "sonnet",
          },
          {
            displayName: "Opus",
            supportedEffortLevels: ["low", "medium", "high", "xhigh", "max"],
            value: "opus",
          },
          { displayName: "Haiku", value: "haiku" },
        ],
      },
      subtype: "success",
    },
    type: "control_response",
  }),
].join("\n");

describe("claude code's model and effort choices", () => {
  it("shows Sonnet at low effort when nothing was chosen", async () => {
    const shown = await listing(claudeCli, CLAUDE_CATALOG)();

    expect(shownValues(shown)).toStrictEqual({
      model: "sonnet",
      thought_level: "low",
    });
  });

  it("lists the efforts of the model asked about", async () => {
    const shown = await listing(claudeCli, CLAUDE_CATALOG)("opus");

    expect(shown).toMatchObject({
      kind: "ready",
      settings: [
        { category: "model", value: "opus" },
        {
          category: "thought_level",
          options: [
            { value: "low" },
            { value: "medium" },
            { value: "high" },
            { name: "Extra high", value: "xhigh" },
            { value: "max" },
          ],
        },
      ],
    });
  });
});

describe("claude code run with the developer's model and effort", () => {
  it("runs the chosen model at the chosen effort", async () => {
    const args = await argsOf(claudeCli, {
      catalog: CLAUDE_CATALOG,
      choices: { model: "opus", thought_level: "max" },
    });

    expect(optionValues(args, "--model")).toStrictEqual(["opus"]);
    expect(optionValues(args, "--effort")).toStrictEqual(["max"]);
  });

  it("runs the shown effort when the chosen one is not offered by the model", async () => {
    const args = await argsOf(claudeCli, {
      catalog: CLAUDE_CATALOG,
      choices: { model: "sonnet", thought_level: "max" },
    });

    expect(optionValues(args, "--effort")).toStrictEqual(["low"]);
  });

  it("passes no effort to a model that has none", async () => {
    const args = await argsOf(claudeCli, {
      catalog: CLAUDE_CATALOG,
      choices: { model: "haiku", thought_level: "high" },
    });

    expect(optionValues(args, "--model")).toStrictEqual(["haiku"]);
    expect(args).not.toContain("--effort");
  });

  it("runs Sonnet at low effort when it can't list its models", async () => {
    const args = await argsOf(claudeCli, { choices: {} });

    expect(optionValues(args, "--model")).toStrictEqual(["sonnet"]);
    expect(optionValues(args, "--effort")).toStrictEqual(["low"]);
  });
});

const CODEX_CATALOG = JSON.stringify(
  {
    models: [
      {
        default_reasoning_level: "medium",
        display_name: "GPT Mini",
        priority: 2,
        slug: "gpt-mini",
        supported_reasoning_levels: [{ effort: "low" }, { effort: "medium" }],
        visibility: "list",
      },
      {
        default_reasoning_level: "medium",
        display_name: "GPT",
        priority: 1,
        slug: "gpt",
        supported_reasoning_levels: [
          { effort: "low" },
          { effort: "medium" },
          { effort: "high" },
          { effort: "xhigh" },
        ],
        visibility: "list",
      },
      {
        display_name: "Internal",
        priority: 0,
        slug: "internal",
        visibility: "hide",
      },
    ],
  },
  null,
  2
);

describe("codex written with the developer's model and reasoning effort", () => {
  it("lists its visible models in its own order, at low effort", async () => {
    const shown = await listing(codexCli, CODEX_CATALOG)();

    expect(shown).toMatchObject({
      kind: "ready",
      settings: [
        { options: [{ value: "gpt" }, { value: "gpt-mini" }], value: "gpt" },
        { name: "Reasoning effort", value: "low" },
      ],
    });
  });

  it("runs the chosen model at the chosen reasoning effort", async () => {
    const args = await argsOf(codexCli, {
      catalog: CODEX_CATALOG,
      choices: { model: "gpt", thought_level: "xhigh" },
    });

    expect(optionValues(args, "-m")).toStrictEqual(["gpt"]);
    expect(optionValues(args, "-c")).toContain(
      'model_reasoning_effort="xhigh"'
    );
  });

  it("runs at low reasoning effort when it can't list its models", async () => {
    const args = await argsOf(codexCli, { choices: {} });

    expect(args).not.toContain("-m");
    expect(optionValues(args, "-c")).toContain('model_reasoning_effort="low"');
  });
});

describe("mastra code written with the developer's model and thinking level", () => {
  const mastra: AgentCli = {
    ...mastracodeCli,
    settings: async ({ model }) => ({
      kind: "ready",
      settings: [
        {
          category: "model",
          id: "model",
          name: "Model",
          options: [
            { description: null, name: "Sonnet", value: "anthropic/sonnet" },
            { description: null, name: "GPT", value: "openai/gpt" },
          ],
          value: model ?? "anthropic/sonnet",
        },
        {
          category: "thought_level",
          id: "thought_level",
          name: "Thinking",
          options: ["off", "low", "high"].map((value) => ({
            description: null,
            name: value,
            value,
          })),
          value: "off",
        },
      ],
    }),
  };

  it("runs the chosen model at the chosen thinking level", async () => {
    const args = await argsOf(mastra, {
      catalog: "",
      choices: { model: "openai/gpt", thought_level: "high" },
    });

    expect(optionValues(args, "--model")).toStrictEqual(["openai/gpt"]);
    expect(optionValues(args, "--thinking-level")).toStrictEqual(["high"]);
  });

  it("shows and runs low thinking when nothing was chosen", async () => {
    const shown = await listing(mastra, "")();
    const args = await argsOf(mastra, { catalog: "", choices: {} });

    expect(shownValues(shown)).toStrictEqual({
      model: "anthropic/sonnet",
      thought_level: "low",
    });
    expect(optionValues(args, "--thinking-level")).toStrictEqual(["low"]);
  });
});
