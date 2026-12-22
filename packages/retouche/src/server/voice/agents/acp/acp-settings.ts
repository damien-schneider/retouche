import type { ClientConnection } from "@agentclientprotocol/sdk";

import type { AgentChoices } from "../../../../protocol";
import type { AgentSettings } from "../../../../voice/analysis-wire";
import { deferred } from "../../../deferred";
import type { RouteEnv } from "../../../options";
import { inTempFolder } from "../launch/temp-folder";
import { acpFailure } from "./acp-backend";
import { cardSetup } from "./acp-permission";
import {
  type AcpLaunch,
  type AgentExit,
  exitMessage,
  startAgentProcess,
} from "./acp-process";
import {
  prepareSession,
  type SessionSetup,
  unknownMode,
} from "./acp-session-config";
import { openSession } from "./acp-turn";

const PROBE_TIMEOUT_MS = 30_000;

interface SettingsRead {
  connection: ClientConnection;
  exited: Promise<AgentSettings>;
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
  const { connection, launch, model } = read;
  const { agent } = connection;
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
    if (connection.signal.aborted) {
      return await read.exited;
    }
    const failure = acpFailure(launch, error);
    return failure.signedOut
      ? { kind: "signed-out", message: failure.message }
      : { error: failure.message, kind: "failed" };
  }
}

async function exitSettings(
  name: string,
  exiting: Promise<AgentExit>
): Promise<AgentSettings> {
  return { error: exitMessage(name, await exiting), kind: "failed" };
}

interface Probe {
  env: RouteEnv;
  model: string | undefined;
  workdir: string;
}

async function probe(
  launch: AcpLaunch,
  { env, model, workdir }: Probe
): Promise<AgentSettings> {
  const agentProcess = startAgentProcess(launch, { env, workdir });
  const exited = exitSettings(launch.name, agentProcess.exit);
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
      readSettings({ connection, exited, launch, model, setup }),
      exited,
      late.promise,
    ]);
  } finally {
    clearTimeout(timer);
    connection.close();
    await agentProcess.stop();
  }
}

export async function probeSettings(
  launch: AcpLaunch,
  env: RouteEnv,
  model: string | undefined
): Promise<AgentSettings> {
  return await inTempFolder(
    "retouche-settings-",
    async (workdir) => await probe(launch, { env, model, workdir })
  );
}
