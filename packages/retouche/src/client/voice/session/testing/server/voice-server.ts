import { http, HttpResponse } from "msw";

import {
  BUILT_IN_AGENTS,
  type CatalogAgent,
  ENDPOINTS,
  type ListedTranscriber,
  RETOUCHE_VERSION,
  ROUTE_BASE,
  STATUS_MARKER,
  STATUS_VOICE_PARAM,
  TRANSCRIBER_PROVIDER_NAMES,
  type VoiceAgent,
  type VoiceSession,
  voiceAnalysisQuerySchema,
  voiceAnalysisRequestSchema,
  voiceFigureUploadSchema,
  voiceHistoryRequestSchema,
  voiceSessionRequestSchema,
  voiceShotUploadSchema,
} from "../../../../../protocol";
import { sessionSummary } from "../../../../../server/voice/history/session-summary";
import {
  type AgentSettings,
  agentSettingsQuerySchema,
  type VoiceRunStep,
} from "../../../../../voice/analysis-wire";
import {
  followModeSchema,
  type VoiceFollow,
} from "../../../../../voice/follow-cards";
import {
  voiceKeyRequestSchema,
  voiceStreamRequestSchema,
  voiceTranscriptRequestSchema,
} from "../../../../../voice/transcription-wire";
import { network } from "../../../../testing/network";
import { wordOffsetsOf } from "../fake-media-recorder";
import { forgetWordsSaid, wordsSaid } from "../voice-browser";
import { analyzed, previewOf, streamedAnalysis } from "./fake-analysis";
import {
  applyRoute,
  type FakeApply,
  fakeApply,
  type FakeApplyState,
} from "./fake-apply";
import { changed, created, upsert } from "./fake-sessions";

export interface RouteCall {
  body: unknown;
  method: string;
  path: string;
  search: URLSearchParams;
}

export interface VoiceServer {
  agentSettings: Map<string, AgentSettings>;
  apply: FakeApply;
  analysisSteps: VoiceRunStep[];
  calls: RouteCall[];
  catalog: CatalogAgent[];
  comeBack: () => void;
  dropAnalysis: () => void;
  failAnalysisWith: (error: string) => void;
  failTranscriptsWith: (error: string) => void;
  follow: VoiceFollow;
  goDown: () => void;
  holdAnalysis: () => () => void;
  holdTranscriptOf: (spoken: string) => () => void;
  refuseKeysWith: (error: string) => void;
  sessions: Map<string, VoiceSession>;
  transcribers: ListedTranscriber[];
}

interface ServerState extends VoiceServer {
  apply: FakeApplyState;
  analysisError: string | null;
  analysisGate: Promise<null> | null;
  isAnalysisDropped: boolean;
  isDown: boolean;
  keyError: string | null;
  transcriptError: string | null;
  transcriptGates: Map<string, Promise<null>>;
}

function agentOf(id: string): VoiceAgent {
  const known = BUILT_IN_AGENTS.find((agent) => agent.id === id);
  return { id, name: known?.name ?? id };
}

const MISSING = () => Response.json({ error: "Not found." }, { status: 404 });

function write(server: ServerState, id: string, session: VoiceSession) {
  const revision = (server.sessions.get(id)?.revision ?? 0) + 1;
  const written = { ...session, revision };
  server.sessions.set(id, written);
  return written;
}

function answer(server: ServerState, id: string, session: VoiceSession) {
  return Response.json(write(server, id, session));
}

function sessionRoute(server: ServerState, call: RouteCall): Response {
  if (call.method === "GET") {
    const found = server.sessions.get(call.search.get("id") ?? "");
    return found ? Response.json(found) : MISSING();
  }
  const request = voiceSessionRequestSchema.parse(call.body);
  if (request.kind === "create") {
    const id = `session-${server.sessions.size + 1}`;
    return answer(server, id, created(request, id));
  }
  const session = server.sessions.get(request.id);
  return session
    ? answer(server, request.id, changed(session, request))
    : MISSING();
}

