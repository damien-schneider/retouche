import { readFile, stat } from "node:fs/promises";

import { z } from "zod";

import {
  LIVE_FILE_EXTENSION,
  LIVE_MAX_SESSION_BYTES,
  LIVE_MAX_SHOT_BYTES,
  type LiveFile,
  liveFileSchema,
  type LiveSession,
} from "../../../live/live-protocol";
import { failure, type RouteOutcome } from "../../json-response";
import { parseImageDataUrl } from "../../voice/image-files";
import type { LiveShots } from "../import/live-import";
import { liveShotBytes } from "../live-body";
import { terminalLine } from "../terminal/terminal-text";

const MAX_FILE_BYTES = 150 * 1024 * 1024;

const MAX_ISSUES = 3;

/** Longest data URL of a screenshot under its limit: base64 takes 4 characters for 3 bytes. */
const MAX_SHOT_CHARS = Math.ceil(LIVE_MAX_SHOT_BYTES / 3) * 4 + 64;

const anyVersionSchema = z.object({
  format: z.literal("retouche-live"),
  version: z.number(),
});

const missingSchema = z.object({ code: z.literal("ENOENT") });

export interface OpenedFile {
  session: LiveSession;
  shots: LiveShots;
}

async function readText(path: string): Promise<RouteOutcome<string>> {
  try {
    const file = await stat(path);
    if (!file.isFile()) {
      return failure("It is not a file.", 400);
    }
    return file.size > MAX_FILE_BYTES
      ? failure("It is larger than 150 MB, more than a recording can be.", 413)
      : { ok: true, value: await readFile(path, "utf-8") };
  } catch (error) {
    if (missingSchema.safeParse(error).success) {
      return failure("There is no such file.", 404);
    }
    return failure(error instanceof Error ? error.message : String(error), 404);
  }
}

// The names under `shots` are the file's own words, and an agent may be reading this.
function fieldOf([field, ...rest]: PropertyKey[]): string {
  return field === "shots" ? field : [field, ...rest].map(String).join(".");
}

function issuesText({ issues }: z.ZodError): string {
  const listed = issues
    .slice(0, MAX_ISSUES)
    .map(({ message, path }) => `  ${fieldOf(path)}: ${message}`);
  const left = issues.length - listed.length;
  return [
    "Its content is not what a recording holds:",
    ...listed.map((line) => `  ${terminalLine(line)}`),
    ...(left > 0 ? [`  and ${left} more`] : []),
  ].join("\n");
}

function isWebOrigin(origin: string): boolean {
  return (
    URL.canParse(origin) &&
    /^https?:$/.test(new URL(origin).protocol) &&
    new URL(origin).origin === origin
  );
}

function decodedShots({ session, shots }: LiveFile): RouteOutcome<LiveShots> {
  const decoded = new Map<string, Uint8Array>();
  for (const { id } of session.shots) {
    const url = shots[id];
    if (url === undefined) {
      continue;
    }
    if (url.length > MAX_SHOT_CHARS) {
      return failure(`Screenshot ${id} is too large.`, 413);
    }
    const image = parseImageDataUrl(url);
    const bytes = image.ok ? liveShotBytes(image.value.bytes) : image;
    if (!bytes.ok) {
      return failure(`Screenshot ${id} is not a JPEG image.`, 415);
    }
    decoded.set(id, bytes.value);
  }
  return { ok: true, value: decoded };
}

export function parseLiveFile(text: string): RouteOutcome<OpenedFile> {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    return failure("It is not valid JSON, or it was cut short.", 400);
  }
  const known = anyVersionSchema.safeParse(content);
  if (!known.success) {
    return failure(
      `It is not a Retouche recording. Those end in ${LIVE_FILE_EXTENSION}.`,
      400
    );
  }
  if (known.data.version !== liveFileSchema.shape.version.value) {
    return failure(
      `It was made by another version of Retouche (format ${known.data.version}). Update retouche-dev here to the version the page runs.`,
      400
    );
  }
  const file = liveFileSchema.safeParse(content);
  if (!file.success) {
    return failure(issuesText(file.error), 400);
  }
  const { session } = file.data;
  if (Buffer.byteLength(JSON.stringify(session)) > LIVE_MAX_SESSION_BYTES) {
    return failure("Its session is larger than a page can record.", 413);
  }
  if (!isWebOrigin(session.origin)) {
    return failure("It does not say which site it was recorded on.", 400);
  }
  const shots = decodedShots(file.data);
  return shots.ok
    ? { ok: true, value: { session, shots: shots.value } }
    : shots;
}

/** The recording in the file at `path`, or in plain words why it can't be opened. */
export async function readLiveFile(
  path: string
): Promise<RouteOutcome<OpenedFile>> {
  const text = await readText(path);
  return text.ok ? parseLiveFile(text.value) : text;
}
