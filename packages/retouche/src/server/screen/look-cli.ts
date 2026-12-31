import { z } from "zod";

import { cliOptions } from "../voice/follow/follow-cli";
import { cliCommand } from "../voice/follow/follow-route";
import { look } from "./look";
import { recordingsFolder } from "./recording/recording-files";
import { lookCommand, lookText, NO_RECORDING } from "./seen/look-text";
import { LOOK_USAGE } from "./usage";

const MARK = /^(?<recording>[\w-]+)\.(?<line>\d+)$/;

const lookArgsSchema = z.object({
  after: z
    .string()
    .regex(MARK, "--after takes the mark the last look printed")
    .transform((mark) => {
      const [recording = "", line] = mark.split(".");
      return { line: Number(line), recording };
    })
    .optional(),
  wait: z.coerce.number().int().min(0).max(600).default(0),
});

function fail(message: string, usage = ""): number {
  process.stderr.write(`${message}\n${usage}`);
  return 1;
}

/** The Mac app starts the CLI from a script of its own, and names it in `RETOUCHE_COMMAND`. */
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
  const { after = null, wait } = options.value;
  const seen = await look({
    after,
    folder: recordingsFolder(process.env),
    now: Date.now,
    waitMs: wait * 1000,
  });
  if (!seen.ok) {
    return fail(seen.error);
  }
  const command = commandFor(script, process.env);
  process.stdout.write(
    `${seen.value === null ? NO_RECORDING : lookText(seen.value, command)}\n`
  );
  return 0;
}
