import { parseArgs } from "node:util";

import { z } from "zod";

import { voiceIdSchema } from "../../../protocol";
import { REPORT_TOOL } from "../../../voice/follow-prompt";
import type { RouteEnv } from "../../options";
import { startAgentProcess } from "../agents/acp/acp-process";
import { REPORT_PROPERTIES, reportSchema } from "../follow/follow-mcp";
import { recordReport } from "../follow/follow-next";
import {
  type McpKit,
  type McpParams,
  type McpStdio,
  serveKit,
  type ToolReply,
} from "../mcp/mcp-server";
import { projectFolder } from "../user-folders";
import { readRun } from "./apply-files";
import { ALREADY_RUNNING, runHarness } from "./apply-harness";
import { reportServer } from "./apply-session";

export const APPLY_USAGE = `Usage: retouche apply --project <id>

  Run edit mode: hand each feedback card from the project's voice
  sessions to the coding agent picked in the page. The dev server
  starts it when \`voice.apply\` is on.

Usage: retouche report --project <id>

  Serve the ${REPORT_TOOL} tool to the edit-mode agent over MCP (stdio).\n`;

const REPORT_DESCRIPTION =
  "Reports how you handled the Retouche feedback card this turn is about: applied, skipped with why, or reverted. Call it once per card, before you end your turn.";

function fail(message: string): number {
  process.stderr.write(`${message}\n\n${APPLY_USAGE}`);
  return 1;
}

function projectArg(args: string[]): string | null {
  try {
    const { values } = parseArgs({
      args,
      options: { project: { type: "string" } },
    });
    const project = voiceIdSchema.safeParse(values.project);
    return project.success ? project.data : null;
  } catch {
    return null;
  }
}

async function report(folder: string, args: McpParams): Promise<ToolReply> {
  const parsed = reportSchema.safeParse(args);
  if (!parsed.success) {
    return { isError: true, text: z.prettifyError(parsed.error) };
  }
  const outcome = await recordReport(folder, parsed.data, Date.now());
  return outcome.ok
    ? { isError: false, text: outcome.value }
    : { isError: true, text: outcome.error };
}

function reportKit(folder: string): McpKit {
  return {
    prompts: [],
    tools: [
      {
        call: async (args) => await report(folder, args),
        entry: {
          description: REPORT_DESCRIPTION,
          inputSchema: {
            properties: REPORT_PROPERTIES,
            required: ["id", "outcome"],
            type: "object",
          },
          name: REPORT_TOOL,
        },
      },
    ],
  };
}

interface Target {
  folder: string;
  project: string;
}

function targetOf(env: RouteEnv, args: string[]): Target | null {
  const project = projectArg(args);
  const folder = project === null ? null : projectFolder(env, project);
  return project === null || folder === null ? null : { folder, project };
}

const NO_FOLDER =
  "Retouche needs --project <id> and a data folder: set HOME or XDG_DATA_HOME.";

/** Serves `report_feedback`, which records the agent's report on a card of `folder`'s followed session. */
export async function serveReport(
  stdio: McpStdio,
  folder: string
): Promise<void> {
  await serveKit(stdio, reportKit(folder));
}

export async function runReport(args: string[]): Promise<number> {
  const target = targetOf(process.env, args);
  if (target === null) {
    return fail(NO_FOLDER);
  }
  await serveReport(
    { input: process.stdin, output: process.stdout },
    target.folder
  );
  return 0;
}

function stopSignal(): AbortSignal {
  const controller = new AbortController();
  const stop = (): void => {
    controller.abort();
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  return controller.signal;
}

export async function runApply(
  args: string[],
  script: string
): Promise<number> {
  const env = process.env;
  const target = targetOf(env, args);
  if (target === null) {
    return fail(NO_FOLDER);
  }
  const { folder, project } = target;
  const run = await readRun(folder);
  if (run === null) {
    return fail("Start edit mode from the page: it picks the agent.");
  }
  const end = await runHarness({
    env,
    folder,
    now: Date.now,
    pid: process.pid,
    report: reportServer({ cli: script, env, project }),
    run,
    signal: stopSignal(),
    start: startAgentProcess,
  });
  if (end.kind === "busy") {
    return fail(ALREADY_RUNNING);
  }
  process.stderr.write(`${end.reason}\n`);
  return 0;
}
