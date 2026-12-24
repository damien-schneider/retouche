import { once } from "node:events";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";

import {
  LIVE_HEADER,
  livePairRequestSchema,
} from "../../../live/live-protocol";
import { sendWebResponse } from "../../adapters/node-http";
import { errorResponse, jsonResponse } from "../../json-response";
import { readLiveJson, readLiveSession, readLiveShot } from "../live-body";
import { livePath } from "../live-path";
import type { PairingCodes } from "./pairing-codes";
import type { ReceivedSessions } from "./received-sessions";

const LISTEN_HOST = "127.0.0.1";

export interface ListenerOptions {
  codes: PairingCodes;
  hasAgent: () => Promise<boolean>;
  onError: (reason: string) => void;
  onPaired: () => void;
  onTooManyCodes: () => void;
  /** The one site whose pages may talk to this computer. */
  origin: string;
  port: number;
  received: ReceivedSessions;
}

type Body = Pick<Request, "body" | "headers">;

/** The body as it streams in. One given up on is drained, so the page still gets its answer. */
function bodyOf(request: IncomingMessage): Body {
  const chunks: AsyncIterator<
    Buffer<ArrayBuffer>,
    undefined
  > = request.iterator({
    destroyOnReturn: false,
  });
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
    cancel: async () => {
      await chunks.return?.();
      request.resume();
    },
    pull: async (controller) => {
      const { done, value } = await chunks.next();
      if (done === true) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
  });
  const headers = new Headers();
  for (const name of ["content-length", "content-type"] as const) {
    headers.set(name, request.headers[name] ?? "");
  }
  return { body, headers };
}

function preflightAnswer({ headers }: IncomingMessage): Response {
  const response = new Response(null, {
    headers: {
      "access-control-allow-headers": `authorization, content-type, ${LIVE_HEADER}`,
      "access-control-allow-methods": "POST",
    },
    status: 204,
  });
  if (headers["access-control-request-private-network"] === "true") {
    response.headers.set("access-control-allow-private-network", "true");
  }
  return response;
}

async function pairAnswer(
  { codes, onPaired, onTooManyCodes }: ListenerOptions,
  request: IncomingMessage
): Promise<Response> {
  const read = await readLiveJson(bodyOf(request), livePairRequestSchema);
  if (!read.ok) {
    return errorResponse(read.error, read.status);
  }
  const token = codes.redeem(read.value.code);
  if (token !== null) {
    onPaired();
    return jsonResponse({ token });
  }
  if (codes.isExhausted) {
    onTooManyCodes();
  }
  return errorResponse("That code is wrong, or was used already.", 401);
}

async function sessionAnswer(
  { hasAgent, received }: ListenerOptions,
  request: IncomingMessage,
  id: string
): Promise<Response> {
  const read = await readLiveSession(bodyOf(request), id);
  if (!read.ok) {
    return errorResponse(read.error, read.status);
  }
  const receipt = await received.receive(read.value);
  return jsonResponse({ hasAgent: await hasAgent(), ...receipt });
}

async function shotAnswer(
  { received }: ListenerOptions,
  request: IncomingMessage,
  shot: { session: string; shot: string }
): Promise<Response> {
  const read = await readLiveShot(bodyOf(request));
  if (!read.ok) {
    return errorResponse(read.error, read.status);
  }
  return (await received.receiveShot(shot, read.value))
    ? new Response(null, { status: 204 })
    : errorResponse("No session here lists that screenshot.", 404);
}

/** What a page of the allowed site gets. */
async function pageAnswer(
  options: ListenerOptions,
  request: IncomingMessage
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return preflightAnswer(request);
  }
  if ((request.headers[LIVE_HEADER] ?? "") === "") {
    return errorResponse(`The ${LIVE_HEADER} header is missing.`, 403);
  }
  const path = livePath(request.url ?? "/", "id");
  if (request.method !== "POST" || path === null) {
    return errorResponse("Not found.", 404);
  }
  if (path.kind === "pair") {
    return await pairAnswer(options, request);
  }
  if (!options.codes.isPaired(request.headers.authorization)) {
    return errorResponse("Pair this page with the listener first.", 401);
  }
  if (path.kind === "session") {
    return await sessionAnswer(options, request, path.session);
  }
  return path.kind === "shot"
    ? await shotAnswer(options, request, path)
    : errorResponse("Not found.", 404);
}

async function safeAnswer(
  options: ListenerOptions,
  request: IncomingMessage
): Promise<Response> {
  try {
    return await pageAnswer(options, request);
  } catch (error) {
    options.onError(error instanceof Error ? error.message : String(error));
    return errorResponse("The listener could not save this.", 500);
  }
}

async function answer(
  options: ListenerOptions,
  request: IncomingMessage
): Promise<Response> {
  const { host, origin } = request.headers;
  // The host too: a site can point its own name at 127.0.0.1.
  if (
    host !== `${LISTEN_HOST}:${request.socket.localPort}` ||
    origin !== options.origin
  ) {
    return errorResponse("This listener serves another site.", 403);
  }
  const response = await safeAnswer(options, request);
  response.headers.set("access-control-allow-origin", options.origin);
  return response;
}

async function respond(
  options: ListenerOptions,
  request: IncomingMessage,
  serverResponse: ServerResponse
): Promise<void> {
  const response = await answer(options, request);
  response.headers.set("cache-control", "no-store");
  response.headers.set("vary", "Origin");
  await sendWebResponse(response, serverResponse);
}

/** Listens for one site on this computer only. Rejects when the port is taken. */
export async function startListener(options: ListenerOptions): Promise<Server> {
  const server = createServer((request, serverResponse) => {
    void respond(options, request, serverResponse);
  });
  server.listen(options.port, LISTEN_HOST);
  await once(server, "listening");
  return server;
}
