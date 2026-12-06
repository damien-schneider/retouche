import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";

import { z } from "zod";

import type { ModelPart } from "./local-catalog";

export const DRAFTS = ".downloads";

const exitSchema = z.tuple([z.number().nullable(), z.string().nullable()]);

export class DamagedDownloadError extends Error {
  override name = "DamagedDownloadError";
}

async function untar(archive: string, folder: string): Promise<void> {
  const tar = spawn("tar", ["-xf", archive, "-C", folder], { stdio: "ignore" });
  const exit = await once(tar, "exit");
  const [code] = exitSchema.parse(exit);
  if (code !== 0) {
    throw new DamagedDownloadError("The archive couldn’t be unpacked.");
  }
}

async function unpack(archive: string, target: string): Promise<void> {
  const unpacked = `${archive}.unpacked`;
  await mkdir(unpacked, { mode: 0o700 });
  try {
    await untar(archive, unpacked);
    const entries = await readdir(unpacked);
    const [only] = entries;
    if (only === undefined || entries.length > 1) {
      throw new DamagedDownloadError("The archive holds more than one folder.");
    }
    await mkdir(dirname(target), { mode: 0o700, recursive: true });
    await rename(join(unpacked, only), target);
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
  const draft = join(drafts, randomBytes(6).toString("hex"));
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
      await unpack(draft, target);
    } else {
      await mkdir(dirname(target), { mode: 0o700, recursive: true });
      await rename(draft, target);
    }
  } finally {
    await rm(draft, { force: true });
  }
}
