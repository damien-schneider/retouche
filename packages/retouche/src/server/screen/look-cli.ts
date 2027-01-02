import { z } from "zod";

import { cliOptions } from "../voice/follow/follow-cli";
import { cliCommand } from "../voice/follow/follow-route";
import { look } from "./look";
import { recordingsFolder } from "./recording/recording-files";
import {
  lookCommand,
  lookText,
  NO_RECORDING,
  NOTHING_SINCE,
} from "./seen/look-text";
import { markSchema } from "./seen/mark";
import { LOOK_USAGE } from "./usage";

const lookArgsSchema = z
  .object({
    after: markSchema.optional(),
    conversation: z
      .string()
      .regex(/^[\w-]+$/, "--conversation takes the id of a conversation")
      .optional(),
    wait: z.coerce.number().int().min(0).max(600).default(0),
  })
  .refine(
    ({ after, conversation }) =>
      after === undefined || conversation === undefined,
    "--after already says which conversation: leave out --conversation"
  );

function fail(message: string, usage = ""): number {
  process.stderr.write(`${message}\n${usage}`);
  return 1;
}

/** The desktop app starts the CLI from a script of its own, and names it in `RETOUCHE_COMMAND`. */
function commandFor(cli: string, env: NodeJS.ProcessEnv): string {
  const script = env.RETOUCHE_COMMAND;
  return script === undefined ? `${cliCommand(cli)} look` : lookCommand(script);
}

export async function runLook(args: string[], script: string): Promise<number> {
  const options = cliOptions(args, lookArgsSchema);
  if (!options.ok) {
    return fail(options.error, `\n${LOOK_USAGE}`);
  }
  if (process.platform !== "darwin") {
    return fail("Retouche records the screen of a Mac: run this on the Mac.");
  }
  const { after = null, conversation = null, wait } = options.value;
  const seen = await look({
    after,
    conversation,
    folder: recordingsFolder(process.env),
    now: Date.now,
    waitMs: wait * 1000,
  });
  if (!seen.ok) {
    return fail(seen.error);
  }
  if (seen.value === null) {
    process.stdout.write(`${after === null ? NO_RECORDING : NOTHING_SINCE}\n`);
    return 0;
  }
  const asked = { command: commandFor(script, process.env), now: Date.now() };
  process.stdout.write(`${lookText(seen.value, asked)}\n`);
  return 0;
}
