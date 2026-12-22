import {
  ENDPOINTS,
  RETOUCHE_VERSION,
  ROUTE_BASE,
  type RouteStatus,
  STATUS_MARKER,
  STATUS_VOICE_PARAM,
  type EditorId,
} from "../protocol";
import { editorChoice } from "./editor/system-editor";
import { unpairedBody } from "./guard/pair-listener";
import {
  rejectUntrustedCaller,
  rejectUntrustedHost,
} from "./guard/request-guard";
import { errorResponse, jsonResponse, outcomeResponse } from "./json-response";
import { createReleaseCheck } from "./newer-release";
import {
  appEnvFolders,
  appEnvs,
  type ResolvedServerOptions,
  type RouteEnv,
  type RouteOptions,
  resolveServerOptions,
  type ServerOptions,
} from "./options";
import { type ProjectRoots, resolveProjectRoots } from "./source/project-roots";
import { readSourceFile } from "./source/source-file";
import {
  createVoiceRoutes,
  type EndpointRoutes,
  type VoiceEndpoint,
  type VoiceRoutes,
} from "./voice/voice-routes";

export type RouteHandler = (request: Request) => Promise<Response>;

type Endpoint = (typeof ENDPOINTS)[keyof typeof ENDPOINTS];

interface RouteContext {
  editor: () => Promise<EditorId>;
  newerRelease: () => Promise<string | null>;
  projectRoots: () => ProjectRoots;
  settings: ResolvedServerOptions;
  voice: VoiceRoutes;
}

const TRAILING_SLASHES = /\/+$/;

function endpointOf(pathname: string): Endpoint | null {
  const baseIndex = pathname.indexOf(ROUTE_BASE);
  if (baseIndex === -1) {
    return null;
  }
  const subPath = pathname
    .slice(baseIndex + ROUTE_BASE.length)
    .replace(TRAILING_SLASHES, "");
  return Object.values(ENDPOINTS).find((path) => path === subPath) ?? null;
}

function readInteger(value: string | null, minimum: number): number | null {
  if (value === null || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : null;
}

async function statusOf(
  context: RouteContext,
  request: Request
): Promise<RouteStatus> {
  if (!new URL(request.url).searchParams.has(STATUS_VOICE_PARAM)) {
    return {
      agents: [],
      catalog: [],
      editor: await context.editor(),
      follow: null,
      isListing: false,
      marker: STATUS_MARKER,
      transcribers: [],
      version: RETOUCHE_VERSION,
    };
  }
  const [editor, listing, catalog, transcribers] = await Promise.all([
    context.editor(),
    context.voice.agents(),
    context.voice.catalog(),
    context.voice.transcribers(),
  ]);
  return {
    agents: listing.agents,
    catalog,
    editor,
    follow: context.voice.follow(),
    isListing: listing.isListing,
    marker: STATUS_MARKER,
    transcribers,
    version: RETOUCHE_VERSION,
  };
}

function coreRoutes(
  context: RouteContext
): Record<Exclude<Endpoint, VoiceEndpoint>, EndpointRoutes> {
  return {
    [ENDPOINTS.release]: {
      GET: async () => jsonResponse({ update: await context.newerRelease() }),
    },
    [ENDPOINTS.source]: {
      GET: async (request) => {
        const { searchParams } = new URL(request.url);
        return outcomeResponse(
          await readSourceFile(
            {
              column: readInteger(searchParams.get("column"), 0),
              fileName: searchParams.get("file") ?? "",
              line: readInteger(searchParams.get("line"), 1),
            },
            context.projectRoots(),
            context.settings.urlBase
          )
        );
      },
    },
    [ENDPOINTS.status]: {
      GET: async (request) => jsonResponse(await statusOf(context, request)),
    },
  };
}

async function routeRequest(
  request: Request,
  routes: Record<Endpoint, EndpointRoutes>
): Promise<Response> {
  const { pathname } = new URL(request.url);
  const endpoint = endpointOf(pathname);
  if (endpoint === null) {
    return errorResponse(`No Retouche endpoint at ${pathname}.`, 404);
  }
  const methods = routes[endpoint];
  const route = Object.entries(methods).find(
    ([method]) => method === request.method
  )?.[1];
  return route
    ? await route(request)
    : errorResponse(
        `${endpoint} only answers ${Object.keys(methods).join(" and ")} requests.`,
        405
      );
}

async function rejectUnpaired(
  request: Request,
  allowedHosts: readonly string[]
): Promise<Response | null> {
  const unpaired = await unpairedBody(request, allowedHosts);
  if (unpaired === null) {
    return null;
  }
  const isStatus =
    endpointOf(new URL(request.url).pathname) === ENDPOINTS.status;
  return jsonResponse(unpaired, isStatus ? 200 : 401);
}

export function createRouteHandler(
  options: RouteOptions = {},
  env: RouteEnv = process.env,
  spawnEnv: RouteEnv = env
): RouteHandler {
  const settings = resolveServerOptions(options, env);
  let roots: ProjectRoots | null = null;
  const projectRoots = (): ProjectRoots => {
    roots ??= resolveProjectRoots(settings.root);
    return roots;
  };
  const voice = createVoiceRoutes({
    env,
    root: () => projectRoots().root,
    spawnEnv,
    voice: settings.voice,
  });
  const routes: Record<Endpoint, EndpointRoutes> = {
    ...coreRoutes({
      editor: editorChoice(settings.editor),
      newerRelease: createReleaseCheck(),
      projectRoots,
      settings,
      voice,
    }),
    ...voice.routes,
  };

  return async (request) => {
    const rejection =
      rejectUntrustedHost(request, settings.allowedHosts) ??
      rejectUntrustedCaller(request, settings.allowedHosts);
    if (rejection) {
      return rejection;
    }
    try {
      return (
        (await rejectUnpaired(request, settings.allowedHosts)) ??
        (await routeRequest(request, routes))
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return errorResponse(`Retouche route failed: ${reason}`, 500);
    }
  };
}

function processRouteHandler(options: ServerOptions): RouteHandler {
  const files = { folders: appEnvFolders(options), mode: "development" };
  const { env, spawnEnv } = appEnvs(process.env, files, options);
  return createRouteHandler(options, env, spawnEnv);
}

// Next and Bun build the route on its first request, too late to stop startup, so the overlay has to hear why.
function unreadableOptionsResponse(reason: string): Response {
  console.error(reason);
  return errorResponse(reason, 500);
}

export function createProcessRouteHandler(
  options: ServerOptions = {}
): RouteHandler {
  let handler: RouteHandler | null = null;
  return async (request) => {
    try {
      handler ??= processRouteHandler(options);
    } catch (error) {
      return unreadableOptionsResponse(
        error instanceof Error ? error.message : String(error)
      );
    }
    return await handler(request);
  };
}
