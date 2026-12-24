import { resolve } from "node:path";

import { z } from "zod";

import { isLoopbackHostname } from "../../host/loopback-host";
import { failure, type RouteOutcome } from "../json-response";
import { resolveProjectRoots } from "../source/project-roots";
import { cliOptions } from "../voice/follow/follow-cli";
import { projectFolder, projectId } from "../voice/user-folders";
import { writeCodeTable } from "./code/write-table";
import { listenToPage } from "./listen/listen-page";
import { openRecording } from "./open/open-recording";
import {
  createStampResolver,
  type StampResolver,
} from "./resolve/stamp-resolver";
import { agentHint } from "./terminal/agent-hint";
import { processTerminal } from "./terminal/terminal";
import { CODE_USAGE, LISTEN_USAGE, OPEN_USAGE } from "./usage";
import { watchRoute } from "./watch/watch-route";

const TOKEN_VARIABLE = "RETOUCHE_LIVE_TOKEN";

interface LiveProject {
  agentHint: string;
  folder: string;
  resolver: StampResolver;
  root: string;
}

interface Site {
  origin: string;
  /** Null to listen to the page itself, on this computer. */
  route: string | null;
}

function fail(message: string, usage: string): number {
  process.stderr.write(`${message}\n\n${usage}`);
  return 1;
}

function currentProject(script: string): LiveProject | null {
  const { root } = resolveProjectRoots(process.cwd());
  const project = projectId(root);
  const folder = projectFolder(process.env, project);
  return folder === null
    ? null
    : {
        agentHint: agentHint(script, project),
        folder,
        resolver: createStampResolver(root),
        root,
      };
}

const NO_FOLDER =
  "Retouche found no folder of yours to keep recordings in: HOME is not set.";

/** The site named on the command line, without anything a page's Origin header leaves out. */
export function siteOrigin(text: string): RouteOutcome<string> {
  if (!URL.canParse(text)) {
    return failure(
      `Not a site: ${text}. Give it whole, like https://app.example.com.`,
      400
    );
  }
  const url = new URL(text);
  const { hash, hostname, origin, password, pathname, protocol } = url;
  const isSafe =
    protocol === "https:" ||
    (protocol === "http:" && isLoopbackHostname(hostname));
  if (!isSafe) {
    return failure("The site must be https, unless it runs on localhost.", 400);
  }
  const extra = [url.username, password, url.search, hash].join("");
  return pathname === "/" && extra === ""
    ? { ok: true, value: origin }
    : failure(`Give the site alone: ${origin}`, 400);
}

/** `path` on `origin`, without a slash at the end. */
export function routePath(origin: string, path: string): RouteOutcome<string> {
  const url = URL.canParse(path, origin) ? new URL(path, origin) : null;
  const isOnSite =
    path.startsWith("/") &&
    url?.origin === origin &&
    url.search === "" &&
    url.hash === "";
  return isOnSite
    ? { ok: true, value: url.pathname.replace(/\/+$/, "") }
    : failure("--route takes a path, like /api/retouche-live.", 400);
}

function listenSite(args: string[]): RouteOutcome<Site> {
  const [site, ...rest] = args;
  if (site === undefined || site.startsWith("-")) {
    return failure("Name the site first, like https://app.example.com.", 400);
  }
  const origin = siteOrigin(site);
  if (!origin.ok) {
    return origin;
  }
  const options = cliOptions(rest, z.object({ route: z.string().optional() }));
  if (!options.ok) {
    return options;
  }
  const { route } = options.value;
  if (route === undefined) {
    return { ok: true, value: { origin: origin.value, route: null } };
  }
  const path = routePath(origin.value, route);
  return path.ok
    ? { ok: true, value: { origin: origin.value, route: path.value } }
    : path;
}

export async function runCode(args: string[]): Promise<number> {
  const [file, ...rest] = args;
  if (file === undefined || file.startsWith("-") || rest.length > 0) {
    return fail("Name one file.", CODE_USAGE);
  }
  const elements = await writeCodeTable(process.cwd(), resolve(file));
  if (elements === 0) {
    return fail("Found no element in the source of this app.", CODE_USAGE);
  }
  process.stdout.write(`Wrote the code of ${elements} elements to ${file}\n`);
  return 0;
}

export async function runOpen(args: string[], script: string): Promise<number> {
  const [path, ...rest] = args;
  if (path === undefined || rest.length > 0) {
    return fail("Name one file.", OPEN_USAGE);
  }
  const project = currentProject(script);
  return project === null
    ? fail(NO_FOLDER, OPEN_USAGE)
    : await openRecording({
        ...project,
        path,
        terminal: processTerminal(new AbortController()),
      });
}

export async function runListen(
  args: string[],
  script: string
): Promise<number> {
  const site = listenSite(args);
  if (!site.ok) {
    return fail(site.error, LISTEN_USAGE);
  }
  const project = currentProject(script);
  if (project === null) {
    return fail(NO_FOLDER, LISTEN_USAGE);
  }
  const { origin, route } = site.value;
  const stop = new AbortController();
  const terminal = processTerminal(stop);
  const onInterrupt = (): void => {
    stop.abort();
  };
  if (route === null) {
    process.once("SIGINT", onInterrupt);
    return await listenToPage({ ...project, origin, stop, terminal });
  }
  const token = process.env[TOKEN_VARIABLE] ?? "";
  if (token === "") {
    return fail(
      `Set ${TOKEN_VARIABLE} to the read token of the app's route. It is not an option of this command, so it stays out of the process list.`,
      LISTEN_USAGE
    );
  }
  if (terminal.ask === null) {
    return fail(
      "With --route you approve each request before an agent gets it, so run this in a terminal of your own.",
      LISTEN_USAGE
    );
  }
  process.once("SIGINT", onInterrupt);
  return await watchRoute({
    ...project,
    ask: terminal.ask,
    origin,
    path: route,
    stop,
    terminal,
    token,
  });
}
