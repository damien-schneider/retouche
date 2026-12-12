import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { deferred } from "../../../deferred";
import type { RouteEnv } from "../../../options";
import { cardSetup } from "../acp/acp-permission";
import { type AcpLaunch, startAgentProcess } from "../acp/acp-process";
import { initializeAgent } from "../acp/acp-turn";

const HANDSHAKE_TIMEOUT_MS = 10_000;

// Keyed by the binary and its modification time, so an update asks again.
const answers = new Map<string, Promise<boolean | null>>();

async function binaryKey(command: string): Promise<string | null> {
  try {
    const { mtimeMs } = await stat(command);
    return `${command}\0${mtimeMs}`;
  } catch {
    return null;
  }
}

// Null when the agent took too long: a slow start says nothing about ACP.
async function handshake(
  launch: AcpLaunch,
  env: RouteEnv
): Promise<boolean | null> {
  const workdir = await mkdtemp(join(tmpdir(), "retouche-handshake-"));
  const agentProcess = startAgentProcess(launch, { env, workdir });
  const setup = cardSetup(workdir);
  const connection = setup.connect(agentProcess.stream);
  const late = deferred<null>();
  const timer = setTimeout(() => {
    late.resolve(null);
  }, HANDSHAKE_TIMEOUT_MS);
  try {
    return await Promise.race([
      initializeAgent(connection.agent, setup.forms)
        .then(() => true)
        .catch(() => false),
      agentProcess.exit.then(() => false),
      late.promise,
    ]);
  } finally {
    clearTimeout(timer);
    connection.close();
    await agentProcess.stop();
    await rm(workdir, { force: true, recursive: true });
  }
}

export async function speaksAcp(
  launch: AcpLaunch,
  env: RouteEnv
): Promise<boolean> {
  const key = await binaryKey(launch.command);
  if (key === null) {
    return false;
  }
  const kept = answers.get(key);
  if (kept !== undefined) {
    return (await kept) === true;
  }
  const asked = handshake(launch, env);
  answers.set(key, asked);
  const answer = await asked;
  if (answer === null) {
    answers.delete(key);
  }
  return answer === true;
}
