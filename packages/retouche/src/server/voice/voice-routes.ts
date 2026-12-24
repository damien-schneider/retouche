import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import {
  type CatalogAgent,
  ENDPOINTS,
  type FollowSetup,
  type ListedTranscriber,
  VOICE_ID,
  type VoiceAnalysisPreview,
  type VoiceSession,
  voiceAnalysisQuerySchema,
  voiceAnalysisRequestSchema,
  voiceFigureUploadSchema,
  voiceSessionRequestSchema,
  voiceShotUploadSchema,
} from "../../protocol";
import {
  type AgentSettings,
  agentSettingsQuerySchema,
} from "../../voice/analysis-wire";
import { recordShot, recordSpeech } from "../../voice/session/session-changes";
import {
  errorResponse,
  failure,
  imageResponse,
  jsonResponse,
  outcomeResponse,
  type RouteOutcome,
} from "../json-response";
import type { RouteEnv } from "../options";
import { readJson } from "../request-body";
import {
  type AgentListing,
  type AgentRegistry,
  createAgentRegistry,
} from "./agents/agent-registry";
import { createRegistrySource } from "./agents/registry/registry-source";
import { analysisResponse } from "./analysis/analysis-stream";
import {
  type Analyzer,
  createAnalyzer,
  previewAnalysis,
} from "./analysis/voice-analysis";
import { applyRoutes } from "./apply/apply-route";
import { followSetup, getFollow, postFollowMode } from "./follow/follow-route";
import { getHistory, postHistory } from "./history/history-route";
import {
  findShot,
  IMAGE_MEDIA_TYPES,
  parseImageDataUrl,
  shotPath,
} from "./image-files";
import {
  askUndo,
  attachFigure,
  dismissFeedback,
  restoreFeedback,
} from "./session-changes";
import { SessionFiles, type SessionStore } from "./session-store";
import { postKey } from "./transcribers/key-route";
import { LocalSpeech } from "./transcribers/local/local-speech";
import { postModel } from "./transcribers/local/model-route";
import { createStreamRoute } from "./transcribers/stream/stream-route";
import {
  listedTranscribers,
  type TranscriberSetting,
} from "./transcribers/transcriber-list";
import { postTranscript } from "./transcribers/transcript-route";
import { projectFolder, projectId, writePrivateFile } from "./user-folders";
import type { ResolvedVoiceOptions } from "./voice-options";

export type VoiceEndpoint = (typeof ENDPOINTS)[
  | "voiceAgent"
  | "voiceAnalysis"
  | "voiceApply"
  | "voiceFigure"
  | "voiceFollow"
  | "voiceHistory"
  | "voiceKey"
  | "voiceModel"
  | "voiceSession"
  | "voiceShot"
  | "voiceStream"
  | "voiceTranscript"];

export type EndpointRoutes = Partial<
  Record<"GET" | "POST", (request: Request) => Promise<Response>>
>;

export interface VoiceRoutes {
  agents: () => Promise<AgentListing>;
  catalog: () => Promise<CatalogAgent[]>;
  follow: () => FollowSetup | null;
  routes: Record<VoiceEndpoint, EndpointRoutes>;
  transcribers: () => Promise<ListedTranscriber[]>;
}

interface VoiceContext {
  env: RouteEnv;
  root: () => string;
  spawnEnv: RouteEnv;
  voice: ResolvedVoiceOptions;
}

const CARD_CHANGES = {
  dismiss: dismissFeedback,
  restore: restoreFeedback,
  undo: askUndo,
} as const;

async function postSession(
  store: SessionStore,
  request: Request
): Promise<RouteOutcome<VoiceSession>> {
  const body = await readJson(request, voiceSessionRequestSchema);
  if (!body.ok) {
    return body;
  }
  const change = body.value;
  if (change.kind === "create") {
    const { language, origin, startedAt } = change;
    return await store.create({ language, origin, startedAt });
  }
  return await store.update(change.id, (session) => {
    if (change.kind === "end") {
      return { ok: true, value: { ...session, endedAt: change.endedAt } };
    }
    if (change.kind === "record") {
      return { ok: true, value: recordSpeech(session, change) };
    }
    return CARD_CHANGES[change.kind](session, change.feedbackId);
  });
}

