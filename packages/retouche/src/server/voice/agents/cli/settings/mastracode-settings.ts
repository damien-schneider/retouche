import type { AgentSettings } from "../../../../../voice/analysis-wire";
import { probeSettings } from "../../acp/acp-settings";
import type { SettingsReach } from "../agent-cli";

export const MASTRACODE_MODE = "fast";

export const MASTRACODE_ACP_ARGS = ["--acp"];

export async function mastracodeSettings({
  command,
  env,
  model,
  name,
}: SettingsReach): Promise<AgentSettings> {
  return await probeSettings(
    {
      args: MASTRACODE_ACP_ARGS,
      command,
      kind: "acp",
      mode: MASTRACODE_MODE,
      name,
    },
    env,
    model
  );
}
