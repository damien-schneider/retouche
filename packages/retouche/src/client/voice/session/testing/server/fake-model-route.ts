import { http, HttpResponse } from "msw";

import {
  ENDPOINTS,
  type ListedTranscriber,
  type LocalModel,
  ROUTE_BASE,
} from "../../../../../protocol";
import {
  type VoiceModelLine,
  type VoiceModelRequest,
  voiceModelRequestSchema,
} from "../../../../../voice/transcription-wire";
import { network } from "../../../../testing/network";
import type { VoiceServer } from "./voice-server";

type ListedLocal = Extract<ListedTranscriber, { source: "local" }>;

export interface ModelServer {
  hangUp: () => void;
  received: VoiceModelRequest[];
  refuseWith: (error: string) => void;
  say: (line: VoiceModelLine) => void;
}

export const LOCAL_FOLDER =
  "/Users/you/Library/Application Support/retouche/local-speech";

export function localModel(
  id: LocalModel,
  state: ListedLocal["state"] = "missing"
): ListedLocal {
  const name = id.replace("local-", "Local ");
  return {
    download: state === "ready" ? 0 : 486_000_000,
    folder: LOCAL_FOLDER,
    id,
    model: "Nemotron 3.5",
    name: name.charAt(0).toUpperCase() + name.slice(1),
    source: "local",
    state,
  };
}

function setState(
  server: VoiceServer,
  id: LocalModel,
  state: ListedLocal["state"]
): void {
  server.transcribers = server.transcribers.map((each) =>
    each.id === id ? localModel(id, state) : each
  );
}

const FINAL_STATES: Record<
  Exclude<VoiceModelLine["kind"], "progress">,
  ListedLocal["state"]
> = { cancelled: "missing", done: "ready", failed: "missing" };

interface OpenDownload {
  id: LocalModel;
  stream: ReadableStreamDefaultController<Uint8Array>;
}

interface ModelRoute extends ModelServer {
  open: OpenDownload | null;
  refusal: string | null;
}

function modelRoute(server: VoiceServer): ModelRoute {
  const encoder = new TextEncoder();
  const route: ModelRoute = {
    hangUp: () => {
      const { open } = route;
      if (open !== null) {
        setState(server, open.id, "missing");
        open.stream.close();
        route.open = null;
      }
    },
    open: null,
    received: [],
    refusal: null,
    refuseWith: (error) => {
      route.refusal = error;
    },
    say: (line) => {
      const { open } = route;
      if (open === null) {
        throw new Error("No download is open");
      }
      open.stream.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      if (line.kind !== "progress") {
        setState(server, open.id, FINAL_STATES[line.kind]);
        open.stream.close();
        route.open = null;
      }
    },
  };
  return route;
}

function answer(
  server: VoiceServer,
  route: ModelRoute,
  asked: VoiceModelRequest
): Response {
  if (route.refusal !== null) {
    return HttpResponse.json({ error: route.refusal }, { status: 409 });
  }
  if (asked.action === "download") {
    setState(server, asked.model, "downloading");
    const body = new ReadableStream<Uint8Array>({
      start: (stream) => {
        route.open = { id: asked.model, stream };
      },
    });
    return new HttpResponse(body, {
      headers: { "content-type": "application/x-ndjson" },
    });
  }
  if (asked.action === "cancel" && route.open !== null) {
    route.say({ kind: "cancelled" });
  } else if (asked.action !== "warm") {
    setState(server, asked.model, "missing");
  }
  return HttpResponse.json({ transcribers: server.transcribers });
}

export function serveModelRoute(server: VoiceServer): ModelServer {
  const route = modelRoute(server);
  network.use(
    http.post(`${ROUTE_BASE}${ENDPOINTS.voiceModel}`, async ({ request }) => {
      const asked = voiceModelRequestSchema.parse(await request.json());
      route.received.push(asked);
      return answer(server, route, asked);
    })
  );
  return route;
}
