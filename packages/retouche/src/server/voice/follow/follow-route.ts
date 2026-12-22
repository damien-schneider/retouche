import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import type { FollowSetup } from "../../../protocol";
import {
  type FollowMode,
  followModeSchema,
  type VoiceFollow,
} from "../../../voice/follow-cards";
import { failure, type RouteOutcome } from "../../json-response";
import type { RouteEnv } from "../../options";
import { readJson } from "../../request-body";
import { NO_FOLDER, type SessionStore } from "../session-store";
import { projectFolder, projectId } from "../user-folders";
import {
  isFollowing,
  readFollow,
  readFollower,
  readFollowMode,
  writeFollowMode,
} from "./follow-files";

interface FollowContext {
  env: RouteEnv;
  root: string;
  store: SessionStore;
}

/** The installed `retouche` CLI the agent and edit mode run, or null when it is missing. */
export function retoucheCli(root: string): string | null {
  try {
    const manifest = createRequire(join(root, "package.json")).resolve(
      "retouche-dev/package.json"
    );
    const cli = join(dirname(manifest), "dist", "cli.js");
    return existsSync(cli) ? cli : null;
  } catch {
    return null;
  }
}

/** How a shell runs the CLI at `cli`, with the runtime this process proves is installed. */
export function cliCommand(cli: string): string {
  const runtime = process.versions.bun === undefined ? "node" : "bun";
  return `${runtime} ${JSON.stringify(cli)}`;
}

export function followSetup(root: string): FollowSetup | null {
  const cli = retoucheCli(root);
  return cli === null
    ? null
    : { command: cliCommand(cli), project: projectId(root) };
}

export async function getFollow(
  context: FollowContext,
  request: Request
): Promise<VoiceFollow> {
  const folder = projectFolder(context.env, projectId(context.root));
  const [follower, isFast] =
    folder === null
      ? [null, false]
      : await Promise.all([readFollower(folder), readFollowMode(folder)]);
  const id = new URL(request.url).searchParams.get("session");
  const session = id === null ? null : await context.store.read(id);
  const follow = session === null ? null : await readFollow(session.folder);
  const cards = Object.entries(follow?.cards ?? {}).map(
    ([key, { note, state }]) => [key, { note, state }] as const
  );
  return {
    cards: Object.fromEntries(cards),
    isFast,
    isFollowing: isFollowing(follower, Date.now()),
  };
}

export async function postFollowMode(
  context: Omit<FollowContext, "store">,
  request: Request
): Promise<RouteOutcome<FollowMode>> {
  const body = await readJson(request, followModeSchema);
  if (!body.ok) {
    return body;
  }
  const folder = projectFolder(context.env, projectId(context.root));
  if (folder === null) {
    return failure(NO_FOLDER, 500);
  }
  await writeFollowMode(folder, body.value.isFast);
  return body;
}