async function postShot(
  store: SessionStore,
  request: Request
): Promise<RouteOutcome<VoiceSession>> {
  const body = await readJson(request, voiceShotUploadSchema);
  if (!body.ok) {
    return body;
  }
  const image = parseImageDataUrl(body.value.image);
  if (!image.ok) {
    return image;
  }
  const { session: id, shot } = body.value;
  return await store.update(id, async (session) => {
    const path = shotPath(session.folder, shot.id, image.value.type);
    await writePrivateFile(path, image.value.bytes);
    return { ok: true, value: recordShot(session, { ...shot, path }) };
  });
}

async function getShot(
  store: SessionStore,
  request: Request
): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("session") ?? "";
  const shotId = searchParams.get("shot") ?? "";
  const session = VOICE_ID.test(shotId) ? await store.read(id) : null;
  const file = session ? await findShot(session.folder, shotId) : null;
  if (!file) {
    return errorResponse(
      `No screenshot ${shotId} in voice session ${id}.`,
      404
    );
  }
  return imageResponse(
    new Uint8Array(await readFile(file.path)),
    IMAGE_MEDIA_TYPES[file.type]
  );
}

async function postFigure(
  store: SessionStore,
  request: Request
): Promise<RouteOutcome<VoiceSession>> {
  const body = await readJson(request, voiceFigureUploadSchema);
  if (!body.ok) {
    return body;
  }
  const image = parseImageDataUrl(body.value.image);
  if (!image.ok) {
    return image;
  }
  if (image.value.type !== "png") {
    return failure("Figures must be PNG data URLs.", 400);
  }
  const { feedback: feedbackId, moment: momentId, session: id } = body.value;
  return await store.update(id, async (session) => {
    const path = join(session.folder, `figure-${feedbackId}-${momentId}.png`);
    const outcome = attachFigure(session, { feedbackId, momentId, path });
    if (outcome.ok) {
      await writePrivateFile(path, image.value.bytes);
    }
    return outcome;
  });
}

async function postAnalysis(
  analyze: Analyzer,
  request: Request
): Promise<Response> {
  const body = await readJson(request, voiceAnalysisRequestSchema);
  if (!body.ok) {
    return errorResponse(body.error, body.status);
  }
  return analysisResponse(
    async (onStep) => await analyze(body.value, request.signal, onStep)
  );
}

async function getAnalysisPreview(
  store: SessionStore,
  request: Request
): Promise<RouteOutcome<VoiceAnalysisPreview>> {
  const { searchParams } = new URL(request.url);
  const query = voiceAnalysisQuerySchema.safeParse(
    Object.fromEntries(searchParams)
  );
  if (!query.success) {
    return failure(`Invalid request: ${z.prettifyError(query.error)}`, 400);
  }
  const session = await store.read(query.data.session);
  return session
    ? { ok: true, value: await previewAnalysis(session, query.data.images) }
    : failure(`No voice session ${query.data.session}.`, 404);
}

async function getSession(
  store: SessionStore,
  request: Request
): Promise<Response> {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const session = await store.read(id);
  return session
    ? jsonResponse(session)
    : errorResponse(`No voice session ${id}.`, 404);
}

async function getAgentSettings(
  agents: AgentRegistry,
  request: Request
): Promise<RouteOutcome<AgentSettings>> {
  const { searchParams } = new URL(request.url);
  const query = agentSettingsQuerySchema.safeParse(
    Object.fromEntries(searchParams)
  );
  if (!query.success) {
    return failure(`Invalid request: ${z.prettifyError(query.error)}`, 400);
  }
  const { agent, model } = query.data;
  const settings = await agents.settings(agent, model);
  return settings === null
    ? failure(`No coding agent "${agent}" runs here.`, 404)
    : { ok: true, value: settings };
}

