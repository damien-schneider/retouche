import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import { z } from "zod";

import { EDITORS, type EditorId } from "../protocol";
import { PRESET_KEY_ENVS } from "./voice/transcribers/transcriber-presets";
import {
  type ResolvedVoiceOptions,
  type VoiceOptions,
  voiceOptionsSchema,
} from "./voice/voice-options";

export interface ServerOptions {
  allowedHosts?: string[];
  editor?: EditorId;
  root?: string;
  voice?: VoiceOptions;
}

// What an adapter knows on top of the options an app writes.
export interface RouteOptions extends ServerOptions {
  // The path Vite's `base` puts before every module it serves.
  urlBase?: string;
}

export type RouteEnv = Readonly<Record<string, string | undefined>>;

export interface ResolvedServerOptions {
  allowedHosts: string[];
  // null leaves the choice to the system the dev server runs on.
  editor: EditorId | null;
  root: string;
  urlBase: string;
  voice: ResolvedVoiceOptions;
}

const OWN_PREFIX = "RETOUCHE_";

function isEditorId(value: string | undefined): value is EditorId {
  return EDITORS.some((editor) => editor === value);
}

function presentValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === "" ? undefined : trimmed;
}

function resolveEditor(
  optionEditor: string | undefined,
  envEditor: string | undefined
): EditorId | null {
  const editor = optionEditor ?? presentValue(envEditor)?.toLowerCase();
  if (editor === undefined) {
    return null;
  }
  if (isEditorId(editor)) {
    return editor;
  }
  const setting =
    optionEditor === undefined ? "RETOUCHE_EDITOR" : "the editor option";
  throw new Error(
    `Retouche cannot open code in "${editor}": set ${setting} to ${EDITORS.join(", ")}.`
  );
}

const URL_SCHEME = /^[a-z][\w+.-]*:\/\//iu;
const SUBDOMAINS_PREFIX = /^\*\./u;

// Takes a hostname the way it is likely copied: with a scheme, a port or a path.
function allowedHostname(entry: string): string {
  const host = `http://${entry.replace(URL_SCHEME, "")}`;
  const hostname = URL.canParse(host) ? new URL(host).hostname : null;
  // A lone `*` or Next's `**.` would be taken, then match no page.
  if (
    hostname === null ||
    hostname.replace(SUBDOMAINS_PREFIX, "").includes("*")
  ) {
    throw new Error(
      `Retouche cannot read "${entry}" as a hostname in allowedHosts or RETOUCHE_HOSTS: write app.test, .app.test or *.app.test.`
    );
  }
  return hostname;
}

function resolveAllowedHosts(
  optionHosts: string[] | undefined,
  envHosts: string | undefined
): string[] {
  // The team's names in code and a developer's own in .env.local both apply.
  const envList = presentValue(envHosts)?.split(",") ?? [];
  return [...(optionHosts ?? []), ...envList]
    .map((host) => host.trim())
    .filter(Boolean)
    .map(allowedHostname);
}

function resolveVoice(voice: VoiceOptions | undefined): ResolvedVoiceOptions {
  const parsed = voiceOptionsSchema.safeParse(voice ?? {});
  if (!parsed.success) {
    throw new Error(
      `Retouche voice options are invalid:\n${z.prettifyError(parsed.error)}`
    );
  }
  return parsed.data;
}

function optionKeyEnvs(voice: VoiceOptions | undefined): string[] {
  const parsed = voiceOptionsSchema.safeParse(voice ?? {});
  if (!parsed.success) {
    return [];
  }
  const { agents, transcriber } = parsed.data;
  return [...agents, transcriber].flatMap((each) =>
    each !== null && "apiKeyEnv" in each && each.apiKeyEnv !== undefined
      ? [each.apiKeyEnv]
      : []
  );
}

function readsEnv(options: ServerOptions): (name: string) => boolean {
  const read = new Set([...PRESET_KEY_ENVS, ...optionKeyEnvs(options.voice)]);
  return (name) => name.startsWith(OWN_PREFIX) || read.has(name);
}

interface AppEnvFiles {
  folders: string[];
  mode: string;
}

interface RouteEnvs {
  env: RouteEnv;
  spawnEnv: RouteEnv;
}

const ENV_FILE_NAME = /^\s*(?:export\s+)?(?<name>[\w.-]+)(?:\s*=|:\s)/gmu;

// A Python virtual environment is often a folder named `.env`, which Vite and Next.js skip too.
function isEnvFile(path: string): boolean {
  const stats = statSync(path, { throwIfNoEntry: false });
  return stats !== undefined && !stats.isDirectory();
}

function envFileNames({ folders, mode }: AppEnvFiles): Set<string> {
  const files = [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`];
  const paths = folders.flatMap((folder) =>
    files.map((file) => join(folder, file))
  );
  return new Set(
    paths.flatMap((path) =>
      isEnvFile(path)
        ? [...readFileSync(path, "utf-8").matchAll(ENV_FILE_NAME)].flatMap(
            (match) => match.groups?.name ?? []
          )
        : []
    )
  );
}

function withoutNames(env: RouteEnv, drop: (name: string) => boolean) {
  return Object.fromEntries(
    Object.entries(env).filter(([name]) => !drop(name))
  ) satisfies RouteEnv;
}

// Windows names it `Path`, which a copy of process.env no longer finds as `PATH`.
function withPath(env: RouteEnv): RouteEnv {
  const { Path: path, ...rest } = env;
  return path === undefined || rest.PATH !== undefined
    ? env
    : { ...rest, PATH: path };
}

export function appEnvs(
  loaded: RouteEnv,
  files: AppEnvFiles,
  options: ServerOptions
): RouteEnvs {
  const isRead = readsEnv(options);
  const fromFiles = envFileNames(files);
  const env = withoutNames(
    withPath(loaded),
    (name) => fromFiles.has(name) && !isRead(name)
  );
  const spawnEnv = withoutNames(
    env,
    (name) => fromFiles.has(name) && !name.startsWith(OWN_PREFIX)
  );
  return { env, spawnEnv };
}

export function appEnvFolders(options: ServerOptions): string[] {
  const root = resolve(presentValue(options.root) ?? process.cwd());
  return [...new Set([process.cwd(), root])];
}

export function resolveServerOptions(
  options: RouteOptions,
  env: RouteEnv
): ResolvedServerOptions {
  return {
    allowedHosts: resolveAllowedHosts(options.allowedHosts, env.RETOUCHE_HOSTS),
    editor: resolveEditor(options.editor, env.RETOUCHE_EDITOR),
    root: resolve(presentValue(options.root) ?? process.cwd()),
    urlBase: options.urlBase ?? "/",
    voice: resolveVoice(options.voice),
  };
}
