import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import { basename, join, relative } from "node:path";

import type { VoiceSession } from "../../../protocol";

async function sessionShotsFolder(
  workspace: string,
  session: string
): Promise<string> {
  // Its own folder: `retouche/voice` beside it holds sessions from earlier versions.
  const root = join(workspace, "node_modules", ".cache", "retouche", "shots");
  const names = await readdir(root).catch((): string[] => []);
  await Promise.all(
    names
      .filter((name) => name !== session)
      .map(async (name) => {
        await rm(join(root, name), { force: true, recursive: true });
      })
  );
  const folder = join(root, session);
  await mkdir(folder, { recursive: true });
  return folder;
}

async function copiedPath(
  path: string,
  folder: string,
  workspace: string
): Promise<string> {
  const copy = join(folder, basename(path));
  try {
    await copyFile(path, copy);
    return relative(workspace, copy);
  } catch {
    return path;
  }
}

async function writableShotsFolder(
  workspace: string,
  session: string
): Promise<string | null> {
  try {
    return await sessionShotsFolder(workspace, session);
  } catch {
    // A read-only node_modules, as in a container: the agent gets the original paths.
    return null;
  }
}

export async function withWorkspaceShots(
  session: VoiceSession,
  workspace: string
): Promise<VoiceSession> {
  const folder = existsSync(join(workspace, "node_modules"))
    ? await writableShotsFolder(workspace, session.id)
    : null;
  if (folder === null) {
    return session;
  }
  const [shots, feedback] = await Promise.all([
    Promise.all(
      session.shots.map(async (shot) => ({
        ...shot,
        path: await copiedPath(shot.path, folder, workspace),
      }))
    ),
    Promise.all(
      session.feedback.map(async (item) => ({
        ...item,
        figure:
          item.figure === null
            ? null
            : await copiedPath(item.figure, folder, workspace),
      }))
    ),
  ]);
  return { ...session, feedback, shots };
}
