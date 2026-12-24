import type { LiveMoment } from "../../../live/live-protocol";
import { readStamp } from "../../../stamp/stamp";

// Far more files than one recording points at. Each unknown one costs a search through the history.
const MAX_FILES = 200;

function fileOf(stamp: string | null): string | null {
  return stamp === null ? null : (readStamp(stamp)?.blob ?? null);
}

/** The stamps of each moment, blank past the files one session may have looked up. */
export function lookedUpStamps(
  moments: readonly LiveMoment[]
): (string | null)[][] {
  const files = new Set<string>();
  const isLookedUp = (file: string): boolean => {
    if (files.size < MAX_FILES) {
      files.add(file);
    }
    return files.has(file);
  };
  return moments.map(({ element }) =>
    element.stamps.map((stamp) => {
      const file = fileOf(stamp);
      return file !== null && isLookedUp(file) ? stamp : null;
    })
  );
}
