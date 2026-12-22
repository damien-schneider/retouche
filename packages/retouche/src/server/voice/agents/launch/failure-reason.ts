import { stripVTControlCharacters } from "node:util";

const REASON_MAX = 400;

const RUNTIME_FOOTER = /^(?:Bun|Node\.js) v\d/;

const THROWN = /^(?:error|\w*Error)\b[^:]*: \S/;

const SPACES = /\s+/g;

/** An error an agent reported, on one line: some span several, or hold a whole JSON body. */
export function oneLine(text: string): string {
  const line = stripVTControlCharacters(text).replaceAll(SPACES, " ").trim();
  return line.length > REASON_MAX ? `${line.slice(0, REASON_MAX - 1)}…` : line;
}

/** Why a process stopped, from what it printed: its last line, or the error it threw when it crashed and the runtime signed off with its version. */
export function failureReason(stderr: string): string {
  const lines = stripVTControlCharacters(stderr).trim().split("\n");
  const last = lines.at(-1) ?? "";
  const thrown = RUNTIME_FOOTER.test(last)
    ? lines.findLast((line) => THROWN.test(line))
    : undefined;
  return oneLine(thrown ?? last);
}
