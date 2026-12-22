import { stat } from "node:fs/promises";

import { deferred } from "../../../deferred";
import type { RouteEnv } from "../../../options";
import { cardSetup } from "../acp/acp-permission";
import { type AcpLaunch, startAgentProcess } from "../acp/acp-process";
import { initializeAgent } from "../acp/acp-turn";
import { inTempFolder } from "../launch/temp-folder";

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
  env: RouteEnv,
  workdir: string
): Promise<boolean | null> {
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
  }
}

// A computer with no room for a temp folder says nothing about ACP either, and
// must still list its agents: starting a run is what reports it.
async function askAcp(
  launch: AcpLaunch,
  env: RouteEnv
): Promise<boolean | null> {
  try {
    return await inTempFolder(
      "retouche-handshake-",
      async (workdir) => await handshake(launch, env, workdir)
    );
  } catch {
    return null;
  }
}

/** The answer already in, without asking or waiting. */
export async function answeredAcp({ command }: AcpLaunch): Promise<boolean> {
  const key = await binaryKey(command);
  const kept = key === null ? undefined : answers.get(key);
  if (kept === undefined) {
    return false;
  }
  return (await Promise.race([kept, Promise.resolve(null)])) === true;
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
  const asked = askAcp(launch, env);
  answers.set(key, asked);
  const answer = await asked;
  if (answer === null) {
    answers.delete(key);
  }
  return answer === true;
}