function analysisRoute(server: ServerState, call: RouteCall): Response {
  if (call.method === "GET") {
    const query = voiceAnalysisQuerySchema.parse(
      Object.fromEntries(call.search)
    );
    const found = server.sessions.get(query.session);
    return found ? Response.json(previewOf(found, query.images)) : MISSING();
  }
  const request = voiceAnalysisRequestSchema.parse(call.body);
  const started = server.sessions.get(request.session);
  if (!started) {
    return MISSING();
  }
  const gate = server.analysisGate;
  return streamedAnalysis(server.analysisSteps, async () => {
    await gate;
    const session = server.sessions.get(request.session);
    if (!session) {
      return null;
    }
    const { analysis, feedback } = analyzed(
      started,
      { agent: agentOf(request.agent), images: request.images },
      server.analysisError
    );
    const dismissed = new Set(session.dismissed.map(({ id }) => id));
    return write(server, request.session, {
      ...session,
      analysis,
      feedback: feedback.filter(({ id }) => !dismissed.has(id)),
    });
  });
}

function shotRoute(server: ServerState, call: RouteCall): Response {
  if (call.method === "GET") {
    return new Response(new Blob(["shot"], { type: "image/jpeg" }));
  }
  const upload = voiceShotUploadSchema.parse(call.body);
  const session = server.sessions.get(upload.session);
  const shot = {
    ...upload.shot,
    path: `/tmp/retouche/${upload.session}/shots/${upload.shot.id}.jpg`,
  };
  return session
    ? answer(server, upload.session, {
        ...session,
        shots: upsert(session.shots, [shot]),
      })
    : MISSING();
}

async function transcriptRoute(
  server: ServerState,
  call: RouteCall
): Promise<Response> {
  const { audio } = voiceTranscriptRequestSchema.parse(call.body);
  const spoken = atob(audio.slice(audio.indexOf(",") + 1));
  await server.transcriptGates.get(spoken);
  if (server.transcriptError !== null) {
    return Response.json({ error: server.transcriptError }, { status: 502 });
  }
  const wordOffsetMs = wordOffsetsOf(spoken);
  return Response.json(
    wordOffsetMs ? { text: spoken, wordOffsetMs } : { text: spoken }
  );
}

async function streamRoute(
  server: ServerState,
  call: RouteCall
): Promise<Response> {
  const request = voiceStreamRequestSchema.parse(call.body);
  if (request.action === "end") {
    await server.transcriptGates.get(wordsSaid());
  }
  if (server.transcriptError !== null) {
    return Response.json({ error: server.transcriptError }, { status: 502 });
  }
  const stream =
    request.action === "open"
      ? `stream-${server.calls.length}`
      : request.stream;
  const text = wordsSaid();
  if (request.action === "end") {
    forgetWordsSaid();
  }
  return Response.json({ stream, text });
}

function keyRoute(server: ServerState, call: RouteCall): Response {
  const { key, provider } = voiceKeyRequestSchema.parse(call.body);
  if (server.keyError !== null) {
    return Response.json({ error: server.keyError }, { status: 400 });
  }
  const others = server.transcribers.filter(({ id }) => id !== provider);
  const name = TRANSCRIBER_PROVIDER_NAMES[provider];
  server.transcribers =
    key === null
      ? others
      : [{ id: provider, name, source: "saved" }, ...others];
  return Response.json({ transcribers: server.transcribers });
}

function figureRoute(server: ServerState, call: RouteCall): Response {
  const upload = voiceFigureUploadSchema.parse(call.body);
  const session = server.sessions.get(upload.session);
  const feedback = session?.feedback.map((item) =>
    item.id === upload.feedback
      ? { ...item, figure: `figures/${item.id}.png` }
      : item
  );
  return session && feedback
    ? answer(server, upload.session, { ...session, feedback })
    : MISSING();
}

function historyRoute(server: ServerState, call: RouteCall): Response {
  if (call.method === "POST") {
    const request = voiceHistoryRequestSchema.parse(call.body);
    if (!server.sessions.delete(request.delete)) {
      return MISSING();
    }
  }
  const sessions = [...server.sessions.values()]
    .map(sessionSummary)
    .toSorted((first, second) => second.startedAt - first.startedAt);
  return Response.json({ sessions });
}

function statusRoute(server: ServerState, call: RouteCall): Response {
  const withVoice = call.search.has(STATUS_VOICE_PARAM);
  return Response.json({
    agents: withVoice
      ? [{ ...agentOf("claude"), kind: "command", state: "ready" }]
      : [],
    catalog: withVoice ? server.catalog : [],
    editor: "vscode",
    follow: withVoice ? { command: "node retouche", project: "app" } : null,
    isListing: false,
    marker: STATUS_MARKER,
    transcribers: withVoice ? server.transcribers : [],
    version: RETOUCHE_VERSION,
  });
}

