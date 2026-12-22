import { type FSWatcher, watch } from "node:fs";
import { appendFile, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import { agentChoicesSchema, VOICE_ID, voiceIdSchema } from "../../../protocol";
import {
  type ApplyLine,
  applyLineSchema,
} from "../../../voice/apply/apply-wire";
import { BEAT_MS } from "../follow/follow-files";
import { isAlive, replacePrivateFile, writePrivateFile } from "../user-folders";

const LOG = "apply.jsonl";
const RUN = "apply-run.json";
const LOCK = "apply-lock.json";
const STOP = "apply-stop.json";
const ANSWER_PREFIX = "apply-answer-";
const REREAD_MS = 2000;

/** A lock whose holder stopped beating this long ago is left over from a crash. */
const STALE_MS = 3 * BEAT_MS;

const runFileSchema = z.object({
  agent: z.object({
    args: z.array(z.string()),
    command: z.string(),
    env: z.record(z.string(), z.string()),
    name: z.string(),
    signInCommand: z.string().nullable(),
  }),
  choices: agentChoicesSchema,
  defaults: agentChoicesSchema,
  session: voiceIdSchema.nullable(),
  workspace: z.string(),
});

/** What the dev route hands `retouche apply`: the agent to launch, its settings, the session on the page and the repo. */
export type RunFile = z.infer<typeof runFileSchema>;

const lockSchema = z.object({
  agent: z.string(),
  beatAt: z.number(),
  pid: z.number().int(),
  startedAt: z.number(),
});

export type ApplyLock = z.infer<typeof lockSchema>;

const answerSchema = z.object({ optionId: z.string().nullable() });

async function readJson<T>(
  path: string,
  schema: z.ZodType<T>
): Promise<T | null> {
  try {
    const parsed = schema.safeParse(JSON.parse(await readFile(path, "utf-8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function readRun(folder: string): Promise<RunFile | null> {
  return await readJson(join(folder, RUN), runFileSchema);
}

export async function writeRun(folder: string, run: RunFile): Promise<void> {
  await replacePrivateFile(join(folder, RUN), JSON.stringify(run));
}

export function isLive(lock: ApplyLock, now: number): boolean {
  return now - lock.beatAt < STALE_MS && isAlive(lock.pid);
}

export async function readLock(folder: string): Promise<ApplyLock | null> {
  return await readJson(join(folder, LOCK), lockSchema);
}

const existsErrorSchema = z.object({ code: z.literal("EEXIST") });

async function createLock(path: string, lock: ApplyLock): Promise<boolean> {
  try {
    await writeFile(path, JSON.stringify(lock), { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    if (existsErrorSchema.safeParse(error).success) {
      return false;
    }
    throw error;
  }
}

/** Takes the project's one harness slot; false while another live harness holds it. */
export async function takeLock(
  folder: string,
  lock: ApplyLock
): Promise<boolean> {
  const path = join(folder, LOCK);
  if (await createLock(path, lock)) {
    return true;
  }
  const held = await readLock(folder);
  if (held !== null && isLive(held, lock.beatAt)) {
    return false;
  }
  await rm(path, { force: true });
  return await createLock(path, lock);
}

/** Renews the lock; false when another harness took it, as one may while this machine slept. */
export async function beatLock(
  folder: string,
  lock: ApplyLock
): Promise<boolean> {
  const held = await readLock(folder);
  if (held !== null && held.pid !== lock.pid) {
    return false;
  }
  await replacePrivateFile(join(folder, LOCK), JSON.stringify(lock));
  return true;
}

export async function releaseLock(folder: string, pid: number): Promise<void> {
  const held = await readLock(folder);
  if (held?.pid === pid) {
    await rm(join(folder, LOCK), { force: true });
  }
}

export async function askStop(folder: string, at: number): Promise<void> {
  await replacePrivateFile(join(folder, STOP), JSON.stringify({ at }));
}

export async function isStopAsked(folder: string): Promise<boolean> {
  return (
    (await readJson(join(folder, STOP), z.object({ at: z.number() }))) !== null
  );
}

function answerPath(folder: string, id: string): string {
  return join(folder, `${ANSWER_PREFIX}${id}.json`);
}

export function isApprovalId(id: string): boolean {
  return VOICE_ID.test(id);
}

export async function writeAnswer(
  folder: string,
  answer: { id: string; optionId: string | null }
): Promise<void> {
  await replacePrivateFile(
    answerPath(folder, answer.id),
    JSON.stringify({ optionId: answer.optionId })
  );
}

/** The page's answer to approval `id`: an option id, null to cancel, or undefined while unanswered. */
export async function readAnswer(
  folder: string,
  id: string
): Promise<string | null | undefined> {
  const answer = await readJson(answerPath(folder, id), answerSchema);
  return answer === null ? undefined : answer.optionId;
}

/** Clears what a previous harness left: its stop request and its answers. */
export async function clearControls(folder: string): Promise<void> {
  const names = await readdir(folder).catch((): string[] => []);
  await Promise.all(
    names
      .filter((name) => name === STOP || name.startsWith(ANSWER_PREFIX))
      .map(async (name) => {
        await rm(join(folder, name), { force: true });
      })
  );
}

function isControl(name: string | null): boolean {
  return (
    name === null || name.startsWith(STOP) || name.startsWith(ANSWER_PREFIX)
  );
}

// fs.watch misses events on some file systems, so a slow re-read backs it up.
function watchFolder(
  folder: string,
  isWatched: (name: string | null) => boolean,
  onChange: () => void
): () => void {
  let watcher: FSWatcher | null = null;
  try {
    watcher = watch(folder, (_event, name) => {
      if (isWatched(name)) {
        onChange();
      }
    });
    watcher.on("error", () => {});
  } catch {
    watcher = null;
  }
  const timer = setInterval(onChange, REREAD_MS);
  return () => {
    watcher?.close();
    clearInterval(timer);
  };
}

/** Calls `onChange` when the page asks to stop or answers an approval. */
export function watchControls(
  folder: string,
  onChange: () => void
): () => void {
  return watchFolder(folder, isControl, onChange);
}

export interface ApplyLog {
  /** Resolves once every line written so far is on disk. */
  flushed: () => Promise<void>;
  write: (line: ApplyLine) => void;
}

async function appendAfter(
  previous: Promise<void>,
  path: string,
  line: ApplyLine
): Promise<void> {
  await previous;
  try {
    await appendFile(path, `${JSON.stringify(line)}\n`, { mode: 0o600 });
  } catch (error) {
    // A full disk loses this line, never the agent's turn.
    process.stderr.write(
      `Retouche could not write ${path}: ${String(error)}\n`
    );
  }
}

/**
 * Starts a fresh `apply.jsonl` with `first`, then appends lines in the order
 * they are written, until `lost` aborts: the file is another harness's by then.
 */
export async function openLog(
  folder: string,
  first: ApplyLine,
  lost: AbortSignal
): Promise<ApplyLog> {
  const path = join(folder, LOG);
  await writePrivateFile(path, `${JSON.stringify(first)}\n`);
  let written = Promise.resolve();
  return {
    flushed: async () => {
      await written;
    },
    write: (line) => {
      if (!lost.aborted) {
        written = appendAfter(written, path, line);
      }
    },
  };
}

function logLine(line: string): ApplyLine[] {
  try {
    const parsed = applyLineSchema.safeParse(JSON.parse(line));
    return parsed.success ? [parsed.data] : [];
  } catch {
    return [];
  }
}

/** The complete lines of `apply.jsonl`; a line still being appended is left for the next read. */
export async function readLog(folder: string): Promise<ApplyLine[]> {
  const text = await readFile(join(folder, LOG), "utf-8").catch(() => "");
  return text.split("\n").slice(0, -1).flatMap(logLine);
}

function isLog(name: string | null): boolean {
  return name === null || name === LOG;
}

export function watchLog(folder: string, onChange: () => void): () => void {
  return watchFolder(folder, isLog, onChange);
}
