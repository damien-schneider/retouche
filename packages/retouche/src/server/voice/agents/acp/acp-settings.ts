import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ClientContext } from "@agentclientprotocol/sdk";

import type { AgentChoices } from "../../../../protocol";
import type { AgentSettings } from "../../../../voice/analysis-wire";
import { deferred } from "../../../deferred";
import type { RouteEnv } from "../../../options";
import { acpFailure } from "./acp-backend";
import { cardSetup } from "./acp-permission";
import { type AcpLaunch, exitMessage, startAgentProcess } from "./acp-process";
import {
  prepareSession,
  type SessionSetup,
  unknownMode,
} from "./acp-session-config";
import { openSession } from "./acp-turn";

const PROBE_TIMEOUT_MS = 30_000;

interface SettingsRead {
  agent: ClientContext;
  launch: AcpLaunch;
  model: string | undefined;
  setup: SessionSetup<"cards">;
}

function probeChoices(
  launch: AcpLaunch,
  model: string | undefined
): AgentChoices {
  const choices: AgentChoices = { ...launch.defaults };
  if (model !== undefined) {
    choices.model = model;
  }
  return choices;
}

async function readSettings(read: SettingsRead): Promise<AgentSettings> {
  const { agent, launch, model } = read;
  try {
    const { session } = await openSession(agent, read.setup);
    const prepared = await prepareSession({
      agent,
      choices: probeChoices(launch, model),
      job: read.setup.job,
      mode: launch.mode,
      session,
    });
    return prepared.kind === "ready"
      ? { kind: "ready", settings: prepared.settings }
      : {
          error: unknownMode(launch.name, launch.mode, prepared.available),
          kind: "failed",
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
  env: RouteEnv,
  model: string | undefined
): Promise<AgentSettings> {
  const workdir = await mkdtemp(join(tmpdir(), "retouche-settings-"));
  const agentProcess = startAgentProcess(launch, { env, workdir });
  const setup = cardSetup(workdir);
  const connection = setup.connect(agentProcess.stream);
  const late = deferred<AgentSettings>();
  const timer = setTimeout(() => {
    late.resolve({
      error: `${launch.name} took longer than ${PROBE_TIMEOUT_MS / 1000} s to start.`,
      kind: "failed",
    });
  }, PROBE_TIMEOUT_MS);
  try {
    return await Promise.race([
      readSettings({ agent: connection.agent, launch, model, setup }),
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
