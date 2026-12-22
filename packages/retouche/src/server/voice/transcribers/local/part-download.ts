import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";

import { z } from "zod";

import { isAlive } from "../../user-folders";
import type { ModelPart } from "./local-catalog";

const DRAFTS = ".downloads";
const DRAFT_OWNER = /^(?<pid>\d+)-/;

const exitSchema = z.tuple([z.number().nullable(), z.string().nullable()]);

export class DamagedDownloadError extends Error {
  override name = "DamagedDownloadError";
}

/** Clears the drafts of dev servers that are gone. A live one may be downloading into the same folder. */
export async function clearDeadDrafts(folder: string): Promise<void> {
  const drafts = join(folder, DRAFTS);
  const names = await readdir(drafts).catch((): string[] => []);
  await Promise.all(
    names
      .filter((name) => !isAlive(Number(DRAFT_OWNER.exec(name)?.groups?.pid)))
      .map(async (name) => {
        await rm(join(drafts, name), { force: true, recursive: true });
      })
  );
}

interface Unpacking {
  archive: string;
  signal: AbortSignal;
  target: string;
}

async function untar(
  { archive, signal }: Unpacking,
  folder: string
): Promise<void> {
  const tar = spawn("tar", ["-xf", archive, "-C", folder], {
    signal,
    stdio: "ignore",
  });
  const exit = await once(tar, "exit");
  const [code] = exitSchema.parse(exit);
  if (code !== 0) {
    throw new DamagedDownloadError("The archive couldn’t be unpacked.");
  }
}

const placedSchema = z.object({ code: z.enum(["EEXIST", "ENOTEMPTY"]) });

async function place(unpacked: string, target: string): Promise<void> {
  await mkdir(dirname(target), { mode: 0o700, recursive: true });
  try {
    await rename(unpacked, target);
  } catch (error) {
    // Another dev server that downloaded the same part placed it first.
    if (!placedSchema.safeParse(error).success) {
      throw error;
    }
  }
}

async function unpack(unpacking: Unpacking): Promise<void> {
  const unpacked = `${unpacking.archive}.unpacked`;
  await mkdir(unpacked, { mode: 0o700 });
  try {
    await untar(unpacking, unpacked);
    const entries = await readdir(unpacked);
    const [only] = entries;
    if (only === undefined || entries.length > 1) {
      throw new DamagedDownloadError("The archive holds more than one folder.");
    }
    await place(join(unpacked, only), unpacking.target);
  } finally {
    await rm(unpacked, { force: true, recursive: true });
  }
}

async function save(
  response: Response,
  draft: string,
  options: { onBytes: (count: number) => void; signal: AbortSignal }
): Promise<string> {
  if (!response.ok || response.body === null) {
    throw new Error(`the server answered ${response.status}`);
  }
  const { body } = response;
  const hash = createHash("sha256");
  await pipeline(
    async function* count() {
      for await (const chunk of body) {
        hash.update(chunk);
        options.onBytes(chunk.length);
        yield chunk;
      }
    },
    createWriteStream(draft, { mode: 0o600 }),
    { signal: options.signal }
  );
  return hash.digest("hex");
}

export async function downloadPart(
  part: ModelPart,
  options: {
    folder: string;
    onBytes: (count: number) => void;
    signal: AbortSignal;
  }
): Promise<void> {
  const { folder, signal } = options;
  const drafts = join(folder, DRAFTS);
  await mkdir(drafts, { mode: 0o700, recursive: true });
  const draft = join(
    drafts,
    `${process.pid}-${randomBytes(6).toString("hex")}`
  );
  try {
    const response = await fetch(part.url, { signal });
    const sha256 = await save(response, draft, options);
    if (sha256 !== part.sha256) {
      throw new DamagedDownloadError(
        "The file came back different from expected."
      );
    }
    const target = join(folder, part.path);
    if (part.isArchive) {
      await unpack({ archive: draft, signal, target });
    } else {
      await mkdir(dirname(target), { mode: 0o700, recursive: true });
      await rename(draft, target);
    }
  } finally {
    await rm(draft, { force: true });
  }
}
