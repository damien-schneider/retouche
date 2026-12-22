// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  type ApplyLine,
  applyLineSchema,
  type ApplyRequest,
  applyStatusSchema,
} from "../../../../voice/apply/apply-wire";
import { createRouteHandler } from "../../../handler";
import {
  errorFrom,
  routeRequest,
  sandboxEnv,
} from "../../__tests__/voice-fixture";
import { projectId } from "../../user-folders";
import { openLog, readAnswer } from "../apply-files";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-apply-route-"));
const env = sandboxEnv(sandbox);
const folder = join(
  env.XDG_DATA_HOME,
  "retouche",
  projectId(realpathSync.native(sandbox))
);

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

function post(body: ApplyRequest): Request {
  return new Request(routeRequest("/voice/apply"), {
    body: JSON.stringify(body),
    method: "POST",
  });
}

const START: ApplyRequest = {
  agent: "claude",
  kind: "start",
  session: null,
  settings: {},
};

const RUN: ApplyLine[] = [
  { agent: "Fake Agent", at: 1, kind: "started" },
  { card: "f-1", event: "new", kind: "turn" },
  { card: "f-1", isReported: true, kind: "turn-end", stopReason: "end_turn" },
];

const EXITED: ApplyLine = {
  at: 2,
  end: "stopped",
  kind: "exited",
  reason: "Stopped.",
};

async function writeLog(lines: ApplyLine[]): Promise<void> {
  const [first, ...rest] = lines;
  if (first === undefined) {
    return;
  }
  const log = await openLog(folder, first, new AbortController().signal);
  for (const line of rest) {
    log.write(line);
  }
  await log.flushed();
}

async function streamed(response: Response): Promise<ApplyLine[]> {
  expect(response.status).toBe(200);
  const text = await response.text();
  return text
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => applyLineSchema.parse(JSON.parse(line)));
}

describe("a page on a dev server that did not opt into edit mode", () => {
  const handler = createRouteHandler({ root: sandbox }, env);

  it("can't start edit mode, and reads that it is off", async () => {
    const refused = await handler(post(START));
    expect(refused.status).toBe(403);
    await expect(errorFrom(refused)).resolves.toContain(
      "voice: { apply: true }"
    );
    expect(existsSync(join(folder, "apply-run.json"))).toBeFalsy();

    const status = await handler(routeRequest("/voice/apply"));
    expect(applyStatusSchema.parse(await status.json())).toStrictEqual({
      isEnabled: false,
      run: null,
    });
  });

  it("can't answer an approval or stop a run either", async () => {
    for (const body of [
      { id: "a-1-1", kind: "answer", optionId: "yes" },
      { kind: "stop" },
    ] satisfies ApplyRequest[]) {
      const refused = await handler(post(body));
      expect(refused.status).toBe(403);
    }
    await expect(readAnswer(folder, "a-1-1")).resolves.toBeUndefined();
  });
});

const FAILING_CLI = `
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const project = process.argv[process.argv.indexOf("--project") + 1];
const lines = [
  { agent: "Broken", at: Date.now(), kind: "started" },
  { at: Date.now(), end: "failed", kind: "exited", reason: "Broken could not start: no such model." },
];
writeFileSync(
  join(process.env.XDG_DATA_HOME, "retouche", project, "apply.jsonl"),
  lines.map((line) => JSON.stringify(line) + "\\n").join("")
);
`;

describe("a page starting an agent that stops at once", () => {
  it("is told why the agent stopped", async () => {
    const root = mkdtempSync(join(sandbox, "failing-"));
    const installed = join(root, "node_modules", "retouche-dev");
    mkdirSync(join(installed, "dist"), { recursive: true });
    writeFileSync(join(installed, "package.json"), "{}");
    writeFileSync(join(installed, "dist", "cli.js"), FAILING_CLI);
    const handler = createRouteHandler(
      {
        root,
        voice: {
          agents: [{ command: process.execPath, kind: "acp", name: "Broken" }],
          apply: true,
        },
      },
      env
    );

    const refused = await handler(post({ ...START, agent: "broken" }));

    await expect(errorFrom(refused)).resolves.toBe(
      "Broken could not start: no such model."
    );
  });
});

describe("a page following edit mode", () => {
  const handler = createRouteHandler(
    { root: sandbox, voice: { apply: true } },
    env
  );

  it("reattaches from its cursor and reads up to the run's exit", async () => {
    await writeLog([...RUN, EXITED]);
    const response = await handler(routeRequest("/voice/apply?cursor=1"));
    await expect(streamed(response)).resolves.toStrictEqual([
      ...RUN.slice(1),
      EXITED,
    ]);
  });

  it("reads a new run from its start when its cursor is past the end", async () => {
    await writeLog([...RUN, EXITED]);
    const response = await handler(routeRequest("/voice/apply?cursor=40"));
    await expect(streamed(response)).resolves.toStrictEqual([...RUN, EXITED]);
  });

  it("gets lines the harness appends while it reads", async () => {
    await writeLog(RUN);
    const response = await handler(routeRequest("/voice/apply?cursor=3"));
    await appendFile(
      join(folder, "apply.jsonl"),
      `${JSON.stringify(EXITED)}\n`
    );
    await expect(streamed(response)).resolves.toStrictEqual([EXITED]);
  });

  it("hands its answer to the harness", async () => {
    const response = await handler(
      post({ id: "a-7-1", kind: "answer", optionId: "yes" })
    );
    expect(response.status).toBe(200);
    await expect(readAnswer(folder, "a-7-1")).resolves.toBe("yes");
  });

  it("can't start an agent the dev server doesn't run", async () => {
    const response = await handler(post({ ...START, agent: "nobody" }));
    expect(response.status).toBe(404);
  });
});
