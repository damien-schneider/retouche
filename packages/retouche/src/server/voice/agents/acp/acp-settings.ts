import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { AgentSettings } from "../../../../voice/analysis-wire";
import { deferred } from "../../../deferred";
import type { RouteEnv } from "../../../options";
import { acpFailure } from "./acp-backend";
import { connectAgent } from "./acp-permission";
import { type AcpLaunch, exitMessage, startAgentProcess } from "./acp-process";
import { agentSettings } from "./acp-session-config";
import { type OpenedSession, openSession } from "./acp-turn";

const PROBE_TIMEOUT_MS = 30_000;

async function readSettings(
  launch: AcpLaunch,
  opening: Promise<OpenedSession>
): Promise<AgentSettings> {
  try {
    const { session } = await opening;
    return {
      kind: "ready",
      settings: agentSettings(session.newSessionResponse),
    };
  } catch (error) {
    const failure = acpFailure(launch, error);
    return failure.signedOut
      ? { kind: "signed-out", message: failure.message }
      : { error: failure.message, kind: "failed" };
  }
}

export async function probeSettings(
  launch: AcpLaunch,
  env: RouteEnv
): Promise<AgentSettings> {
  const workdir = await mkdtemp(join(tmpdir(), "retouche-settings-"));
  const agentProcess = startAgentProcess(launch, { env, workdir });
  const connection = connectAgent(agentProcess.stream, workdir);
  const late = deferred<AgentSettings>();
  const timer = setTimeout(() => {
    late.resolve({
      error: `${launch.name} took longer than ${PROBE_TIMEOUT_MS / 1000} s to start.`,
      kind: "failed",
    });
  }, PROBE_TIMEOUT_MS);
  try {
    return await Promise.race([
      readSettings(launch, openSession(connection.agent, workdir)),
      agentProcess.exit.then((exit) => ({
        error: exitMessage(launch.name, exit),
        kind: "failed" as const,
      })),
      late.promise,
    ]);
  } finally {
    clearTimeout(timer);
    connection.close();
    await agentProcess.stop();
    await rm(workdir, { force: true, recursive: true });
  }
}
