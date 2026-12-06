import type { AgentSettings } from "../../../../../voice/analysis-wire";
import { probeSettings } from "../../acp/acp-settings";
import type { SettingsReach } from "../agent-cli";

export const MASTRACODE_MODE = "fast";

export async function mastracodeSettings({
  command,
  env,
  model,
  name,
}: SettingsReach): Promise<AgentSettings> {
  return await probeSettings(
    { args: ["--acp"], command, kind: "acp", mode: MASTRACODE_MODE, name },
    env,
    model
  );
}
