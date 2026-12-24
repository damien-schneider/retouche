import { z } from "zod";

import { voiceIdSchema, voiceSessionSchema } from "../../../../protocol";
import {
  readStored,
  removeStored,
  type StoredPreference,
  writeStored,
} from "../../../shell/stored-preference";
import { sessionDraftSchema } from "./session-view";

// What the dev server had not confirmed when the page went away. Screenshots are
// left out: a few of them would fill the browser's whole session storage.
const unsentRecordSchema = z.object({
  draft: sessionDraftSchema.nullable(),
  end: voiceSessionSchema.pick({ endedAt: true }).nullable(),
  moments: voiceSessionSchema.shape.moments,
  passages: voiceSessionSchema.shape.passages,
});

export type UnsentRecord = z.infer<typeof unsentRecordSchema>;

const storedSessionSchema = z.object({
  beatAt: z.number(),
  elapsedMs: z.number().nonnegative().default(0),
  // Null while the dev server has not created the session yet.
  id: voiceIdSchema.nullable(),
  // Set as the page goes away. A duplicated tab copies this storage from a page
  // that still records, and must not open the microphone on its own.
  isHandedOver: z.boolean().default(false),
  isRecording: z.boolean(),
  unsent: unsentRecordSchema.nullable().default(null),
});

export type StoredSession = z.infer<typeof storedSessionSchema>;

/** Where one kind of recording remembers, for this tab, which session is open. */
export type SessionSlot = StoredPreference<StoredSession | null>;

export function sessionSlot(key: string): SessionSlot {
  return {
    fallback: null,
    key,
    kind: "session",
    schema: storedSessionSchema.nullable(),
  };
}

export const DEV_SLOT = sessionSlot("retouche-voice");

const LEFT_FOR_MS = 15 * 60_000;

export function readStoredSession(slot = DEV_SLOT): StoredSession | null {
  return readStored(slot);
}

export function isLeftLongAgo(stored: StoredSession): boolean {
  return (
    !stored.isRecording &&
    stored.unsent === null &&
    Date.now() - stored.beatAt > LEFT_FOR_MS
  );
}

export function readKeptSession(slot = DEV_SLOT): StoredSession | null {
  const stored = readStoredSession(slot);
  if (stored && isLeftLongAgo(stored)) {
    storeSession(null, slot);
    return null;
  }
  return stored;
}

export function markSessionSeen(id: string): void {
  const stored = readStoredSession();
  if (stored?.id === id && !stored.isRecording) {
    storeSession({ ...stored, beatAt: Date.now() });
  }
}

export function storeSession(
  session: z.input<typeof storedSessionSchema> | null,
  slot = DEV_SLOT
): void {
  if (session) {
    writeStored(slot, storedSessionSchema.parse(session));
  } else {
    removeStored(slot);
  }
}
