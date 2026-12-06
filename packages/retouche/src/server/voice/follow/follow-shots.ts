import { existsSync } from "node:fs";
import { copyFile, mkdir, readdir, rm } from "node:fs/promises";
import { basename, join, relative } from "node:path";

import type { VoiceSession } from "../../../protocol";

async function sessionShotsFolder(
  workspace: string,
  session: string
): Promise<string> {
  const root = join(workspace, "node_modules", ".cache", "retouche");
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

export async function withWorkspaceShots(
  session: VoiceSession,
  workspace: string
): Promise<VoiceSession> {
  if (!existsSync(join(workspace, "node_modules"))) {
    return session;
  }
  const folder = await sessionShotsFolder(workspace, session.id);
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
