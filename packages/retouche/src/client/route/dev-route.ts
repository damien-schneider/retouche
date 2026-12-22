import { z } from "zod";

import {
  ENDPOINTS,
  errorBodySchema,
  pairTokenSchema,
  REQUEST_HEADER,
  RETOUCHE_VERSION,
  ROUTE_BASE,
  type RouteStatus,
  routeMarkerSchema,
  type SourceFile,
  sourceFileSchema,
  STATUS_VOICE_PARAM,
  statusSchema,
  unpairedBodySchema,
} from "../../protocol";
import { PairingBlockedError } from "./pairing-blocked-error";

export type RouteProbe =
  | { kind: "missing" }
  | { kind: "outdated" }
  | { kind: "ready"; status: RouteStatus }
  | { kind: "refused"; message: string }
  | { kind: "unpaired" };

const MISSING: RouteProbe = { kind: "missing" };

export interface SourceRequest {
  column: number | null;
  fileName: string;
  line: number | null;
  mappedCode: string | null;
}

export class DevRouteError extends Error {
  readonly isRouteReason: boolean;
  readonly status: number;

  constructor(message: string, status: number, isRouteReason = true) {
    super(message);
    this.name = "DevRouteError";
    this.isRouteReason = isRouteReason;
    this.status = status;
  }
}

interface DevRouteRequest {
  body?: unknown;
  endpoint: string;
  search?: URLSearchParams;
  signal?: AbortSignal;
}

const NO_TOKEN = "unpaired";

let pairing: Promise<string> | null = null;

async function forgottenOnFailure(started: Promise<string>): Promise<string> {
  try {
    return await started;
  } catch (error) {
    pairing = null;
    throw error;
  }
}

