import { z } from "zod";

import { LIVE_KEEP_MS, LIVE_SHOT_TYPE } from "../../../live/live-protocol";
import {
  type VoiceSession,
  type VoiceSessionRequest,
  voiceSessionSchema,
} from "../../../protocol";
import {
  recordShot,
  recordSpeech,
} from "../../../voice/session/session-changes";
import type {
  SessionBackend,
  ShotAddress,
  ShotUpload,
} from "../../voice/session/session-backend";
import {
  draftSession,
  type SessionDraft,
} from "../../voice/session/sync/session-view";
import {
  answerOf,
  inTransaction,
  openLiveDb,
  SESSIONS,
  settled,
  SHOTS,
  shotsOf,
} from "./live-db";

interface StorageEvents {
  /** The recording open on this page, kept however old it is. */
  openId: () => string | null;
  onRemoved: (id: string) => void;
  onWritten: (session: VoiceSession) => void;
}

const keysSchema = z.array(z.string());
// Written by a version of the page this one can't read: as good as absent.
const storedSchema = voiceSessionSchema.or(z.unknown().transform(() => null));

async function readSessions(
  transaction: IDBTransaction
): Promise<VoiceSession[]> {
  const stored = await answerOf(
    transaction.objectStore(SESSIONS).getAll(),
    z.array(storedSchema)
  );
  return stored.filter((session) => session !== null);
}

async function readSession(
  transaction: IDBTransaction,
  id: string
): Promise<VoiceSession | null> {
  return await answerOf(
    transaction.objectStore(SESSIONS).get(id),
    storedSchema
  );
}

async function writeSession(
  transaction: IDBTransaction,
  session: VoiceSession
): Promise<VoiceSession> {
  await settled(transaction.objectStore(SESSIONS).put(session));
  return session;
}

async function deleteSession(
  transaction: IDBTransaction,
  id: string
): Promise<void> {
  await Promise.all([
    settled(transaction.objectStore(SESSIONS).delete(id)),
    settled(transaction.objectStore(SHOTS).delete(shotsOf(id))),
  ]);
}

// Too old, or written by a version of the page this one can't read.
async function deleteUnkept(
  transaction: IDBTransaction,
  openId: string | null
): Promise<void> {
  const ids = await answerOf(
    transaction.objectStore(SESSIONS).getAllKeys(),
    keysSchema
  );
  const oldest = Date.now() - LIVE_KEEP_MS;
  const sessions = await readSessions(transaction);
  const kept = new Set(
    sessions
      .filter(({ id, startedAt }) => id === openId || startedAt >= oldest)
      .map(({ id }) => id)
  );
  await Promise.all(
    ids
      .filter((id) => !kept.has(id))
      .map(async (id) => {
        await deleteSession(transaction, id);
      })
  );
}

// The page asks again when the first answer got lost, with the millisecond its recording started.
async function createSession(
  transaction: IDBTransaction,
  { language, origin, startedAt }: SessionDraft
): Promise<VoiceSession> {
  const sessions = await readSessions(transaction);
  return (
    sessions.find(
      (each) => each.origin === origin && each.startedAt === startedAt
    ) ??
    (await writeSession(transaction, {
      ...draftSession({ language, origin, startedAt }),
      id: crypto.randomUUID(),
    }))
  );
}

async function changeSession(
  transaction: IDBTransaction,
  id: string,
  change: (session: VoiceSession) => VoiceSession
): Promise<VoiceSession> {
  const session = await readSession(transaction, id);
  if (session === null) {
    throw new Error("This recording is no longer in the browser.");
  }
  return await writeSession(transaction, {
    ...change(session),
    revision: session.revision + 1,
  });
}

async function applied(
  transaction: IDBTransaction,
  request: VoiceSessionRequest
): Promise<VoiceSession> {
  if (request.kind === "create") {
    return await createSession(transaction, request);
  }
  if (request.kind === "end") {
    return await changeSession(transaction, request.id, (session) => ({
      ...session,
      endedAt: request.endedAt,
    }));
  }
  if (request.kind === "record") {
    return await changeSession(transaction, request.id, (session) =>
      recordSpeech(session, request)
    );
  }
  throw new Error(`Nothing in the browser can ${request.kind} feedback.`);
}

/** Keeps recordings in this browser. Tabs share them, so every change reads and writes in one transaction. */
export class LiveStorage implements SessionBackend {
  readonly feedback = null;
  readonly #events: StorageEvents;
  #opened: Promise<IDBDatabase> | null = null;

  constructor(events: StorageEvents) {
    this.#events = events;
  }

  async change(request: VoiceSessionRequest): Promise<VoiceSession> {
    return await this.#write(
      async (transaction) => await applied(transaction, request)
    );
  }

  // Older WebKit stores no Blob in a private window. Read before the transaction, which would end meanwhile.
  async addShot({ image, session, shot }: ShotUpload): Promise<VoiceSession> {
    const bytes = await image.arrayBuffer();
    return await this.#write(async (transaction) => {
      const changed = await changeSession(transaction, session, (stored) =>
        recordShot(stored, { ...shot, path: "" })
      );
      await settled(
        transaction.objectStore(SHOTS).put(bytes, [session, shot.id])
      );
      return changed;
    });
  }

  async read(id: string): Promise<VoiceSession | null> {
    return await inTransaction(
      await this.#database(),
      "readonly",
      async (transaction) => await readSession(transaction, id)
    );
  }

  async readShot({ session, shot }: ShotAddress): Promise<Blob> {
    const bytes = await inTransaction(
      await this.#database(),
      "readonly",
      async (transaction) =>
        await answerOf(
          transaction.objectStore(SHOTS).get([session, shot]),
          z.instanceof(ArrayBuffer)
        )
    );
    return new Blob([bytes], { type: LIVE_SHOT_TYPE });
  }

  async list(): Promise<VoiceSession[]> {
    const sessions = await inTransaction(
      await this.#database(),
      "readonly",
      readSessions
    );
    return sessions.toSorted(
      (first, second) => second.startedAt - first.startedAt
    );
  }

  async remove(id: string): Promise<void> {
    await inTransaction(
      await this.#database(),
      "readwrite",
      async (transaction) => {
        await deleteSession(transaction, id);
      }
    );
    this.#events.onRemoved(id);
  }

  async #write(
    work: (transaction: IDBTransaction) => Promise<VoiceSession>
  ): Promise<VoiceSession> {
    const session = await inTransaction(
      await this.#database(),
      "readwrite",
      work
    );
    this.#events.onWritten(session);
    return session;
  }

  async #database(): Promise<IDBDatabase> {
    this.#opened ??= this.#open();
    try {
      return await this.#opened;
    } catch (error) {
      // A full disk may have room again at the next attempt.
      this.#opened = null;
      throw error;
    }
  }

  async #open(): Promise<IDBDatabase> {
    const database = await openLiveDb(() => {
      this.#opened = null;
    });
    await inTransaction(database, "readwrite", async (transaction) => {
      await deleteUnkept(transaction, this.#events.openId());
    });
    return database;
  }
}
