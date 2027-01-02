import { vi } from "vitest";

import { look, type LookRequest } from "../look";
import { lookText } from "../seen/look-text";
import { type Mark, markSchema } from "../seen/mark";

const MARK = /--after (?<mark>[\w.-]+)/;

/** What an agent reads, once the time it waits has gone by on a fake clock. */
export async function readAnswer({
  after = null,
  conversation = null,
  folder,
  waitMs = 0,
}: Partial<LookRequest> & Pick<LookRequest, "folder">): Promise<string> {
  const reading = look({ after, conversation, folder, now: Date.now, waitMs });
  await vi.advanceTimersByTimeAsync(waitMs + 10_000);
  const seen = await reading;
  if (!seen.ok) {
    return seen.error;
  }
  return seen.value === null
    ? "none"
    : lookText(seen.value, { command: "retouche look", now: Date.now() });
}

export function markIn(text: string): Mark {
  return markSchema.parse(MARK.exec(text)?.groups?.mark);
}
