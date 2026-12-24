import type { z } from "zod";

const DB_NAME = "retouche-live";
const DB_VERSION = 1;

export const SESSIONS = "sessions";
/** Apart from the sessions, so that listing those never loads an image. */
export const SHOTS = "shots";

export async function settled(request: IDBRequest): Promise<void> {
  const answer = Promise.withResolvers<null>();
  request.addEventListener("success", () => {
    answer.resolve(null);
  });
  request.addEventListener("error", () => {
    answer.reject(request.error);
  });
  await answer.promise;
}

export async function answerOf<Schema extends z.ZodType>(
  request: IDBRequest,
  schema: Schema
): Promise<z.infer<Schema>> {
  await settled(request);
  return schema.parse(request.result);
}

async function finished(transaction: IDBTransaction): Promise<void> {
  const end = Promise.withResolvers<null>();
  transaction.addEventListener("complete", () => {
    end.resolve(null);
  });
  // A full disk aborts at the commit, after every request succeeded.
  transaction.addEventListener("abort", () => {
    end.reject(transaction.error);
  });
  await end.promise;
}

/** The keys `[session, shot]` of every screenshot of `session`: arrays sort after strings. */
export function shotsOf(session: string): IDBKeyRange {
  return IDBKeyRange.bound([session], [session, []]);
}

export async function inTransaction<Result>(
  database: IDBDatabase,
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => Promise<Result>
): Promise<Result> {
  const transaction = database.transaction([SESSIONS, SHOTS], mode);
  const [result] = await Promise.all([
    work(transaction),
    finished(transaction),
  ]);
  return result;
}

export async function openLiveDb(onGone: () => void): Promise<IDBDatabase> {
  const opened = Promise.withResolvers<IDBDatabase>();
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.addEventListener("upgradeneeded", () => {
    request.result.createObjectStore(SESSIONS, { keyPath: "id" });
    request.result.createObjectStore(SHOTS);
  });
  request.addEventListener("success", () => {
    opened.resolve(request.result);
  });
  request.addEventListener("error", () => {
    opened.reject(request.error);
  });
  const database = await opened.promise;
  // The browser cleared the site's data, or a newer version of the page waits to change the store.
  database.addEventListener("close", onGone);
  database.addEventListener("versionchange", () => {
    database.close();
    onGone();
  });
  return database;
}
