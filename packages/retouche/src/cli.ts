#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { z } from "zod";

import { WATCHED_GROUPS } from "./rules/class-groups";
import {
  APPLY_USAGE,
  runApply,
  runReport,
} from "./server/voice/apply/apply-cli";
import {
  FOLLOW_USAGE,
  runMcp,
  runNext,
} from "./server/voice/follow/follow-cli";

const USAGE = `Usage: retouche prompt [tarball-url | --local]

  Print the setup prompt to hand to your coding agent.
  The prompt installs the package from npm. A tarball URL installs
  that tarball instead, and --local the one \`bun run pack\` builds
  in the retouche repo.\n`;

const tarballUrl = z.url({ protocol: /^https?$/ });

const packageManifest = z.object({ name: z.string() });

function packageName(): string {
  const manifest = readFileSync(
    new URL("../package.json", import.meta.url),
    "utf-8"
  );
  return packageManifest.parse(JSON.parse(manifest)).name;
}

function localTarball(): string | null {
  const tarball = fileURLToPath(new URL("../retouche.tgz", import.meta.url));
  if (existsSync(tarball)) {
    return tarball;
  }
  process.stderr.write(`No tarball at ${tarball}\n\n${USAGE}`);
  return null;
}

function installSource(argument: string | undefined): string | null {
  if (argument === undefined) {
    return `${packageName()}@latest`;
  }
  if (argument === "--local") {
    return localTarball();
  }
  const url = tarballUrl.safeParse(argument);
  if (url.success) {
    return url.data;
  }
  process.stderr.write(`Not an http(s) URL: ${argument}\n\n${USAGE}`);
  return null;
}

function printPrompt(source: string): void {
  const prompt = readFileSync(
    new URL("../PROMPT.md", import.meta.url),
    "utf-8"
  );
  process.stdout.write(
    prompt
      .replaceAll("{{RETOUCHE_PACKAGE}}", source)
      .replaceAll(
        "{{PROPERTIES}}",
        WATCHED_GROUPS.map((group) => `\`${group}\``).join(", ")
      )
  );
}

const HELP_FLAGS = new Set(["--help", "-h"]);

const [command = "", ...args] = process.argv.slice(2);
const asksHelp = args.some((arg) => HELP_FLAGS.has(arg));
const isFollowCommand = command === "next" || command === "mcp";
const isApplyCommand = command === "apply" || command === "report";
const COMMANDS_USAGE = `${USAGE}\n${FOLLOW_USAGE}\n${APPLY_USAGE}`;

if (command === "" || command === "help" || HELP_FLAGS.has(command)) {
  process.stdout.write(COMMANDS_USAGE);
} else if (command === "prompt" && asksHelp) {
  process.stdout.write(USAGE);
} else if (isFollowCommand && asksHelp) {
  process.stdout.write(FOLLOW_USAGE);
} else if (isApplyCommand && asksHelp) {
  process.stdout.write(APPLY_USAGE);
} else if (command === "prompt") {
  const source = installSource(args[0]);
  if (source === null) {
    process.exitCode = 1;
  } else {
    printPrompt(source);
  }
} else if (command === "next") {
  process.exitCode = await runNext(args, process.argv[1] ?? "retouche");
} else if (command === "mcp") {
  process.exitCode = await runMcp(args);
} else if (command === "apply") {
  process.exitCode = await runApply(args, process.argv[1] ?? "retouche");
} else if (command === "report") {
  process.exitCode = await runReport(args);
} else {
  process.stderr.write(`Unknown command: ${command}\n\n${COMMANDS_USAGE}`);
  process.exitCode = 1;
}
