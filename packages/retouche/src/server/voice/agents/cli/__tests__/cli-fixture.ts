import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { vi } from "vitest";
import { z } from "zod";

import type { AgentChoices } from "../../../../../protocol";
import type { VoiceRunStep } from "../../../../../voice/analysis-wire";
import type {
  BackendCall,
  BackendReply,
  SettingsReader,
} from "../../agent-backend";
import type { AgentCli } from "../agent-cli";
import { createCliBackend } from "../cli-backend";

export const FEEDBACK = {
  items: [{ detail: "Make the title bigger.", id: null }],
};

const HOLD_MS = 3000;

const spawnSchema = z.object({
  args: z.array(z.string()),
  cwd: z.string(),
  released: z.boolean(),
  tmp: z.string(),
});

type Spawn = z.infer<typeof spawnSchema>;

export interface CliRun {
  choices?: AgentChoices;
  cli: AgentCli;
  holdsUntilStep?: boolean;
  settings?: SettingsReader;
  stdout: string;
}

const UNLISTED = vi.fn<SettingsReader>().mockResolvedValue({
  error: "The agent didn't list its models.",
  kind: "failed",
});

export function optionValues(args: string[], option: string): string[] {
  return args.flatMap((arg, index) =>
    args[index - 1] === option ? [arg] : []
  );
}

export interface CliRunResult {
  reply: BackendReply;
  spawned: Spawn;
  steps: VoiceRunStep[];
  workdir: string;
}

interface FakeFiles {
  log: string;
  release: string;
}

function fakeCommand(sandbox: string, run: CliRun, files: FakeFiles): string {
  const path = join(mkdtempSync(join(sandbox, "bin-")), "agent");
  const holdMs = run.holdsUntilStep === true ? HOLD_MS : 0;
  writeFileSync(
    path,
    `#!/usr/bin/env node
const fs = require("node:fs");
const os = require("node:os");
const until = Date.now() + ${holdMs};
const released = () => fs.existsSync(${JSON.stringify(files.release)});
const finish = () => {
  if (!released() && Date.now() < until) {
    setTimeout(finish, 20);
    return;
  }
  fs.writeFileSync(${JSON.stringify(files.log)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), released: released(), tmp: os.tmpdir() }));
};
process.stdin.on("data", () => {});
process.stdin.on("end", () => {
  process.stdout.write(${JSON.stringify(`${run.stdout}\n`)});
  finish();
});
`
  );
  chmodSync(path, 0o755);
  return path;
}

export async function runCli(
  sandbox: string,
  run: CliRun
): Promise<CliRunResult> {
  const files: FakeFiles = {
    log: join(sandbox, `${crypto.randomUUID()}.json`),
    release: join(sandbox, `${crypto.randomUUID()}.release`),
  };
  const steps: VoiceRunStep[] = [];
  const call: BackendCall = {
    env: { PATH: process.env.PATH },
    onStep: (step) => {
      steps.push(step);
      writeFileSync(files.release, "");
    },
    prompt: {
      images: [],
      material: "Passage 1: the title is too small.",
      schemaJson: JSON.stringify({ type: "object" }),
      system: "You write feedback cards.",
    },
    settings: run.choices ?? {},
    signal: new AbortController().signal,
    workdir: mkdtempSync(join(sandbox, "work-")),
  };
  const reply = await createCliBackend({
    agent: { id: "agent", name: "Agent" },
    cli: run.cli,
    command: fakeCommand(sandbox, run, files),
    settings: run.settings ?? UNLISTED,
  }).run(call);
  const spawned = spawnSchema.parse(
    JSON.parse(readFileSync(files.log, "utf-8"))
  );
  return { reply, spawned, steps, workdir: realpathSync(call.workdir) };
}
