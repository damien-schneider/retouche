import { parseArgs } from "node:util";

import { z } from "zod";

import { voiceIdSchema } from "../../../protocol";
import { FOLLOW_OUTCOMES } from "../../../voice/follow-cards";
import { failure, type RouteOutcome } from "../../json-response";
import type { FollowReport } from "./follow-feed";
import { noteSchema, serveMcp } from "./follow-mcp";
import { followNext } from "./follow-next";
import { cliCommand } from "./follow-route";

export const FOLLOW_USAGE = `Usage: retouche next --project <id> [--applied|--skipped|--reverted <card>] [--note <text>] [--wait <seconds>]

  Wait for what the developer says next in their voice session and
  print it. Report the card you just handled in the same call.

Usage: retouche mcp --project <id>

  Serve the same feed to a coding agent over MCP (stdio).\n`;

const CLI_WAIT_SECONDS = 50;

const nextArgsSchema = z.object({
  applied: voiceIdSchema.optional(),
  note: noteSchema,
  project: voiceIdSchema,
  reverted: voiceIdSchema.optional(),
  skipped: voiceIdSchema.optional(),
  wait: z.coerce.number().int().min(0).max(600).default(CLI_WAIT_SECONDS),
});

type NextArgs = z.infer<typeof nextArgsSchema>;

// parseArgs refuses a value that starts with a dash, as a project id does for a
// folder like `(shop)` or `.app`, and a note can. Every option here takes a value.
function withDashedValues(args: string[], flags: Set<string>): string[] {
  const joined: string[] = [];
  for (const arg of args) {
    const flag = joined.at(-1);
    const [name = ""] = arg.split("=", 1);
    if (
      flag !== undefined &&
      flags.has(flag) &&
      arg.startsWith("-") &&
      !flags.has(name)
    ) {
      joined.splice(-1, 1, `${flag}=${arg}`);
    } else {
      joined.push(arg);
    }
  }
  return joined;
}

/** The options `schema` names, each read as `--name <value>`. */
export function cliOptions<Options extends z.ZodObject>(
  args: string[],
  schema: Options
): RouteOutcome<z.output<Options>> {
  const names = Object.keys(schema.shape);
  try {
    const { values } = parseArgs({
      args: withDashedValues(args, new Set(names.map((name) => `--${name}`))),
      options: Object.fromEntries(
        names.map((name) => [name, { type: "string" as const }])
      ),
    });
    const options = schema.safeParse(values);
    return options.success
      ? { ok: true, value: options.data }
      : failure(z.prettifyError(options.error), 400);
  } catch (error) {
    return failure(error instanceof Error ? error.message : String(error), 400);
  }
}

function reportsOf(args: NextArgs): FollowReport[] {
  return FOLLOW_OUTCOMES.flatMap((outcome) => {
    const id = args[outcome];
    return id === undefined ? [] : [{ id, note: args.note, outcome }];
  });
}

function fail(message: string): number {
  process.stderr.write(`${message}\n\n${FOLLOW_USAGE}`);
  return 1;
}

export async function runNext(args: string[], script: string): Promise<number> {
  const read = cliOptions(args, nextArgsSchema);
  if (!read.ok) {
    return fail(read.error);
  }
  const options = read.value;
  const reports = reportsOf(options);
  if (reports.length > 1) {
    return fail("Report one card at a time.");
  }
  const outcome = await followNext({
    env: process.env,
    now: Date.now,
    project: options.project,
    reply: {
      kind: "cli",
      next: `${cliCommand(script)} next --project ${options.project}`,
    },
    report: reports[0] ?? null,
    waitMs: options.wait * 1000,
    workspace: process.cwd(),
  });
  if (!outcome.ok) {
    return fail(outcome.error);
  }
  process.stdout.write(`${outcome.value}\n`);
  return 0;
}

export async function runMcp(args: string[]): Promise<number> {
  const options = cliOptions(args, z.object({ project: voiceIdSchema }));
  if (!options.ok) {
    return fail(options.error);
  }
  await serveMcp({
    env: process.env,
    input: process.stdin,
    output: process.stdout,
    project: options.value.project,
  });
  return 0;
}
