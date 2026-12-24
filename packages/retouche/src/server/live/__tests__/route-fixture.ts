import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { onTestFinished } from "vitest";
import { z } from "zod";

import type { LiveSession } from "../../../live/live-protocol";
import { sendWebResponse, toWebRequest } from "../../adapters/node-http";
import {
  createLiveRoute,
  folderStore,
  type LiveRouteOptions,
  type LiveStore,
} from "../route/live-route";
import { type Answered, sendTo } from "./live-fixture";

export const READ_TOKEN = "r".repeat(40);

export const ROUTE_PATH = "/api/retouche-live";

export const listeningSchema = z.object({ port: z.number() });

export interface RunningRoute {
  origin: string;
  port: number;
  /** The keys the app's store holds. */
  stored: () => Promise<string[]>;
}

/** The person signed in is whoever the cookie names. */
function signedIn(request: Request): { id: string } | null {
  const id = request.headers.get("cookie");
  return id === null ? null : { id };
}

/** An app that mounts the route, on a real server. */
export async function runningRoute(
  options: Partial<LiveRouteOptions> = {}
): Promise<RunningRoute> {
  const store: LiveStore =
    options.store ??
    folderStore(mkdtempSync(join(tmpdir(), "retouche-route-")));
  const route = createLiveRoute({
    access: signedIn,
    readToken: READ_TOKEN,
    store,
    ...options,
  });
  const respond = async (
    request: IncomingMessage,
    response: ServerResponse
  ): Promise<void> => {
    const read = await toWebRequest(request, response);
    const answer =
      read instanceof Response
        ? read
        : await (request.method === "GET" ? route.GET : route.POST)(read);
    await sendWebResponse(answer, response);
  };
  const server = createServer((request, response) => {
    void respond(request, response);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  const { port } = listeningSchema.parse(server.address());
  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    stored: async () => {
      const keys = await store.list("");
      return keys.toSorted();
    },
  };
}

type Headers = Record<string, string | undefined>;

const STAFF = { cookie: "anna", "sec-fetch-site": "same-origin" };

export async function postSession(
  { port }: RunningRoute,
  session: LiveSession,
  headers: Headers = {}
): Promise<Answered> {
  return await sendTo(port, {
    body: JSON.stringify(session),
    headers: { ...STAFF, ...headers },
    path: `${ROUTE_PATH}/sessions/${session.id}`,
  });
}

export async function postShot(
  { port }: RunningRoute,
  { body, path }: { body: Uint8Array; path: string },
  headers: Headers = {}
): Promise<Answered> {
  return await sendTo(port, {
    body,
    headers: { ...STAFF, "content-type": "image/jpeg", ...headers },
    path: `${ROUTE_PATH}${path}`,
  });
}

export async function readRoute(
  { port }: RunningRoute,
  path: string,
  token = READ_TOKEN
): Promise<Answered> {
  return await sendTo(port, {
    headers: { authorization: `Bearer ${token}` },
    method: "GET",
    path: `${ROUTE_PATH}${path}`,
  });
}