async function pairWith(port: number): Promise<string> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`, {
      cache: "no-store",
    });
    return pairTokenSchema.parse(await response.json()).token;
  } catch (error) {
    throw new PairingBlockedError(port, error);
  }
}

// Several requests wait on one pairing, so a caller that aborts only stops waiting.
async function untilAborted(
  shared: Promise<string>,
  signal: AbortSignal | undefined
): Promise<string> {
  if (!signal) {
    return await shared;
  }
  const aborted = Promise.withResolvers<never>();
  const onAbort = () => {
    aborted.reject(signal.reason);
  };
  signal.addEventListener("abort", onAbort, { once: true });
  if (signal.aborted) {
    onAbort();
  }
  try {
    return await Promise.race([shared, aborted.promise]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

async function sendDevRoute(
  request: DevRouteRequest,
  token: string
): Promise<Response> {
  const search = request.search ? `?${request.search.toString()}` : "";
  const hasBody = request.body !== undefined;
  return await fetch(`${ROUTE_BASE}${request.endpoint}${search}`, {
    body: hasBody ? JSON.stringify(request.body) : null,
    headers: hasBody
      ? { "content-type": "application/json", [REQUEST_HEADER]: token }
      : { [REQUEST_HEADER]: token },
    method: hasBody ? "POST" : "GET",
    signal: request.signal ?? null,
  });
}

async function pairPortOf(
  endpoint: string,
  response: Response
): Promise<number | null> {
  const mayBeUnpaired =
    response.status === 401 || (response.ok && endpoint === ENDPOINTS.status);
  if (!mayBeUnpaired) {
    return null;
  }
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  const unpaired = unpairedBodySchema.safeParse(body);
  return unpaired.success ? unpaired.data.pair : null;
}

// The status answers 200 to a page that has yet to pair, where any other endpoint puts a 401 in the console.
async function firstPairing(): Promise<string> {
  const { status: endpoint } = ENDPOINTS;
  // A server that does not answer fails the waiting request itself, which reports it.
  const port = await sendDevRoute({ endpoint }, NO_TOKEN)
    .then(async (response) => await pairPortOf(endpoint, response))
    .catch(() => null);
  return port === null ? NO_TOKEN : await pairWith(port);
}

async function pairedResponse(request: DevRouteRequest): Promise<Response> {
  const { endpoint, signal } = request;
  if (endpoint !== ENDPOINTS.status) {
    pairing ??= forgottenOnFailure(firstPairing());
  }
  const used = pairing;
  const token = used ? await untilAborted(used, signal) : NO_TOKEN;
  const response = await sendDevRoute(request, token);
  const port = await pairPortOf(endpoint, response);
  if (port === null) {
    return response;
  }
  if (pairing === null || pairing === used) {
    pairing = forgottenOnFailure(pairWith(port));
  }
  return await sendDevRoute(request, await untilAborted(pairing, signal));
}

async function requestDevRoute(request: DevRouteRequest): Promise<Response> {
  const response = await pairedResponse(request);
  if (response.ok) {
    return response;
  }
  const body: unknown = await response.json().catch(() => null);
  const failure = errorBodySchema.safeParse(body);
  if (failure.success) {
    throw new DevRouteError(failure.data.error, response.status);
  }
  throw new DevRouteError(
    `The Retouche dev route answered ${response.status}.`,
    response.status,
    false
  );
}

export async function callDevRoute<Schema extends z.ZodType>(
  options: DevRouteRequest & { schema: Schema }
): Promise<z.infer<Schema>> {
  const response = await requestDevRoute(options);
  const body: unknown = await response.json();
  return options.schema.parse(body);
}

export async function fetchDevRouteBlob(
  request: DevRouteRequest
): Promise<Blob> {
  const response = await requestDevRoute(request);
  return await response.blob();
}

interface LineStream<Schema extends z.ZodType> {
  onLine: (line: z.infer<Schema>) => void;
  schema: Schema;
}

function readLines<Schema extends z.ZodType>(
  pending: string,
  stream: LineStream<Schema>
): string {
  const lines = pending.split("\n");
  const rest = lines.pop() ?? "";
  for (const line of lines) {
    if (line.trim() !== "") {
      stream.onLine(stream.schema.parse(JSON.parse(line)));
    }
  }
  return rest;
}

export async function streamDevRoute<Schema extends z.ZodType>(
  options: DevRouteRequest & LineStream<Schema>
): Promise<void> {
  const response = await requestDevRoute(options);
  if (response.body === null) {
    return;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        readLines(`${pending}\n`, options);
        return;
      }
      pending = readLines(pending + value, options);
    }
  } catch (error) {
    // Nobody reads the rest, so the dev server can stop the work behind it.
    await reader.cancel(error);
    throw error;
  }
}

export async function probeDevRoute(isVoiceOn: boolean): Promise<RouteProbe> {
  try {
    const body = await callDevRoute({
      endpoint: ENDPOINTS.status,
      schema: z.unknown(),
      ...(isVoiceOn && {
        search: new URLSearchParams({ [STATUS_VOICE_PARAM]: "1" }),
      }),
    });
    const status = statusSchema.safeParse(body);
    if (status.success && status.data.version === RETOUCHE_VERSION) {
      return { kind: "ready", status: status.data };
    }
    return routeMarkerSchema.safeParse(body).success
      ? { kind: "outdated" }
      : MISSING;
  } catch (error) {
    if (error instanceof PairingBlockedError) {
      return { kind: "unpaired" };
    }
    // A 404, or an answer without an error body, comes from the app itself.
    return error instanceof DevRouteError &&
      error.isRouteReason &&
      error.status !== 404
      ? { kind: "refused", message: error.message }
      : MISSING;
  }
}

export async function fetchSourceFile(
  request: SourceRequest
): Promise<SourceFile> {
  const search = new URLSearchParams({ file: request.fileName });
  if (request.line !== null) {
    search.set("line", String(request.line));
  }
  if (request.column !== null) {
    search.set("column", String(request.column));
  }
  return await callDevRoute({
    endpoint: ENDPOINTS.source,
    schema: sourceFileSchema,
    search,
  });
}
