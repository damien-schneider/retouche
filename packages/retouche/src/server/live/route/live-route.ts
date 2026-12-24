import { LIVE_HEADER, LIVE_SHOT_TYPE } from "../../../live/live-protocol";
import { isSameSecret } from "../../guard/same-secret";
import {
  errorResponse,
  imageResponse,
  jsonResponse,
} from "../../json-response";
import { readLiveSession, readLiveShot } from "../live-body";
import { type LivePath, livePath } from "../live-path";
import {
  liveCode,
  type LiveCodeAnswers,
  type LiveCodeSource,
} from "./live-code";
import type { LiveStore } from "./live-store";
import {
  type LiveTranscriber,
  liveTranscriber,
  type LiveTranscriberOptions,
} from "./live-transcriber";
import { ownerOf, StoredSessions } from "./stored-sessions";

export { folderStore } from "./live-store";
export type { LiveStore } from "./live-store";
export type { LiveCodeSource } from "./live-code";

const MIN_READ_TOKEN_CHARS = 32;

type Access = { id: string } | null;

export interface LiveRouteOptions {
  /** Who may record: a stable id for a person allowed to, null for anyone else. */
  access: (request: Request) => Access | Promise<Access>;
  /** Reads the file `retouche code` wrote. Whoever may record then sees the code of the element they pick. */
  code?: LiveCodeSource | undefined;
  /** What `retouche listen --route` reads with, at least 32 characters. Without it nobody can read. */
  readToken: string | undefined;
  store: LiveStore;
  /** What turns speech into text for browsers that can't. Whoever may record spends its key. */
  transcriber?: LiveTranscriberOptions | undefined;
}

export interface LiveRoute {
  GET: (request: Request) => Promise<Response>;
  POST: (request: Request) => Promise<Response>;
}

// One answer for everything refused or missing, so it never tells which.
function notFound(): Response {
  return errorResponse("Not found.", 404);
}

function hostOf(origin: string): string | null {
  return URL.canParse(origin) ? new URL(origin).host : null;
}

/** Browsers send Sec-Fetch-Site; the few that don't still send Origin with a POST. */
function isSameOrigin({ headers, url }: Request): boolean {
  const site = headers.get("sec-fetch-site");
  if (site !== null) {
    return site === "same-origin";
  }
  const origin = headers.get("origin");
  return (
    origin !== null &&
    hostOf(origin) === (headers.get("host") ?? new URL(url).host)
  );
}

function carriesLiveHeader({ headers }: Request): boolean {
  return (headers.get(LIVE_HEADER) ?? "") !== "";
}

async function writerId(
  { access }: LiveRouteOptions,
  request: Request
): Promise<string | null> {
  if (!(carriesLiveHeader(request) && isSameOrigin(request))) {
    return null;
  }
  try {
    const allowed = await access(request);
    return allowed?.id ?? null;
  } catch (error) {
    console.error("Retouche refused a recording: `access` threw.", error);
    return null;
  }
}

async function postSession(
  sessions: StoredSessions,
  request: Request,
  { owner, session: id }: { owner: string; session: string }
): Promise<Response> {
  const read = await readLiveSession(request, id);
  const kept = read.ok ? await sessions.keep(owner, read.value) : read;
  return kept.ok
    ? jsonResponse({ hasAgent: null, ...kept.value })
    : errorResponse(kept.error, kept.status);
}

async function postShot(
  sessions: StoredSessions,
  request: Request,
  { place, shot }: { place: string; shot: string }
): Promise<Response> {
  const session = await sessions.read(place);
  if (session?.shots.some(({ id }) => id === shot) !== true) {
    return notFound();
  }
  const read = await readLiveShot(request);
  if (!read.ok) {
    return errorResponse(read.error, read.status);
  }
  await sessions.keepShot(place, shot, read.value);
  return new Response(null, { status: 204 });
}

interface LiveServices {
  code: LiveCodeAnswers | null;
  sessions: StoredSessions;
  transcriber: LiveTranscriber | null;
}

async function answerWriter(
  { code, sessions, transcriber }: LiveServices,
  request: Request,
  { owner, path }: { owner: string; path: LivePath | null }
): Promise<Response> {
  if (path?.kind === "session") {
    return await postSession(sessions, request, {
      owner,
      session: path.session,
    });
  }
  if (path?.kind === "shot") {
    return await postShot(sessions, request, {
      place: `${owner}/${path.session}`,
      shot: path.shot,
    });
  }
  if (path?.kind === "code") {
    return code === null
      ? jsonResponse({ places: null })
      : await code.answer(request);
  }
  if (path?.kind === "transcribers") {
    return jsonResponse({
      transcribers: transcriber === null ? [] : [transcriber.listed],
    });
  }
  return path?.kind === "transcript" && transcriber !== null
    ? await transcriber.hear(request)
    : notFound();
}

function isReader({ readToken }: LiveRouteOptions, request: Request): boolean {
  return (
    readToken !== undefined &&
    carriesLiveHeader(request) &&
    isSameSecret(request.headers.get("authorization"), `Bearer ${readToken}`)
  );
}

async function answerReader(
  sessions: StoredSessions,
  path: LivePath | null
): Promise<Response> {
  if (path?.kind === "sessions") {
    return jsonResponse(await sessions.listing());
  }
  if (path?.kind === "session") {
    const session = await sessions.read(path.session.replace(".", "/"));
    return session === null ? notFound() : jsonResponse(session);
  }
  if (path?.kind === "shot") {
    const place = path.session.replace(".", "/");
    const bytes = await sessions.readShot(place, path.shot);
    return bytes === null
      ? notFound()
      : imageResponse(new Uint8Array(bytes), LIVE_SHOT_TYPE);
  }
  return notFound();
}

/**
 * Receives what staff record on the deployed app, and hands it to
 * `retouche listen --route`. Mount both handlers on every path under one
 * folder, like `app/api/retouche-live/[...path]/route.ts`.
 */
export function createLiveRoute(options: LiveRouteOptions): LiveRoute {
  const { code, readToken, store, transcriber } = options;
  if (readToken !== undefined && readToken.length < MIN_READ_TOKEN_CHARS) {
    throw new Error(
      `createLiveRoute: readToken needs at least ${MIN_READ_TOKEN_CHARS} characters. Make one with \`openssl rand -hex 32\`.`
    );
  }
  const sessions = new StoredSessions(store);
  const services: LiveServices = {
    code: code === undefined ? null : liveCode(code),
    sessions,
    transcriber:
      transcriber === undefined ? null : liveTranscriber(transcriber),
  };
  return {
    GET: async (request) => {
      const path = livePath(new URL(request.url).pathname, "key");
      return isReader(options, request)
        ? await answerReader(sessions, path)
        : notFound();
    },
    POST: async (request) => {
      const path = livePath(new URL(request.url).pathname, "id");
      const accessId = await writerId(options, request);
      return accessId === null
        ? notFound()
        : await answerWriter(services, request, {
            owner: ownerOf(accessId),
            path,
          });
    },
  };
}
