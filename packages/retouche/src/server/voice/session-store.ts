import { createHash, randomBytes } from "node:crypto";
import { readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

import {
  VOICE_ID,
  type VoiceSession,
  voiceSessionSchema,
} from "../../protocol";
import { failure, type RouteOutcome } from "../json-response";
import { createKeyedQueue } from "./keyed-queue";
import { replacePrivateFile } from "./user-folders";

export interface NewSession {
  language: string;
  origin: string;
  startedAt: number;
}

export type SessionChange = (
  session: VoiceSession
) => Promise<RouteOutcome<VoiceSession>> | RouteOutcome<VoiceSession>;

export interface SessionStore {
  create: (fields: NewSession) => Promise<RouteOutcome<VoiceSession>>;
  list: () => Promise<VoiceSession[]>;
  read: (id: string) => Promise<VoiceSession | null>;
  remove: (id: string) => Promise<RouteOutcome<null>>;
  update: (
    id: string,
    change: SessionChange
  ) => Promise<RouteOutcome<VoiceSession>>;
}

const SESSION_FILE = "session.json";

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

// Leads every id, so folder names sort by time.
function dayAndTime(date: Date): string {
  const day = `${date.getFullYear()}${twoDigits(date.getMonth() + 1)}${twoDigits(date.getDate())}`;
  const time = `${twoDigits(date.getHours())}${twoDigits(date.getMinutes())}${twoDigits(date.getSeconds())}`;
  return `${day}-${time}`;
}

function sessionId(now: Date): string {
  return `${dayAndTime(now)}-${randomBytes(2).toString("hex")}`;
}

const LIVE_NAME = /-live-[0-9a-f]{12}$/;

/** Whether folder `name` holds a session recorded in production. No other session's id has this shape. */
export function isLiveName(name: string): boolean {
  return LIVE_NAME.test(name);
}

// Made from the key, never from the id the page sent: that one could be a development session's.
function liveSuffix(key: string): string {
  return `-live-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`;
}

async function liveSessionId(
  base: string,
  key: string
): Promise<string | undefined> {
  const names = await readdir(base).catch((): string[] => []);
  return names.find((name) => name.endsWith(liveSuffix(key)));
}

function blankSession(
  fields: NewSession,
  place: { folder: string; id: string }
): VoiceSession {
  return {
    ...fields,
    ...place,
    analysis: {
      agent: null,
      at: null,
      error: null,
      passageCount: 0,
      runs: [],
    },
    dismissed: [],
    endedAt: null,
    feedback: [],
    moments: [],
    passages: [],
    revision: 0,
    shots: [],
    undoAsked: [],
  };
}

export async function readSessionFile(
  folder: string
): Promise<VoiceSession | null> {
  try {
    const text = await readFile(join(folder, SESSION_FILE), "utf-8");
    const parsed = voiceSessionSchema.safeParse(JSON.parse(text));
    return parsed.success ? { ...parsed.data, folder } : null;
  } catch {
    return null;
  }
}

/** When the session at `folder` was last written, or null when it is gone. */
export async function sessionChangedAt(folder: string): Promise<number | null> {
  try {
    const { mtimeMs } = await stat(join(folder, SESSION_FILE));
    return mtimeMs;
  } catch {
    return null;
  }
}

async function sessionsIn(base: string): Promise<VoiceSession[]> {
  const names = await readdir(base).catch((): string[] => []);
  const found = await Promise.all(
    names
      .filter((name) => VOICE_ID.test(name))
      .map(async (name) => await readSessionFile(join(base, name)))
  );
  return found
    .filter((session) => session !== null)
    .toSorted((first, second) => second.startedAt - first.startedAt);
}

export const NO_FOLDER =
  "Retouche found no home folder to keep voice sessions in: set HOME or XDG_DATA_HOME, then restart the dev server.";

// Reads from disk each time: a second dev server on the project, or a reloaded
// Next.js route, writes the same files.
export class SessionFiles implements SessionStore {
  readonly #serialize = createKeyedQueue();
  readonly #baseFolder: () => string | null;

  constructor(baseFolder: () => string | null) {
    this.#baseFolder = baseFolder;
  }

  async read(id: string): Promise<VoiceSession | null> {
    const base = this.#baseFolder();
    if (base === null || !VOICE_ID.test(id)) {
      return null;
    }
    return await readSessionFile(join(base, id));
  }

  async create(fields: NewSession): Promise<RouteOutcome<VoiceSession>> {
    const base = this.#baseFolder();
    if (base === null) {
      return failure(NO_FOLDER, 500);
    }
    return await this.#serialize("create", async () => ({
      ok: true,
      value:
        (await this.#createdBefore(fields)) ?? (await this.#add(base, fields)),
    }));
  }

  // The page asks again when the first answer got lost. The millisecond its recording started tells it apart.
  async #createdBefore(fields: NewSession): Promise<VoiceSession | undefined> {
    const sessions = await this.list();
    return sessions.find(
      ({ origin, startedAt }) =>
        origin === fields.origin && startedAt === fields.startedAt
    );
  }

  async #add(base: string, fields: NewSession): Promise<VoiceSession> {
    let id = sessionId(new Date());
    while (await this.read(id)) {
      id = sessionId(new Date());
    }
    const session = blankSession(fields, { folder: join(base, id), id });
    await replacePrivateFile(
      join(session.folder, SESSION_FILE),
      JSON.stringify(session)
    );
    return session;
  }

  /** The session recorded in production that was saved under `key`. */
  async readLive(key: string): Promise<VoiceSession | null> {
    const base = this.#baseFolder();
    const id = base === null ? undefined : await liveSessionId(base, key);
    return id === undefined ? null : await this.read(id);
  }

  /**
   * Saves a session recorded in production, always to the same place for the
   * same `key`. A change that changes nothing is not written.
   */
  async saveLive(
    { key, ...fields }: NewSession & { key: string },
    change: (session: VoiceSession) => Promise<VoiceSession>
  ): Promise<RouteOutcome<VoiceSession>> {
    const base = this.#baseFolder();
    if (base === null) {
      return failure(NO_FOLDER, 500);
    }
    return await this.#serialize(key, async () => {
      // A page's clock can be wrong: a session from the future would stay the newest.
      const startedAt = Math.min(Math.max(0, fields.startedAt), Date.now());
      const id =
        (await liveSessionId(base, key)) ??
        `${dayAndTime(new Date(startedAt))}${liveSuffix(key)}`;
      const stored = await this.read(id);
      const session =
        stored ??
        blankSession({ ...fields, startedAt }, { folder: join(base, id), id });
      const changed = await change(session);
      if (stored !== null && isDeepStrictEqual(changed, stored)) {
        return { ok: true, value: stored };
      }
      const written = { ...changed, revision: session.revision + 1 };
      await replacePrivateFile(
        join(session.folder, SESSION_FILE),
        JSON.stringify(written)
      );
      return { ok: true, value: written };
    });
  }

  async list(): Promise<VoiceSession[]> {
    const base = this.#baseFolder();
    return base === null ? [] : await sessionsIn(base);
  }

  async remove(id: string): Promise<RouteOutcome<null>> {
    return await this.#serialize(id, async () => {
      const session = await this.read(id);
      if (!session) {
        return failure<null>(`No voice session ${id}.`, 404);
      }
      await rm(session.folder, { force: true, recursive: true });
      return { ok: true, value: null };
    });
  }

  async update(
    id: string,
    change: SessionChange
  ): Promise<RouteOutcome<VoiceSession>> {
    return await this.#serialize(id, async () => {
      const session = await this.read(id);
      if (!session) {
        return failure<VoiceSession>(`No voice session ${id}.`, 404);
      }
      const outcome = await change(session);
      if (!outcome.ok || outcome.value === session) {
        return outcome;
      }
      const written = { ...outcome.value, revision: session.revision + 1 };
      await replacePrivateFile(
        join(session.folder, SESSION_FILE),
        JSON.stringify(written)
      );
      return { ok: true, value: written };
    });
  }
}
