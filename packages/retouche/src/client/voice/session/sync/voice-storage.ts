import { z } from "zod";

import { voiceIdSchema } from "../../../../protocol";
import {
  readStored,
  removeStored,
  type StoredPreference,
  writeStored,
} from "../../../shell/stored-preference";

const storedSessionSchema = z.object({
  beatAt: z.number(),
  elapsedMs: z.number().nonnegative().default(0),
  id: voiceIdSchema,
  isRecording: z.boolean(),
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
  return !stored.isRecording && Date.now() - stored.beatAt > LEFT_FOR_MS;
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

export function storeSession(session: StoredSession | null): void {
  if (session) {
    writeStored(STORED_SESSION, session);
  } else {
    removeStored(STORED_SESSION);
  }
}
