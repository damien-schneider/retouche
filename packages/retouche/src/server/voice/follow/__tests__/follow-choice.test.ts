// @vitest-environment node
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { IS_WINDOWS } from "../../__tests__/platform";
import { sandboxEnv } from "../../__tests__/voice-fixture";
import { readFollow, writeFollowMode } from "../follow-files";
import { followNext, IDLE_LIMIT_MS } from "../follow-next";
import {
  card,
  passage,
  pointing,
  SESSION_ID,
  writeSession,
} from "./follow-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-follow-choice-"));
const env = sandboxEnv(sandbox);
const DATA = join(env.XDG_DATA_HOME, "retouche");
const LATER_ID = "20261127-111500-abcd";
const PRICE = card("f-1", "Make the price bigger", "p-1");
const QUIET = {
  analysis: { agent: null, at: 0, error: null, passageCount: 1, runs: [] },
  passages: [passage("p-1", 0)],
};

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

async function follow(
  project: string,
  { now = Date.now, workspace = sandbox } = {}
): Promise<string> {
  const outcome = await followNext({
    env,
    now,
    project,
    reply: { kind: "cli", next: "retouche next" },
    report: null,
    waitMs: 0,
    workspace,
  });
  return outcome.ok ? outcome.value : `error: ${outcome.error}`;
}

async function repliesUntil(
  project: string,
  minutes: number,
  start: number
): Promise<string[]> {
  const replies: string[] = [];
  for (let minute = 0; minute <= minutes; minute += 1) {
    replies.push(await follow(project, { now: () => start + minute * 60_000 }));
  }
  return replies;
}

describe("the session an agent follows", () => {
  it("stops counting as recording half an hour after its tab was closed", async () => {
    writeSession(env.XDG_DATA_HOME, "abandoned", {});
    const replies = await repliesUntil(
      "abandoned",
      IDLE_LIMIT_MS / 60_000,
      Date.now() + 1000
    );
    expect(replies.at(-2)).not.toContain("Stop following");
    expect(replies.at(-1)).toContain("Stop following");
  });

  it("is the one before a newest session that can't be read", async () => {
    writeSession(env.XDG_DATA_HOME, "damaged", { ...QUIET, feedback: [PRICE] });
    const damaged = join(DATA, "damaged", LATER_ID);
    mkdirSync(damaged);
    writeFileSync(join(damaged, "session.json"), "{");

    await expect(follow("damaged")).resolves.toContain(PRICE.title);
  });

  it("is an older one once the developer records more on it", async () => {
    const ended = { ...QUIET, endedAt: 9000 };
    writeSession(env.XDG_DATA_HOME, "resumed", ended);
    writeSession(env.XDG_DATA_HOME, "resumed", { ...ended, id: LATER_ID });
    await expect(follow("resumed")).resolves.not.toContain(PRICE.title);

    writeSession(env.XDG_DATA_HOME, "resumed", { ...QUIET, feedback: [PRICE] });
    await expect(follow("resumed")).resolves.toContain(PRICE.title);
  });
});

async function seenShot(project: string, workspace: string): Promise<string> {
  const shot = join(sandbox, "shot-s-1.jpg");
  writeFileSync(shot, "jpg");
  await writeFollowMode(join(DATA, project), true);
  writeSession(env.XDG_DATA_HOME, project, {
    moments: [{ ...pointing("m-1", 0), shotId: "s-1" }],
    passages: [{ ...passage("p-1", 0), momentIds: ["m-1"] }],
    shots: [{ atMs: 0, height: 1, id: "s-1", page: "/", path: shot, width: 1 }],
  });
  return await follow(project, { workspace });
}

describe("screenshots copied into the agent's workspace", () => {
  it("leave the sessions an earlier version kept beside them alone", async () => {
    const workspace = join(sandbox, "upgraded");
    const cache = join(workspace, "node_modules", ".cache", "retouche");
    const kept = join(cache, "voice", SESSION_ID, "session.json");
    mkdirSync(join(cache, "voice", SESSION_ID), { recursive: true });
    writeFileSync(kept, "{}");

    await expect(seenShot("upgraded", workspace)).resolves.toContain(
      join("shots", SESSION_ID, "shot-s-1.jpg")
    );
    expect(existsSync(kept)).toBeTruthy();
  });

  // Windows has no folder mode that refuses new files.
  it.skipIf(IS_WINDOWS)(
    "keep their own path when node_modules is read only",
    async () => {
      const workspace = join(sandbox, "locked");
      const modules = join(workspace, "node_modules");
      mkdirSync(modules, { recursive: true });
      chmodSync(modules, 0o555);

      const handed = await seenShot("locked", workspace);
      chmodSync(modules, 0o755);
      expect(handed).toContain(`Screenshot: ${join(sandbox, "shot-s-1.jpg")}`);
    }
  );
});

describe("retouche next in a folder named like an option", () => {
  const cli = join(import.meta.dirname, "../../../../cli.ts");
  const project = "-shop-1a2b3c4d";

  function run(args: string[]) {
    return spawnSync("bun", [cli, "next", "--wait", "0", ...args], {
      encoding: "utf-8",
      env: { ...process.env, ...env },
    });
  }

  it("takes the project and a note that start with a dash, and names the runtime it runs on", async () => {
    writeSession(env.XDG_DATA_HOME, project, { ...QUIET, feedback: [PRICE] });
    const handed = run(["--project", project]);
    expect(handed.stdout).toContain(PRICE.title);
    expect(handed.stdout).toContain(
      `bun ${JSON.stringify(cli)} next --project ${project}`
    );

    const note = "- bumped to text-3xl";
    run(["--project", project, "--applied", "f-1", "--note", note]);
    const kept = await readFollow(join(DATA, project, SESSION_ID));
    expect(kept?.cards["f-1"]).toMatchObject({ note, state: "applied" });
  });

  it("says which option is wrong", () => {
    const refused = run(["--project", project, "--appplied", "f-1"]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("--appplied");
  });
});