function agentRoute(server: ServerState, call: RouteCall): Response {
  const { agent, model } = agentSettingsQuerySchema.parse(
    Object.fromEntries(call.search)
  );
  return Response.json(
    server.agentSettings.get(`${agent}/${model ?? ""}`) ??
      server.agentSettings.get(agent) ?? { kind: "ready", settings: [] }
  );
}

function followRoute(server: ServerState, call: RouteCall): Response {
  if (call.method === "POST") {
    const { isFast } = followModeSchema.parse(call.body);
    server.follow = { ...server.follow, isFast };
    return Response.json({ isFast });
  }
  return Response.json(server.follow);
}

type RouteHandler = (
  server: ServerState,
  call: RouteCall
) => Response | Promise<Response>;

const ROUTES = new Map<string, RouteHandler>([
  [ENDPOINTS.status, statusRoute],
  [
    ENDPOINTS.voiceApply,
    (server, call) => applyRoute(server.apply, call, (id) => agentOf(id).name),
  ],
  [ENDPOINTS.voiceAgent, agentRoute],
  [ENDPOINTS.voiceAnalysis, analysisRoute],
  [ENDPOINTS.voiceFigure, figureRoute],
  [ENDPOINTS.voiceFollow, followRoute],
  [ENDPOINTS.voiceHistory, historyRoute],
  [ENDPOINTS.voiceKey, keyRoute],
  [ENDPOINTS.voiceSession, sessionRoute],
  [ENDPOINTS.voiceShot, shotRoute],
  [ENDPOINTS.voiceStream, streamRoute],
  [ENDPOINTS.voiceTranscript, transcriptRoute],
]);

async function route(server: ServerState, call: RouteCall): Promise<Response> {
  if (server.isAnalysisDropped && call.path === ENDPOINTS.voiceAnalysis) {
    return HttpResponse.error();
  }
  if (server.isDown) {
    return Response.json({ error: "Down." }, { status: 500 });
  }
  const handler = ROUTES.get(call.path);
  return handler ? await handler(server, call) : MISSING();
}

async function callOf(request: Request): Promise<RouteCall> {
  const url = new URL(request.url);
  const text = await request.text();
  const body: unknown = JSON.parse(text === "" ? "null" : text);
  return {
    body,
    method: request.method,
    path: url.pathname.replace(ROUTE_BASE, ""),
    search: url.searchParams,
  };
}

interface HeldGate {
  promise: Promise<null>;
  release: () => void;
}

function heldUntil(onRelease: () => void): HeldGate {
  const gate = Promise.withResolvers<null>();
  return {
    promise: gate.promise,
    release: () => {
      onRelease();
      gate.resolve(null);
    },
  };
}

function gateHolders(
  serverOf: () => ServerState
): Pick<VoiceServer, "holdAnalysis" | "holdTranscriptOf"> {
  return {
    holdAnalysis: () => {
      const server = serverOf();
      const held = heldUntil(() => {
        server.analysisGate = null;
      });
      server.analysisGate = held.promise;
      return held.release;
    },
    holdTranscriptOf: (spoken) => {
      const server = serverOf();
      const held = heldUntil(() => {
        server.transcriptGates.delete(spoken);
      });
      server.transcriptGates.set(spoken, held.promise);
      return held.release;
    },
  };
}

function serverState(): ServerState {
  const server: ServerState = {
    agentSettings: new Map(),
    apply: fakeApply(),
    analysisError: null,
    analysisGate: null,
    analysisSteps: [],
    calls: [],
    catalog: [],
    comeBack: () => {
      server.isDown = false;
    },
    dropAnalysis: () => {
      server.isAnalysisDropped = true;
    },
    failAnalysisWith: (error) => {
      server.analysisError = error;
    },
    failTranscriptsWith: (error) => {
      server.transcriptError = error;
    },
    follow: { cards: {}, isFast: false, isFollowing: false },
    goDown: () => {
      server.isDown = true;
    },
    ...gateHolders(() => server),
    isAnalysisDropped: false,
    isDown: false,
    keyError: null,
    refuseKeysWith: (error) => {
      server.keyError = error;
    },
    sessions: new Map(),
    transcriptError: null,
    transcriptGates: new Map(),
    transcribers: [],
  };
  return server;
}

export function serveVoiceRoute(): VoiceServer {
  const server = serverState();
  network.use(
    http.all("*", async ({ request }) => {
      const call = await callOf(request);
      server.calls.push(call);
      return await route(server, call);
    })
  );
  return server;
}
