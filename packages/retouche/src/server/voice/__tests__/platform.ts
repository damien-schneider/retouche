import { symlinkSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";

export const IS_WINDOWS = process.platform === "win32";

/** How long to wait for what a command does once started: a busy machine takes seconds to start one. */
export const COMMAND_WAIT = { timeout: 15_000 };

function writeBatch(path: string, script: string): string {
  const batch = `${path}.cmd`;
  const start = `node "%~dp0\\${relative(dirname(path), script)}" %*`;
  writeFileSync(batch, ["@ECHO off", start, ""].join("\r\n"));
  return batch;
}

/**
 * Writes `code` as a command named `path`, started the way npm starts one on
 * this platform, and returns the file the system starts.
 */
export function writeNodeCommand(path: string, code: string): string {
  const script = `${path}.cjs`;
  writeFileSync(script, code);
  if (IS_WINDOWS) {
    return writeBatch(path, script);
  }
  writeFileSync(
    path,
    `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`,
    { mode: 0o755 }
  );
  return path;
}

/** Puts the command written at `path` in a bin folder as `link`, the way npm does. */
export function linkNodeCommand(path: string, link: string): void {
  if (IS_WINDOWS) {
    writeBatch(link, `${path}.cjs`);
  } else {
    symlinkSync(path, link);
  }
}