function agentRoutes(
  agents: AgentRegistry,
  { analyze, store }: { analyze: Analyzer; store: SessionStore }
): Record<(typeof ENDPOINTS)["voiceAgent" | "voiceAnalysis"], EndpointRoutes> {
  return {
    [ENDPOINTS.voiceAgent]: {
      GET: async (request) =>
        outcomeResponse(await getAgentSettings(agents, request)),
    },
    [ENDPOINTS.voiceAnalysis]: {
      GET: async (request) =>
        outcomeResponse(await getAnalysisPreview(store, request)),
      POST: async (request) => await postAnalysis(analyze, request),
    },
  };
}

function followRoutes(
  { env, root }: Pick<VoiceContext, "env" | "root">,
  store: SessionStore
): Record<(typeof ENDPOINTS)["voiceFollow"], EndpointRoutes> {
  return {
    [ENDPOINTS.voiceFollow]: {
      GET: async (request) =>
        jsonResponse(await getFollow({ env, root: root(), store }, request)),
      POST: async (request) =>
        outcomeResponse(await postFollowMode({ env, root: root() }, request)),
    },
  };
}
function editRoutes(
  context: VoiceContext,
  agents: AgentRegistry
): Record<(typeof ENDPOINTS)["voiceApply"], EndpointRoutes> {
  const { env, spawnEnv, voice } = context;
  return {
    [ENDPOINTS.voiceApply]: applyRoutes(() => ({
      agents,
      env,
      isEnabled: voice.apply,
      root: context.root(),
      spawnEnv,
    })),
  };
}

function transcriptionRoutes(
  transcription: TranscriberSetting
): Record<
  (typeof ENDPOINTS)[
    | "voiceKey"
    | "voiceModel"
    | "voiceStream"
    | "voiceTranscript"],
  EndpointRoutes
> {
  const postStream = createStreamRoute(transcription);
  return {
    [ENDPOINTS.voiceKey]: {
      POST: async (request) =>
        outcomeResponse(await postKey(transcription, request)),
    },
    [ENDPOINTS.voiceModel]: {
      POST: async (request) => await postModel(transcription, request),
    },
    [ENDPOINTS.voiceStream]: {
      POST: async (request) => outcomeResponse(await postStream(request)),
    },
    [ENDPOINTS.voiceTranscript]: {
      POST: async (request) =>
        outcomeResponse(await postTranscript(transcription, request)),
    },
  };
}

function transcriptionSetting(
  env: RouteEnv,
  voice: ResolvedVoiceOptions
): TranscriberSetting {
  return {
    env,
    local: LocalSpeech.forHost(env),
    transcriber: voice.transcriber,
  };
}

export function createVoiceRoutes(context: VoiceContext): VoiceRoutes {
  const { env, spawnEnv, voice } = context;
  const store = new SessionFiles(() =>
    projectFolder(env, projectId(context.root()))
  );
  const agents = createAgentRegistry({
    agents: voice.agents,
    env,
    registry: createRegistrySource(env),
    spawnEnv,
  });
  const analyze = createAnalyzer({ agents, env: spawnEnv, store });
  const transcription = transcriptionSetting(env, voice);
  const routes: Record<VoiceEndpoint, EndpointRoutes> = {
    ...transcriptionRoutes(transcription),
    ...agentRoutes(agents, { analyze, store }),
    ...followRoutes(context, store),
    ...editRoutes(context, agents),
    [ENDPOINTS.voiceFigure]: {
      POST: async (request) =>
        outcomeResponse(await postFigure(store, request)),
    },
    [ENDPOINTS.voiceHistory]: {
      GET: async () => jsonResponse(await getHistory(store)),
      POST: async (request) =>
        outcomeResponse(await postHistory(store, request)),
    },
    [ENDPOINTS.voiceSession]: {
      GET: async (request) => await getSession(store, request),
      POST: async (request) =>
        outcomeResponse(await postSession(store, request)),
    },
    [ENDPOINTS.voiceShot]: {
      GET: async (request) => await getShot(store, request),
      POST: async (request) => outcomeResponse(await postShot(store, request)),
    },
  };
  return {
    agents: agents.listed,
    catalog: agents.catalog,
    follow: () => followSetup(context.root()),
    routes,
    transcribers: async () => await listedTranscribers(transcription),
  };
}
