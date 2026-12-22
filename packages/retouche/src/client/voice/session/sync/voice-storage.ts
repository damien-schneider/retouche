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

const STORED_SESSION: StoredPreference<StoredSession | null> = {
  fallback: null,
  key: "retouche-voice",
  kind: "session",
  schema: storedSessionSchema.nullable(),
};

const LEFT_FOR_MS = 15 * 60_000;

export function readStoredSession(): StoredSession | null {
  return readStored(STORED_SESSION);
}

export function isLeftLongAgo(stored: StoredSession): boolean {
  return (
    !stored.isRecording &&
    stored.unsent === null &&
    Date.now() - stored.beatAt > LEFT_FOR_MS
  );
}

export function readKeptSession(): StoredSession | null {
  const stored = readStoredSession();
  if (stored && isLeftLongAgo(stored)) {
    storeSession(null);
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
  session: z.input<typeof storedSessionSchema> | null
): void {
  if (session) {
    writeStored(STORED_SESSION, storedSessionSchema.parse(session));
  } else {
    removeStored(STORED_SESSION);
  }
}
