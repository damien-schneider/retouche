import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function inTempFolder<T>(
  prefix: string,
  work: (folder: string) => Promise<T>
): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), prefix));
  try {
    return await work(folder);
  } finally {
    // A process the agent left behind can hold a file here for a while. The
    // system clears its temp folder, so a leftover never costs the answer.
    await rm(folder, {
      force: true,
      maxRetries: 5,
      recursive: true,
      retryDelay: 100,
    }).catch(() => null);
  }
}
