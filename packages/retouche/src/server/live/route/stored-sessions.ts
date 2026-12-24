import { createHash } from "node:crypto";

import { z } from "zod";

import {
  LIVE_KEEP_MS,
  type LiveListing,
  type LiveSession,
  liveSessionSchema,
} from "../../../live/live-protocol";
import { failure, type RouteOutcome } from "../../json-response";
import { createKeyedQueue } from "../../voice/keyed-queue";
import type { LiveStore } from "./live-store";

const MAX_SESSIONS_PER_OWNER = 50;

const OWNER_CHARS = 32;

/** How far ahead of the server a page's clock may run. */
const CLOCK_SKEW_MS = 10 * 60_000;

const MARK =
  /^(?<place>[0-9a-f]+\/[\w-]+)\/at\/(?<startedAt>\d+)-(?<revision>\d+)$/;

/** `<owner>/<session>`. */
type Place = string;

interface Mark {
  place: Place;
  revision: number;
  startedAt: number;
}

/** The person `access` named, as the first segment of every key they can reach. */
export function ownerOf(accessId: string): string {
  return createHash("sha256")
    .update(accessId)
    .digest("hex")
    .slice(0, OWNER_CHARS);
}

function sessionKey(place: Place): string {
  return `${place}/session.json`;
}

function shotKey(place: Place, shot: string): string {
  return `${place}/shots/${shot}.jpg`;
}

// The reader asks for the listing every few seconds: with these in a key, one `list` answers it.
function markKey({ place, revision, startedAt }: Mark): string {
  return `${place}/at/${startedAt}-${revision}`;
}

function markOf(key: string): Mark | null {
  const { place, revision, startedAt } = MARK.exec(key)?.groups ?? {};
  return place === undefined
    ? null
    : { place, revision: Number(revision), startedAt: Number(startedAt) };
}

/** The newest mark of each session: an interrupted write can leave an older one beside it. */
function marksIn(keys: readonly string[]): Mark[] {
  const newest = new Map<Place, Mark>();
  for (const key of keys) {
    const mark = markOf(key);
    if (
      mark !== null &&
      mark.revision >= (newest.get(mark.place)?.revision ?? 0)
    ) {
      newest.set(mark.place, mark);
    }
  }
  return [...newest.values()];
}

function isExpired({ startedAt }: Pick<Mark, "startedAt">): boolean {
  return Date.now() - startedAt > LIVE_KEEP_MS;
}

const storableSchema = z.object({
  revision: z.number().int().nonnegative(),
  startedAt: z.number().int().nonnegative(),
});

function canBeKept({ revision, startedAt }: LiveSession): boolean {
  return (
    storableSchema.safeParse({ revision, startedAt }).success &&
    startedAt <= Date.now() + CLOCK_SKEW_MS &&
    !isExpired({ startedAt })
  );
}

function missingFrom(
  { shots }: LiveSession,
  place: Place,
  keys: readonly string[]
): string[] {
  const here = new Set(keys);
  return shots
    .map(({ id }) => id)
    .filter((id) => !here.has(shotKey(place, id)));
}

export interface KeptSession {
  missingShots: string[];
  revision: number;
}

/** The sessions the route holds, over the app's own store. */
export class StoredSessions {
  readonly #serialize = createKeyedQueue();
  readonly #store: LiveStore;

  constructor(store: LiveStore) {
    this.#store = store;
  }

  async keep(
    owner: string,
    session: LiveSession
  ): Promise<RouteOutcome<KeptSession>> {
    if (!canBeKept(session)) {
      return failure("The session is too old, or its clock is wrong.", 400);
    }
    const place = `${owner}/${session.id}`;
    return await this.#serialize(
      place,
      async () => await this.#keepAt(place, session)
    );
  }

  async #keepAt(
    place: Place,
    session: LiveSession
  ): Promise<RouteOutcome<KeptSession>> {
    const stored = await this.read(place);
    const keys = await (stored === null
      ? this.#keysKept()
      : this.#store.list(`${place}/`));
    if (stored === null) {
      const [owner = ""] = place.split("/", 1);
      const others = marksIn(keys).filter(
        (mark) => mark.place.startsWith(`${owner}/`) && mark.place !== place
      );
      if (others.length >= MAX_SESSIONS_PER_OWNER) {
        return failure("Too many sessions this week.", 429);
      }
    }
    if (stored !== null && stored.revision > session.revision) {
      return {
        ok: true,
        value: { missingShots: [], revision: stored.revision },
      };
    }
    if (stored?.revision !== session.revision) {
      await this.#write(place, session, keys);
    }
    return {
      ok: true,
      value: {
        missingShots: missingFrom(session, place, keys),
        revision: session.revision,
      },
    };
  }

  async read(place: Place): Promise<LiveSession | null> {
    const bytes = await this.#store.get(sessionKey(place));
    if (bytes === null) {
      return null;
    }
    const session = liveSessionSchema.parse(
      JSON.parse(new TextDecoder().decode(bytes))
    );
    return isExpired(session) ? null : session;
  }

  async readShot(place: Place, shot: string): Promise<Uint8Array | null> {
    const session = await this.read(place);
    return session?.shots.some(({ id }) => id === shot) === true
      ? await this.#store.get(shotKey(place, shot))
      : null;
  }

  async keepShot(place: Place, shot: string, bytes: Uint8Array): Promise<void> {
    await this.#store.put(shotKey(place, shot), bytes);
  }

  async listing(): Promise<LiveListing> {
    const marks = marksIn(await this.#keysKept());
    return {
      sessions: marks.map(({ place, revision, startedAt }) => ({
        key: place.replace("/", "."),
        revision,
        startedAt,
      })),
    };
  }

  // The mark goes first: without one, a session whose write was cut short would never expire.
  async #write(
    place: Place,
    session: LiveSession,
    keys: readonly string[]
  ): Promise<void> {
    const { revision, startedAt } = session;
    const mark = markKey({ place, revision, startedAt });
    // Not empty: some stores refuse an empty value.
    await this.#store.put(mark, new TextEncoder().encode(String(revision)));
    await this.#store.put(
      sessionKey(place),
      new TextEncoder().encode(JSON.stringify(session))
    );
    const current = new Set([
      mark,
      sessionKey(place),
      ...session.shots.map(({ id }) => shotKey(place, id)),
    ]);
    const stale = keys.filter(
      (key) => key.startsWith(`${place}/`) && !current.has(key)
    );
    await Promise.all(stale.map(this.#store.delete));
  }

  /** Every key, once the sessions past their time are deleted. */
  async #keysKept(): Promise<string[]> {
    const keys = await this.#store.list("");
    const expired = marksIn(keys).filter(isExpired);
    for (const { place } of expired) {
      const own = keys.filter((key) => key.startsWith(`${place}/`));
      // The marks go last: a deletion cut short is found and finished the next time.
      const marks = own.filter((key) => markOf(key) !== null);
      const rest = own.filter((key) => markOf(key) === null);
      await Promise.all(rest.map(this.#store.delete));
      await Promise.all(marks.map(this.#store.delete));
    }
    const gone = new Set(expired.map(({ place }) => `${place}/`));
    return keys.filter((key) => !gone.has(`${key.split("/", 2).join("/")}/`));
  }
}
